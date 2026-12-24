import { createHash, randomBytes } from 'node:crypto';
import { AppError, withSystem, type Database } from '@pono/platform';
import {
  ACCOUNT_COLUMNS,
  confirmsLogin,
  COPIED,
  JOURNAL_MONTHS,
  LINK_MINUTES,
  PRUNE_EVERY_MS,
} from './domain.ts';

export interface PrivacyDeps {
  db: Database;
  /** The console's public address, for the chat's download link. */
  publicUrl: string;
  /**
   * Deletes one project as in 022b (databases, sandbox, mirror, rows; the repository only when
   * asked). Given by main.ts so this feature never reaches into projects.
   */
  removeProject?: (
    person: { id: string; login: string },
    slug: string,
    repository: boolean,
  ) => Promise<{ repositoryDeleted: boolean }>;
}

interface Person {
  id: string;
  login: string;
}

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

/**
 * Everything Pono keeps about the account, as one JSON-ready object (spec 031). Read as the
 * system with an explicit account filter: some tables (sessions, identities) are system-only.
 */
export async function accountData(
  deps: PrivacyDeps,
  accountId: string,
): Promise<Record<string, unknown>> {
  return withSystem(deps.db, async (c) => {
    const account = await c.query(
      `select ${ACCOUNT_COLUMNS.join(', ')} from accounts where id = $1`,
      [accountId],
    );
    if (!account.rowCount) throw new AppError('not_found', 404);
    const copy: Record<string, unknown> = {
      format: 'pono-account-copy/1',
      made_at: new Date().toISOString(),
      account: account.rows[0],
    };
    for (const part of COPIED) {
      const columns = [
        ...part.columns,
        ...(part.sizes ?? []).map((column) => `octet_length(${column}) as ${column}_size`),
      ];
      const rows = await c.query(
        `select ${columns.join(', ')} from ${part.table} where ${part.by ?? 'account_id'} = $1 order by ${part.order}`,
        [accountId],
      );
      copy[part.key] = rows.rows;
    }
    return copy;
  });
}

/** A link for the chat: the copy, once, for ten minutes. Only the token's hash is kept. */
export async function dataLink(deps: PrivacyDeps, accountId: string): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  await withSystem(deps.db, (c) =>
    c.query(
      `insert into data_links (token_hash, account_id, expires_at)
       values ($1, $2, now() + make_interval(mins => $3))`,
      [hash(token), accountId, LINK_MINUTES],
    ),
  );
  return `${deps.publicUrl.replace(/\/$/, '')}/v1/data/${token}`;
}

/** The copy behind a chat link; the link is spent. Unknown, spent or late: not_found. */
export async function dataByLink(
  deps: PrivacyDeps,
  token: string,
): Promise<{ login: string; copy: Record<string, unknown> }> {
  const found = await withSystem(deps.db, (c) =>
    c.query<{ account_id: string; login: string }>(
      `update data_links l set used_at = now() from accounts a
       where l.token_hash = $1 and l.used_at is null and l.expires_at > now() and a.id = l.account_id
       returning l.account_id, a.login`,
      [hash(token)],
    ),
  );
  const row = found.rows[0];
  if (!row) throw new AppError('not_found', 404);
  return { login: row.login, copy: await accountData(deps, row.account_id) };
}

/**
 * Deletes the account (spec 031) on the login the person wrote: refused while an agent works;
 * each project deleted as in 022b (repositories kept unless asked), then the account with every
 * row that follows it, and its journal lines. A failure on a project leaves the account in place:
 * deleting again finishes the work.
 */
export async function deleteAccount(
  deps: PrivacyDeps,
  person: Person,
  input: { confirm?: unknown; repositories?: unknown },
): Promise<{ projects: number; repositoriesDeleted: number }> {
  if (!confirmsLogin(input.confirm, person.login)) throw new AppError('confirmation_mismatch', 400);
  const repositories = input.repositories === true;
  const { projects, live } = await withSystem(deps.db, async (c) => ({
    projects: (
      await c.query<{ slug: string }>(
        'select slug from projects where account_id = $1 order by created_at',
        [person.id],
      )
    ).rows.map((r) => r.slug),
    live: (
      await c.query(
        "select 1 from works where account_id = $1 and state in ('starting', 'running') limit 1",
        [person.id],
      )
    ).rowCount,
  }));
  if (live) throw new AppError('work_running', 409);
  if (projects.length && !deps.removeProject) throw new AppError('projects_unconfigured', 503);
  let repositoriesDeleted = 0;
  for (const slug of projects) {
    const done = await deps.removeProject!(person, slug, repositories);
    if (done.repositoryDeleted) repositoriesDeleted += 1;
  }
  await withSystem(deps.db, async (c) => {
    // The account first: the journal accepts deleting only the lines of an account that is gone.
    await c.query('delete from accounts where id = $1', [person.id]);
    await c.query('delete from journal where account_id = $1', [person.id]);
  });
  return { projects: projects.length, repositoriesDeleted };
}

let prunedAt = 0;

/**
 * Journal lines older than twelve months go (spec 031). Called inside a request that already
 * uses the database, at most once a day per server: never a timer, so the database sleeps.
 */
export async function pruneJournal(
  deps: Pick<PrivacyDeps, 'db'>,
  now: number = Date.now(),
): Promise<number | null> {
  if (now - prunedAt < PRUNE_EVERY_MS) return null;
  prunedAt = now;
  const done = await withSystem(deps.db, (c) =>
    c.query('delete from journal where at < now() - make_interval(months => $1)', [JOURNAL_MONTHS]),
  );
  return done.rowCount ?? 0;
}

/** For tests: the next pruneJournal runs whatever the time. */
export function resetPruneClock(): void {
  prunedAt = 0;
}
