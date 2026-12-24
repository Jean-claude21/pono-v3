import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { testDb } from '../src/platform/db.ts';
import { checkNewPassword, checkSignUp } from '../src/features/accounts/domain.ts';
import { hashPassword, tokenHash, verifyPassword } from '../src/features/accounts/crypto.ts';
import { countSignUps } from '../src/features/accounts/figures.ts';
import {
  accountOfSession,
  checkCredentials,
  closeSession,
  createAccount,
  createReset,
  openSession,
  useReset,
} from '../src/features/accounts/store.ts';

const good = { email: ' Ada@Example.org ', password: 'long enough 1', confirm: 'long enough 1' };

describe('accounts', () => {
  it('asks for a valid e-mail, the password twice and the terms', () => {
    expect(checkSignUp({ ...good, email: 'nope' })).toEqual({ ok: false, problem: 'email' });
    expect(checkSignUp({ ...good, password: 'short', confirm: 'short', terms: 'on' })).toEqual({
      ok: false,
      problem: 'password_short',
    });
    expect(checkSignUp({ ...good, confirm: 'something else', terms: 'on' })).toEqual({
      ok: false,
      problem: 'password_mismatch',
    });
    expect(checkSignUp(good)).toEqual({ ok: false, problem: 'terms' });
    expect(checkSignUp({ ...good, terms: 'on' })).toEqual({
      ok: true,
      email: 'ada@example.org',
      password: 'long enough 1',
    });
    expect(checkNewPassword({ password: 'long enough 1', confirm: 'long enough 2' })).toEqual({
      ok: false,
      problem: 'password_mismatch',
    });
  });

  it('keeps only a salted hash of the password', async () => {
    const hash = await hashPassword('long enough 1');
    expect(hash).not.toContain('long enough 1');
    expect(hash).not.toBe(await hashPassword('long enough 1'));
    expect(await verifyPassword('long enough 1', hash)).toBe(true);
    expect(await verifyPassword('long enough 2', hash)).toBe(false);
    expect(tokenHash('a')).toHaveLength(64);
  });
});

describe.skipIf(!process.env.TEST_DATABASE_URL)('accounts, on a real Postgres', () => {
  let db: Awaited<ReturnType<typeof testDb>>;
  beforeAll(async () => {
    db = await testDb();
  });
  afterAll(async () => {
    await db?.drop();
  });

  it('counts the sign-ups of a period, its last instant left out', async () => {
    const [from, to] = [new Date('2020-01-08T00:00:00Z'), new Date('2020-01-15T00:00:00Z')];
    for (const at of ['2020-01-07T23:59:59Z', from, '2020-01-10T12:00:00Z', to])
      await db!.query(
        `insert into accounts (email, password_hash, terms_version, terms_accepted_at, created_at)
         values ($1, 'x', '1', $2, $2)`,
        [`${String(+new Date(at))}@example.org`, new Date(at)],
      );
    expect(await countSignUps(db!, { from, to })).toBe(2);
    await db!.query('delete from accounts');
  });

  it('signs up with dated terms, signs in, resets the password once', async () => {
    const account = await createAccount(db!, {
      email: 'ada@example.org',
      password: 'long enough 1',
      termsVersion: '2026-12-20',
    });
    expect(account).toMatchObject({ email: 'ada@example.org', terms_version: '2026-12-20' });
    expect(account!.terms_accepted_at).toBeInstanceOf(Date);
    expect(
      await createAccount(db!, {
        email: 'ada@example.org',
        password: 'x'.repeat(12),
        termsVersion: 'v',
      }),
    ).toBeNull();

    expect(await checkCredentials(db!, 'ada@example.org', 'wrong password')).toBeNull();
    expect(await checkCredentials(db!, 'nobody@example.org', 'long enough 1')).toBeNull();
    const signedIn = await checkCredentials(db!, 'ada@example.org', 'long enough 1');
    expect(signedIn?.id).toBe(account!.id);

    const token = await openSession(db!, account!.id);
    const stored = await db!.query<{ token_hash: string }>(
      'select token_hash from account_sessions',
    );
    expect(stored.map((row) => row.token_hash)).toEqual([tokenHash(token)]);
    expect((await accountOfSession(db!, token))?.email).toBe('ada@example.org');

    expect(await createReset(db!, 'nobody@example.org')).toBeNull();
    const reset = await createReset(db!, 'ada@example.org');
    expect(reset).toBeTruthy();
    expect(await useReset(db!, reset!, 'brand new password')).toBe(true);
    expect(await useReset(db!, reset!, 'another password')).toBe(false);
    expect(await accountOfSession(db!, token)).toBeNull();
    expect(await checkCredentials(db!, 'ada@example.org', 'long enough 1')).toBeNull();
    expect(await checkCredentials(db!, 'ada@example.org', 'brand new password')).not.toBeNull();

    const late = await createReset(db!, 'ada@example.org');
    await db!.query("update password_resets set expires_at = now() - interval '1 minute'");
    expect(await useReset(db!, late!, 'yet another password')).toBe(false);

    const second = await openSession(db!, account!.id);
    await closeSession(db!, second);
    expect(await accountOfSession(db!, second)).toBeNull();
  });
});
