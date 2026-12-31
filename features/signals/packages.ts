import type { SignalsResponse } from '@pono/contracts';
import { withAccount, withSystem } from '@pono/platform';
import {
  flawKey,
  flawSignal,
  installed,
  isGrave,
  keysOf,
  LOT_DAYS,
  lotSignal,
  versionsOf,
  type Flaw,
} from './domain-packages.ts';
import type { SignalKind, SignalState } from './domain.ts';
import type { SignalsDeps, WatchedSite } from './ports.ts';

const DAY_MS = 86_400_000;
const dayOf = (at: Date) => at.toISOString().slice(0, 10);

interface Found {
  kind: SignalKind;
  message: string;
  detail: string | null;
  path: string | null;
  fingerprint: string;
}
interface Known {
  fingerprint: string;
  kind: 'package' | 'old';
  state: SignalState;
  detail: string | null;
}

/** When each project was last read, so that the hours in between ask nothing of the database. */
export async function rememberPackages(deps: SignalsDeps): Promise<void> {
  if (!deps.packages) return;
  const read = await withSystem(deps.db, (c) =>
    c.query<{ project_id: string; looked_at: Date }>(
      'select project_id, looked_at from package_checks',
    ),
  );
  for (const row of read.rows) deps.memory.packages.set(row.project_id, dayOf(row.looked_at));
}

/**
 * The packages of a live application, once a day (spec 075): a grave flaw becomes a signal at once,
 * the rest one lot a month. A registry or a repository that does not answer says nothing.
 */
export async function lookPackages(
  deps: SignalsDeps,
  site: WatchedSite,
  now: Date,
  write: { note(found: Found): Promise<unknown>; close(print: string): Promise<unknown> },
): Promise<void> {
  const source = deps.packages;
  if (!source || deps.memory.packages.get(site.projectId) === dayOf(now)) return;
  // Tried once a day, whatever comes of it.
  deps.memory.packages.set(site.projectId, dayOf(now));
  const text = await source.lock(site.projectId);
  if (text === null)
    return void (await save(deps, site, now, { followed: false, total: 0, flaws: 0 }));
  const packages = installed(text, source.serves);
  if (!packages) throw new Error('unreadable lock file');
  const flaws = packages.length ? await source.flaws(versionsOf(packages)) : [];
  const grave = flaws.filter((flaw) => isGrave(flaw, packages));
  const { known, lotSince } = await withSystem(deps.db, async (c) => {
    const signals = await c.query<Known>(
      `select fingerprint, kind, state, detail from signals
       where project_id = $1 and kind in ('package', 'old') and state <> 'fixed'`,
      [site.projectId],
    );
    const check = await c.query<{ since: Date }>(
      'select coalesce(lot_at, first_at) as since from package_checks where project_id = $1',
      [site.projectId],
    );
    return { known: signals.rows, lotSince: check.rows[0]?.since ?? now };
  });
  const present = new Set(grave.map(flawKey));
  const said = known.filter((one) => one.kind === 'package');
  // Nothing of it is installed any more: someone repaired it.
  for (const one of said)
    if (one.state === 'open' && !keysOf(one.detail).some((key) => present.has(key)))
      await write.close(one.fingerprint);
  const told = new Set(said.flatMap((one) => keysOf(one.detail)));
  const fresh = grave.filter((flaw) => !told.has(flawKey(flaw)));
  if (fresh.length) await write.note(flawSignal(fresh, packages));
  const lotDue =
    +now - +lotSince >= LOT_DAYS * DAY_MS &&
    !known.some((one) => one.kind === 'old' && one.state !== 'ignored');
  if (lotDue) {
    const latest: Record<string, string> = {};
    for (const { name } of packages.filter((one) => one.direct)) {
      const version = await source.latest(name).catch(() => null);
      if (version) latest[name] = version;
    }
    const light = flaws.filter((flaw: Flaw) => !isGrave(flaw, packages));
    const lot = lotSignal(dayOf(now), packages, light, latest);
    if (lot) await write.note(lot);
  }
  await save(deps, site, now, {
    followed: true,
    total: packages.length,
    flaws: grave.length,
    ...(lotDue ? { lot: true } : {}),
  });
}

async function save(
  deps: SignalsDeps,
  site: WatchedSite,
  now: Date,
  read: { followed: boolean; total: number; flaws: number; lot?: true },
) {
  await withSystem(deps.db, (c) =>
    c.query(
      `insert into package_checks (project_id, account_id, followed, total, flaws, first_at, looked_at)
       select p.id, p.account_id, $3, $4, $5, $6, $6 from projects p where p.id = $1 and p.account_id = $2
       on conflict (project_id) do update set followed = excluded.followed, total = excluded.total,
         flaws = excluded.flaws, looked_at = excluded.looked_at,
         lot_at = case when $7 then excluded.looked_at else package_checks.lot_at end`,
      [
        site.projectId,
        site.accountId,
        read.followed,
        read.total,
        read.flaws,
        now,
        Boolean(read.lot),
      ],
    ),
  );
}

/** What the last reading said, for the person; null when none was done. */
export async function packagesRead(
  deps: Pick<SignalsDeps, 'db'>,
  accountId: string,
  projectId: string,
): Promise<SignalsResponse['packages']> {
  return withAccount(deps.db, accountId, async (c) => {
    const found = await c.query<{
      followed: boolean;
      total: number;
      flaws: number;
      looked_at: Date;
    }>('select followed, total, flaws, looked_at from package_checks where project_id = $1', [
      projectId,
    ]);
    const row = found.rows[0];
    return row
      ? {
          followed: row.followed,
          total: row.total,
          flaws: row.flaws,
          lookedAt: row.looked_at.toISOString(),
        }
      : null;
  });
}
