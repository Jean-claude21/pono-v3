import { createHash, randomBytes } from 'node:crypto';
import { recordJournal, withAccount, withSystem, type Database, type Scoped } from '@pono/platform';
import {
  Identity,
  roleFor,
  sessionExpiry,
  TERMS_VERSION,
  type Account,
  type Role,
} from './domain.ts';

interface AccountRow {
  id: string;
  login: string;
  name: string | null;
  email: string | null;
  role: Role;
  terms_version: string | null;
  terms_accepted_at: Date | null;
}

const COLUMNS = 'id, login, name, email, role, terms_version, terms_accepted_at';

function toAccount(row: AccountRow): Account {
  return {
    id: row.id,
    login: row.login,
    name: row.name,
    email: row.email,
    role: row.role,
    termsVersion: row.terms_version,
    termsAcceptedAt: row.terms_accepted_at,
  };
}

/** Only the hash of a session token is stored. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * After the provider vouched for someone: finds or creates their account, refreshes the profile
 * and the role, and opens a session. Returns the session token, to put in a cookie.
 */
export async function signIn(
  db: Database,
  identity: Identity,
  options: { adminLogins: readonly string[]; now?: Date },
): Promise<{ token: string; account: Account; created: boolean }> {
  const person = Identity.parse(identity);
  const now = options.now ?? new Date();
  const role = roleFor(person.login, options.adminLogins);
  const token = randomBytes(32).toString('base64url');

  return withSystem(db, async (c) => {
    const known = await c.query<{ account_id: string }>(
      'select account_id from identities where provider = $1 and subject = $2',
      [person.provider, person.subject],
    );
    let row: AccountRow;
    const created = known.rowCount === 0;
    if (created) {
      row = (
        await c.query<AccountRow>(
          `insert into accounts (login, name, email, role) values ($1, $2, $3, $4) returning ${COLUMNS}`,
          [person.login, person.name, person.email, role],
        )
      ).rows[0]!;
      await c.query('insert into identities (provider, subject, account_id) values ($1, $2, $3)', [
        person.provider,
        person.subject,
        row.id,
      ]);
    } else {
      row = (
        await c.query<AccountRow>(
          `update accounts set login = $2, name = $3, email = $4, role = $5 where id = $1 returning ${COLUMNS}`,
          [known.rows[0]!.account_id, person.login, person.name, person.email, role],
        )
      ).rows[0]!;
    }
    // Expired sessions go when someone signs in: no periodic job keeps the database awake.
    await c.query('delete from sessions where expires_at < $1', [now]);
    await c.query('insert into sessions (token_hash, account_id, expires_at) values ($1, $2, $3)', [
      hashToken(token),
      row.id,
      sessionExpiry(now),
    ]);
    await recordJournal(c, {
      accountId: row.id,
      actor: row.login,
      kind: created ? 'account.created' : 'account.signed_in',
      subject: person.provider,
    });
    return { token, account: toAccount(row), created };
  });
}

/** The account behind a session token, or null when unknown or expired. */
export async function resolveSession(
  db: Database,
  token: string,
  now: Date = new Date(),
): Promise<Account | null> {
  return withSystem(db, async (c) => {
    const result = await c.query<AccountRow>(
      `select ${COLUMNS.split(', ')
        .map((column) => `a.${column}`)
        .join(', ')}
       from sessions s join accounts a on a.id = s.account_id
       where s.token_hash = $1 and s.expires_at > $2`,
      [hashToken(token), now],
    );
    const row = result.rows[0];
    return row ? toAccount(row) : null;
  });
}

export async function signOut(db: Database, token: string): Promise<void> {
  await withSystem(db, (c) =>
    c.query('delete from sessions where token_hash = $1', [hashToken(token)]),
  );
}

/** Records, dated, that the person accepted the current terms; kept in the journal too. */
export async function acceptTerms(db: Database, account: Account): Promise<Account> {
  return withAccount(db, account.id, async (c: Scoped) => {
    const row = (
      await c.query<AccountRow>(
        `update accounts set terms_version = $2, terms_accepted_at = now() where id = $1 returning ${COLUMNS}`,
        [account.id, TERMS_VERSION],
      )
    ).rows[0]!;
    await recordJournal(c, {
      accountId: account.id,
      actor: account.login,
      kind: 'account.terms_accepted',
      subject: TERMS_VERSION,
    });
    return toAccount(row);
  });
}

/** Every account, newest first: for administration only (the caller checks the role). */
export async function listAccounts(db: Database): Promise<(Account & { createdAt: Date })[]> {
  return withSystem(db, async (c) => {
    const result = await c.query<AccountRow & { created_at: Date }>(
      `select ${COLUMNS}, created_at from accounts order by created_at desc`,
    );
    return result.rows.map((row) => ({ ...toAccount(row), createdAt: row.created_at }));
  });
}
