import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import {
  createDatabase,
  createLogger,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  withAccount,
  type Database,
} from '@pono/platform';
import {
  ACCOUNTS_MIGRATIONS,
  accountsRoutes,
  acceptTerms,
  hashToken,
  listAccounts,
  resolveSession,
  signIn,
  TERMS_VERSION,
  type IdentityProvider,
} from './index.ts';

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';

/** A provider that vouches for whoever the code names. */
const fakeProvider: IdentityProvider = {
  id: 'fake',
  authorizeUrl: (state, redirectUri, hint) =>
    `https://provider.test/authorize?state=${state}&redirect=${encodeURIComponent(redirectUri)}&hint=${hint ?? ''}`,
  exchange: async (code) => {
    if (code === 'refused') throw new Error('refused');
    return {
      provider: 'fake',
      subject: `id-${code}`,
      login: code,
      name: null,
      email: `${code}@example.com`,
    };
  },
};

describe.skipIf(!adminUrl)('accounts on a real Postgres', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [PLATFORM_MIGRATIONS, ACCOUNTS_MIGRATIONS]);
    app = new Hono();
    app.route(
      '/',
      accountsRoutes({
        db,
        providers: [fakeProvider],
        adminLogins: ['root'],
        publicUrl: PUBLIC,
        log: createLogger('error', () => {}),
      }),
    );
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
  });

  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  /** Runs the whole browser dance: sign-in redirect, state cookie, callback, session cookie. */
  async function browserSignIn(login: string): Promise<{ cookie: string; landing: string }> {
    const start = await app.request('/auth/sign-in/fake');
    const state = new URL(start.headers.get('location')!).searchParams.get('state')!;
    const stateCookie = start.headers.get('set-cookie')!.split(';')[0]!;
    const back = await app.request(`/auth/callback/fake?code=${login}&state=${state}`, {
      headers: { cookie: stateCookie },
    });
    const session = back.headers
      .getSetCookie()
      .find((c) => c.startsWith('pono_session='))!
      .split(';')[0]!;
    return { cookie: session, landing: back.headers.get('location')! };
  }

  it('turns away a login that is not listed, and creates nothing (059: C4)', async () => {
    const closed = new Hono().route(
      '/',
      accountsRoutes({
        db,
        providers: [fakeProvider],
        adminLogins: ['root'],
        signInLogins: ['guest'],
        publicUrl: PUBLIC,
        log: createLogger('error', () => {}),
      }),
    );
    const enter = async (login: string) => {
      const start = await closed.request('/auth/sign-in/fake');
      const state = new URL(start.headers.get('location')!).searchParams.get('state')!;
      const back = await closed.request(`/auth/callback/fake?code=${login}&state=${state}`, {
        headers: { cookie: start.headers.get('set-cookie')!.split(';')[0]! },
      });
      return {
        to: back.headers.get('location'),
        session: back.headers.getSetCookie().some((c) => c.startsWith('pono_session=')),
      };
    };
    expect(await enter('stranger')).toEqual({ to: '/sign-in?error=closed', session: false });
    expect((await listAccounts(db)).map((a) => a.login)).not.toContain('stranger');
    expect((await enter('guest')).session).toBe(true);
  });

  it('signs a new person in, then the same account again (C1)', async () => {
    const first = await signIn(db, await fakeProvider.exchange('ada', ''), { adminLogins: [] });
    const again = await signIn(db, await fakeProvider.exchange('ada', ''), { adminLogins: [] });
    expect(first.created).toBe(true);
    expect(again.created).toBe(false);
    expect(again.account.id).toBe(first.account.id);
  });

  it('keeps only the hash of a session token (C2)', async () => {
    const { token } = await signIn(db, await fakeProvider.exchange('ada', ''), { adminLogins: [] });
    const stored = await db.query('select token_hash from sessions where token_hash = $1', [
      hashToken(token),
    ]);
    expect(stored.rowCount).toBe(1);
    const raw = await db.query('select 1 from sessions where token_hash = $1', [token]);
    expect(raw.rowCount).toBe(0);
    expect(await resolveSession(db, 'not-a-token')).toBeNull();
    expect(await resolveSession(db, token, new Date(Date.now() + 31 * 86_400_000))).toBeNull();
  });

  it('goes through the browser flow to the welcome screen, then home once accepted (C3)', async () => {
    const { cookie, landing } = await browserSignIn('bob');
    expect(landing).toBe('/welcome');
    const me = await app.request('/v1/me', { headers: { cookie } });
    expect(await me.json()).toMatchObject({ login: 'bob', role: 'member', termsAccepted: false });

    const refused = await app.request('/v1/me/terms', {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json', origin: PUBLIC },
      body: JSON.stringify({ accepted: false }),
    });
    expect(refused.status).toBe(400);

    const accepted = await app.request('/v1/me/terms', {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json', origin: PUBLIC },
      body: JSON.stringify({ accepted: true }),
    });
    expect(await accepted.json()).toMatchObject({ termsAccepted: true });
    const row = await db.query(
      "select terms_version, terms_accepted_at from accounts where login = 'bob'",
    );
    expect(row.rows[0].terms_version).toBe(TERMS_VERSION);
    expect(row.rows[0].terms_accepted_at).toBeInstanceOf(Date);

    expect((await browserSignIn('bob')).landing).toBe('/');
  });

  it('refuses a callback with a wrong or missing state (C4)', async () => {
    const start = await app.request('/auth/sign-in/fake');
    const stateCookie = start.headers.get('set-cookie')!.split(';')[0]!;
    const forged = await app.request('/auth/callback/fake?code=eve&state=forged', {
      headers: { cookie: stateCookie },
    });
    expect(forged.headers.get('location')).toBe('/sign-in?error=state');
    const noCookie = await app.request('/auth/callback/fake?code=eve&state=x');
    expect(noCookie.headers.get('location')).toBe('/sign-in?error=state');
    const refused = await (async () => {
      const s = await app.request('/auth/sign-in/fake');
      const st = new URL(s.headers.get('location')!).searchParams.get('state')!;
      return app.request(`/auth/callback/fake?code=refused&state=${st}`, {
        headers: { cookie: s.headers.get('set-cookie')!.split(';')[0]! },
      });
    })();
    expect(refused.headers.get('location')).toBe('/sign-in?error=provider');
  });

  it('refuses a POST from another site or without JSON (C5)', async () => {
    const { cookie } = await browserSignIn('carol');
    const crossSite = await app.request('/v1/me/terms', {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json', origin: 'https://evil.test' },
      body: JSON.stringify({ accepted: true }),
    });
    expect(crossSite.status).toBe(403);
    const form = await app.request('/v1/me/terms', {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' },
      body: 'accepted=true',
    });
    expect(form.status).toBe(403);
  });

  it('lets only admins list the accounts (C6)', async () => {
    const member = await browserSignIn('dave');
    expect(
      (await app.request('/v1/admin/accounts', { headers: { cookie: member.cookie } })).status,
    ).toBe(403);
    const admin = await browserSignIn('root');
    const list = await app.request('/v1/admin/accounts', { headers: { cookie: admin.cookie } });
    expect(list.status).toBe(200);
    const logins = ((await list.json()) as { accounts: { login: string }[] }).accounts.map(
      (a) => a.login,
    );
    expect(logins).toEqual(expect.arrayContaining(['ada', 'bob', 'root']));
    expect((await app.request('/v1/admin/accounts')).status).toBe(401);
  });

  it('signs out: the session no longer opens (C7)', async () => {
    const { cookie } = await browserSignIn('erin');
    const out = await app.request('/auth/sign-out', {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json', origin: PUBLIC },
    });
    expect(out.status).toBe(204);
    expect((await app.request('/v1/me', { headers: { cookie } })).status).toBe(401);
  });

  it('lets a person change only their own terms, never their role (C8)', async () => {
    const { account: ada } = await signIn(db, await fakeProvider.exchange('ada', ''), {
      adminLogins: [],
    });
    const { account: frank } = await signIn(db, await fakeProvider.exchange('frank', ''), {
      adminLogins: [],
    });
    const asAda = async (sql: string, params: unknown[] = []) =>
      withAccount(db, ada.id, async (c) => {
        await c.query(`set local role ${test.restrictedRole}`);
        return c.query(sql, params);
      });
    await expect(
      asAda("update accounts set role = 'admin' where id = $1", [ada.id]),
    ).rejects.toThrow(/only the terms columns/);
    const other = await asAda("update accounts set terms_version = 'x' where id = $1", [frank.id]);
    expect(other.rowCount).toBe(0);
    const seen = await asAda('select login from accounts');
    expect(seen.rows.map((r) => r.login)).toEqual(['ada']);
    await expect(asAda('select * from sessions')).resolves.toMatchObject({ rowCount: 0 });
    expect((await acceptTerms(db, ada)).termsVersion).toBe(TERMS_VERSION);
  });
});
