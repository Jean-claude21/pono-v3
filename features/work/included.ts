import { AppError, withSystem, type Database } from '@pono/platform';
import type { AgentRuntime, IncludedAllowance } from './ports.ts';

/**
 * The included agent's trial (spec 064). The sandbox host enforces it: a sandbox's budget is zero,
 * opened to what the person has left when a work starts, and closed when it ends. One sandbox at a
 * time holds the allowance, so that two projects can never spend it twice.
 */

interface Deps {
  db: Database;
  included?: IncludedAllowance;
  onFailure?: (code: string, error: unknown) => void;
}

/** Under one percent left, nothing useful can start. */
const FLOOR = 0.01;

const turns = new Map<string, Promise<unknown>>();
/** One reading of a person's allowance at a time: the host is asked in between. */
async function inTurn<T>(accountId: string, act: () => Promise<T>): Promise<T> {
  const mine = (turns.get(accountId) ?? Promise.resolve()).catch(() => undefined).then(act);
  turns.set(accountId, mine);
  try {
    return await mine;
  } finally {
    if (turns.get(accountId) === mine) turns.delete(accountId);
  }
}

/** Whether this server includes an agent at all. */
export const includes = (deps: {
  runtimes: readonly AgentRuntime[];
  included?: IncludedAllowance;
}): boolean => Boolean(deps.included && deps.runtimes.some((r) => r.included));

async function leftMicros(deps: Deps, accountId: string): Promise<number> {
  if (!deps.included) return 0;
  const spent = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ spent: string }>(
      'select coalesce(sum(spent), 0) as spent from included_usage where account_id = $1',
      [accountId],
    );
    return Number(found.rows[0]!.spent);
  });
  return Math.max(0, deps.included.perPersonMicros - spent);
}

/** What the person has left, in percent; zero under the floor. Never an amount. */
export async function trialLeft(deps: Deps, accountId: string): Promise<number> {
  if (!deps.included) return 0;
  const share = (await leftMicros(deps, accountId)) / deps.included.perPersonMicros;
  return share < FLOOR ? 0 : Math.ceil(share * 100);
}

/** Notes what the host's meter says was spent since the last look, and that nothing is held. */
async function settle(deps: Deps, allowance: IncludedAllowance, externalId: string) {
  const row = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ period: string; seen: string; held: string }>(
      'select period, seen, held from included_usage where external_id = $1',
      [externalId],
    );
    return found.rows[0];
  });
  if (!row) return;
  const meter = await allowance.meter(externalId);
  let spent: number;
  if (!meter)
    spent = Number(row.held); // gone with its meter: what it held counts as spent
  else if (meter.period === row.period) spent = Math.max(0, meter.consumed - Number(row.seen));
  else {
    // The host's month turned: the end of the one before, then the new one.
    const before = await allowance.monthTotal(externalId, row.period);
    spent = Math.max(0, before - Number(row.seen)) + meter.consumed;
  }
  await withSystem(deps.db, (c) =>
    c.query(
      `update included_usage set period = $2, seen = $3, spent = spent + $4, held = 0, updated_at = now()
       where external_id = $1`,
      [externalId, meter?.period ?? row.period, meter?.consumed ?? row.seen, spent],
    ),
  );
}

/** Opens the sandbox's budget to what the person has left; refused when nothing is, or in use. */
export async function openAllowance(
  deps: Deps,
  accountId: string,
  externalId: string,
): Promise<void> {
  const allowance = deps.included;
  if (!allowance) throw new AppError('agent_unavailable', 409);
  await inTurn(accountId, async () => {
    // What a stopped server left open is closed first, unless a work really goes on there.
    const others = await withSystem(deps.db, async (c) => {
      const found = await c.query<{ external_id: string; busy: boolean }>(
        `select u.external_id, exists (
             select 1 from sandboxes s join works w on w.project_id = s.project_id
             where s.external_id = u.external_id and w.state in ('starting', 'running')) as busy
         from included_usage u where u.account_id = $1 and u.held > 0 and u.external_id <> $2`,
        [accountId, externalId],
      );
      return found.rows;
    });
    if (others.some((o) => o.busy)) throw new AppError('trial_busy', 409);
    for (const other of others) await close(deps, allowance, other.external_id);
    await settle(deps, allowance, externalId);
    const left = await leftMicros(deps, accountId);
    if (left < allowance.perPersonMicros * FLOOR) {
      await allowance.setCap(externalId, 0);
      throw new AppError('trial_spent', 409);
    }
    const meter = await allowance.meter(externalId);
    if (!meter) throw new AppError('host_failed', 502);
    // Noted before it is opened: a stop in between can only count too much, never too little.
    await withSystem(deps.db, (c) =>
      c.query(
        `insert into included_usage (external_id, account_id, period, seen, held) values ($1, $2, $3, $4, $5)
         on conflict (external_id) do update set held = excluded.held, updated_at = now()`,
        [externalId, accountId, meter.period, meter.consumed, left],
      ),
    );
    await allowance.setCap(externalId, meter.consumed + left);
  });
}

async function close(deps: Deps, allowance: IncludedAllowance, externalId: string) {
  // Closed before it is read: nothing is spent in between.
  await allowance.setCap(externalId, 0).catch((error) => deps.onFailure?.('trial_cap', error));
  await settle(deps, allowance, externalId);
}

/** Closes the sandbox's budget and notes what was spent; nothing when the trial never ran there. */
export async function closeAllowance(deps: Deps, externalId: string): Promise<void> {
  const allowance = deps.included;
  if (!allowance) return;
  try {
    const accountId = await withSystem(deps.db, async (c) => {
      const found = await c.query<{ account_id: string }>(
        'select account_id from included_usage where external_id = $1 and held > 0',
        [externalId],
      );
      return found.rows[0]?.account_id;
    });
    if (accountId) await inTurn(accountId, () => close(deps, allowance, externalId));
  } catch (error) {
    // Still held: the next opening closes it.
    deps.onFailure?.('trial_close', error);
  }
}

/** The included agent's host names, once the trial ran in this project's sandbox. */
export async function includedHosts(
  deps: Deps & { runtimes: readonly AgentRuntime[] },
  projectId: string,
): Promise<string[]> {
  if (!includes(deps)) return [];
  const used = await withSystem(deps.db, (c) =>
    c.query(
      `select 1 from included_usage u join sandboxes s on s.external_id = u.external_id
       where s.project_id = $1`,
      [projectId],
    ),
  );
  return used.rowCount ? deps.runtimes.flatMap((r) => [...(r.included?.network ?? [])]) : [];
}
