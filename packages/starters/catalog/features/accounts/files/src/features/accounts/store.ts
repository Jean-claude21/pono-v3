import type { Db } from '@/platform/db.ts';
import { hashPassword, newToken, tokenHash, verifyPassword } from './crypto.ts';
import { RESET_MINUTES, SESSION_DAYS } from './domain.ts';

export interface Account {
  id: string;
  email: string;
  terms_version: string;
  terms_accepted_at: Date;
}

const FIELDS = 'id, email, terms_version, terms_accepted_at';

/** A new account, the terms' version and the moment they were accepted; `null` if the e-mail is taken. */
export async function createAccount(
  db: Db,
  input: { email: string; password: string; termsVersion: string },
): Promise<Account | null> {
  const hash = await hashPassword(input.password);
  const rows = await db.query<Account>(
    `insert into accounts (email, password_hash, terms_version, terms_accepted_at)
     values ($1, $2, $3, now()) on conflict (email) do nothing returning ${FIELDS}`,
    [input.email, hash, input.termsVersion],
  );
  return rows[0] ?? null;
}

/** The account if the e-mail and the password match; one answer for both mistakes. */
export async function checkCredentials(
  db: Db,
  email: string,
  password: string,
): Promise<Account | null> {
  const rows = await db.query<Account & { password_hash: string }>(
    `select ${FIELDS}, password_hash from accounts where email = $1`,
    [email],
  );
  const found = rows[0];
  if (!found) return null;
  if (!(await verifyPassword(password, found.password_hash))) return null;
  const { password_hash: _hash, ...account } = found;
  return account;
}

/** Opens a session; the token goes in the cookie, only its hash in the table. */
export async function openSession(db: Db, accountId: string): Promise<string> {
  const token = newToken();
  await db.query(
    `insert into account_sessions (token_hash, account_id, expires_at)
     values ($1, $2, now() + make_interval(days => $3))`,
    [tokenHash(token), accountId, SESSION_DAYS],
  );
  return token;
}

export async function accountOfSession(db: Db, token: string | undefined): Promise<Account | null> {
  if (!token) return null;
  const rows = await db.query<Account>(
    `select ${FIELDS.split(', ')
      .map((f) => `a.${f}`)
      .join(', ')}
     from account_sessions s join accounts a on a.id = s.account_id
     where s.token_hash = $1 and s.expires_at > now()`,
    [tokenHash(token)],
  );
  return rows[0] ?? null;
}

export async function closeSession(db: Db, token: string | undefined): Promise<void> {
  if (token)
    await db.query('delete from account_sessions where token_hash = $1', [tokenHash(token)]);
}

/** A reset link's token, valid one hour, for an existing account; `null` for an unknown e-mail. */
export async function createReset(db: Db, email: string): Promise<string | null> {
  const token = newToken();
  const rows = await db.query(
    `insert into password_resets (token_hash, account_id, expires_at)
     select $1, id, now() + make_interval(mins => $3) from accounts where email = $2
     returning account_id`,
    [tokenHash(token), email, RESET_MINUTES],
  );
  return rows.length ? token : null;
}

/**
 * Uses a reset token once: the new password replaces the old one and every open session closes.
 * `false` when the token is unknown, already used or expired.
 */
export async function useReset(db: Db, token: string, password: string): Promise<boolean> {
  const hash = await hashPassword(password);
  return db.transaction(async (tx) => {
    const used = await tx.query<{ account_id: string }>(
      `update password_resets set used_at = now()
       where token_hash = $1 and used_at is null and expires_at > now()
       returning account_id`,
      [tokenHash(token)],
    );
    const accountId = used[0]?.account_id;
    if (!accountId) return false;
    await tx.query('update accounts set password_hash = $1 where id = $2', [hash, accountId]);
    await tx.query('delete from account_sessions where account_id = $1', [accountId]);
    return true;
  });
}
