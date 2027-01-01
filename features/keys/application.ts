import {
  AppError,
  recordJournal,
  withAccount,
  withSystem,
  type Database,
  type Vault,
} from '@pono/platform';
import {
  AGENTS,
  isDated,
  checkConnection,
  connectionEndsAt,
  isAgent,
  QuotaReport,
  sealContext,
  type Agent,
} from './domain.ts';

export interface AgentStatus {
  agent: Agent;
  connectedAt: Date | null;
  /** When the sign-in itself says it ends (spec 076). */
  endsAt: Date | null;
  quotas: { window: string; usedPercent: number | null; resetsAt: Date | null; observedAt: Date }[];
}

interface Person {
  id: string;
  login: string;
}

/** Seals and keeps the person's connection for one agent, replacing the previous one. */
export async function connectAgent(
  db: Database,
  vault: Vault,
  person: Person,
  agent: Agent,
  pasted: string,
): Promise<void> {
  const checked = checkConnection(agent, pasted);
  if (!checked.ok) throw new AppError(checked.problem, 400);
  const endsAt = connectionEndsAt(agent, checked.value);
  if (endsAt && endsAt <= new Date()) throw new AppError('sign_in_ended', 400);
  const sealed = vault.seal(checked.value, sealContext(person.id, agent));
  await withAccount(db, person.id, async (c) => {
    await c.query(
      `insert into agent_connections (account_id, agent, sealed, ends_at) values ($1, $2, $3, $4)
       on conflict (account_id, agent) do update
       set sealed = excluded.sealed, ends_at = excluded.ends_at, connected_at = now()`,
      [person.id, agent, sealed, endsAt],
    );
    // A new secret may be another subscription: the quotas seen with the old one no longer hold.
    await c.query('delete from agent_quotas where account_id = $1 and agent = $2', [
      person.id,
      agent,
    ]);
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: 'agent.connected',
      subject: agent,
    });
  });
}

/** Forgets the connection and its measured quotas everywhere (sandboxes lose it at their next work, spec 006). */
export async function disconnectAgent(db: Database, person: Person, agent: Agent): Promise<void> {
  await withAccount(db, person.id, async (c) => {
    const removed = await c.query(
      'delete from agent_connections where account_id = $1 and agent = $2',
      [person.id, agent],
    );
    await c.query('delete from agent_quotas where account_id = $1 and agent = $2', [
      person.id,
      agent,
    ]);
    if (removed.rowCount) {
      await recordJournal(c, {
        accountId: person.id,
        actor: person.login,
        kind: 'agent.disconnected',
        subject: agent,
      });
    }
  });
}

/** What the console shows: connected or not, since when, and the last quotas; never the value. */
export async function agentStatuses(db: Database, accountId: string): Promise<AgentStatus[]> {
  return withAccount(db, accountId, async (c) => {
    const connections = await c.query<{ agent: Agent; connected_at: Date; ends_at: Date | null }>(
      'select agent, connected_at, ends_at from agent_connections where account_id = $1',
      [accountId],
    );
    const quotas = await c.query<{
      agent: Agent;
      quota_window: string;
      used_percent: string | null;
      resets_at: Date | null;
      observed_at: Date;
    }>(
      'select agent, quota_window, used_percent, resets_at, observed_at from agent_quotas where account_id = $1 order by quota_window',
      [accountId],
    );
    return AGENTS.map((agent) => ({
      agent,
      connectedAt: connections.rows.find((row) => row.agent === agent)?.connected_at ?? null,
      endsAt: connections.rows.find((row) => row.agent === agent)?.ends_at ?? null,
      quotas: quotas.rows
        .filter((row) => row.agent === agent)
        .map((row) => ({
          window: row.quota_window,
          usedPercent: row.used_percent === null ? null : Number(row.used_percent),
          resetsAt: row.resets_at,
          observedAt: row.observed_at,
        })),
    }));
  });
}

/**
 * The connection in clear, for the work runner only (spec 007): Pono itself, never an API answer.
 * Null when the person has not connected this agent, or when nothing connects it (spec 064).
 */
export async function openConnection(
  db: Database,
  vault: Vault,
  accountId: string,
  agent: string,
): Promise<string | null> {
  if (!isAgent(agent)) return null;
  const sealed = await withSystem(db, async (c) => {
    const result = await c.query<{ sealed: string; ends_at: Date | null }>(
      'select sealed, ends_at from agent_connections where account_id = $1 and agent = $2',
      [accountId, agent],
    );
    return result.rows[0] ?? null;
  });
  if (sealed === null) return null;
  const value = vault.open(sealed.sealed, sealContext(accountId, agent));
  // Linked before the date was kept: learnt at the first use, so the page stops saying « linked ».
  const endsAt = sealed.ends_at ? null : connectionEndsAt(agent, value);
  if (endsAt) {
    await withSystem(db, (c) =>
      c.query(
        'update agent_connections set ends_at = $3 where account_id = $1 and agent = $2 and sealed = $4',
        [accountId, agent, endsAt, sealed.sealed],
      ),
    );
  }
  return value;
}

/**
 * Reads the end date of the connections linked before it was kept, so that an ended one is never
 * chosen for a work (spec 076).
 */
export async function learnEnds(db: Database, vault: Vault, accountId: string): Promise<void> {
  for (const status of await agentStatuses(db, accountId)) {
    if (status.connectedAt && !status.endsAt && isDated(status.agent))
      await openConnection(db, vault, accountId, status.agent).catch(() => null);
  }
}

/** Keeps the latest quota an agent reported during a work (spec 007 calls it). */
export async function recordQuota(
  db: Database,
  accountId: string,
  agent: string,
  report: QuotaReport,
): Promise<void> {
  if (!isAgent(agent)) return;
  const quota = QuotaReport.parse(report);
  await withSystem(db, (c) =>
    c.query(
      `insert into agent_quotas (account_id, agent, quota_window, used_percent, resets_at, observed_at)
       values ($1, $2, $3, $4, $5, now())
       on conflict (account_id, agent, quota_window)
       do update set used_percent = excluded.used_percent, resets_at = excluded.resets_at, observed_at = now()`,
      [accountId, agent, quota.window, quota.usedPercent, quota.resetsAt],
    ),
  );
}
