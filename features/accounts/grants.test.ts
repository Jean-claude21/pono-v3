import { randomBytes } from 'node:crypto';
import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createDatabase,
  createLogger,
  createVault,
  PLATFORM_MIGRATIONS,
  runMigrations,
  withAccount,
  type Database,
} from '@pono/platform';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import {
  accountsRoutes,
  ACCOUNTS_MIGRATIONS,
  keepGrant,
  providerAccessToken,
  type Grant,
  type IdentityProvider,
} from './index.ts';

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const HOUR = 3_600_000;

describe.skipIf(!adminUrl)('provider grants on a real Postgres (005 C6)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  const vault = createVault(randomBytes(32).toString('base64'));
  const refreshed: string[] = [];
  const provider: IdentityProvider = {
    id: 'fake',
    authorizeUrl: (state) => `https://provider.test/?state=${state}`,
    exchange: async (code) => ({
      provider: 'fake',
      subject: code,
      login: code,
      name: null,
      email: null,
      grant: {
        accessToken: `access-${code}`,
        accessExpiresAt: new Date(Date.now() + 8 * HOUR),
        refreshToken: `refresh-${code}`,
        refreshExpiresAt: new Date(Date.now() + 4000 * HOUR),
      },
    }),
    refresh: async (token) => {
      refreshed.push(token);
      if (token === 'revoked') throw new Error('bad_refresh_token');
      return {
        accessToken: `renewed-${refreshed.length}`,
        accessExpiresAt: new Date(Date.now() + 16 * HOUR),
        refreshToken: `rotated-${refreshed.length}`,
        refreshExpiresAt: new Date(Date.now() + 4000 * HOUR),
      };
    },
  };

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [PLATFORM_MIGRATIONS, ACCOUNTS_MIGRATIONS]);
    app = new Hono();
    app.route(
      '/',
      accountsRoutes({
        db,
        providers: [provider],
        adminLogins: [],
        publicUrl: PUBLIC,
        log: createLogger('error', () => {}),
        vault,
      }),
    );
  });

  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  async function signInThrough(code: string): Promise<{ id: string; cookie: string }> {
    const start = await app.request('/auth/sign-in/fake');
    const state = new URL(start.headers.get('location')!).searchParams.get('state')!;
    const back = await app.request(`/auth/callback/fake?code=${code}&state=${state}`, {
      headers: { cookie: `pono_oauth_state=${state}` },
    });
    const cookie = back.headers.get('set-cookie')!.match(/pono_session=[^;]+/)![0];
    const id = (await db.query('select account_id from identities where subject = $1', [code]))
      .rows[0].account_id;
    return { id, cookie };
  }

  it('seals the grant at sign-in and never returns it', async () => {
    const ada = await signInThrough('ada');
    const row = (
      await db.query('select sealed from account_grants where account_id = $1', [ada.id])
    ).rows[0];
    expect(row.sealed).toMatch(/^v1:/);
    expect(row.sealed).not.toContain('access-ada');
    const me = await (await app.request('/v1/me', { headers: { cookie: ada.cookie } })).text();
    expect(me).not.toContain('access-ada');
    const journal = await db.query('select data::text from journal');
    expect(JSON.stringify(journal.rows)).not.toContain('access-ada');
    expect(await providerAccessToken(db, vault, provider, ada.id)).toBe('access-ada');
    expect(refreshed).toEqual([]);
  });

  it('renews an expiring grant and keeps the rotated one', async () => {
    const ada = (await db.query("select account_id from identities where subject = 'ada'")).rows[0]
      .account_id;
    const later = new Date(Date.now() + 8 * HOUR);
    expect(await providerAccessToken(db, vault, provider, ada, later)).toBe('renewed-1');
    expect(refreshed).toEqual(['refresh-ada']);
    // The rotated grant is the one kept: no second renewal while it is fresh.
    expect(await providerAccessToken(db, vault, provider, ada, later)).toBe('renewed-1');
    expect(refreshed).toEqual(['refresh-ada']);
  });

  it('asks to sign in again without a grant or when renewal fails', async () => {
    const bob = await signInThrough('bob');
    await db.query('delete from account_grants where account_id = $1', [bob.id]);
    await expect(providerAccessToken(db, vault, provider, bob.id)).rejects.toMatchObject({
      code: 'reconnect_required',
    });
    const expired: Grant = {
      accessToken: 'old',
      accessExpiresAt: new Date(Date.now() - HOUR),
      refreshToken: 'revoked',
      refreshExpiresAt: null,
    };
    await keepGrant(db, vault, bob.id, 'fake', expired);
    await expect(providerAccessToken(db, vault, provider, bob.id)).rejects.toMatchObject({
      code: 'reconnect_required',
    });
  });

  it('sends the person to the granting provider and back to the page they left', async () => {
    const res = await app.request('/auth/reconnect?next=/projects/shop');
    expect(res.status).toBe(302);
    const location = res.headers.get('location')!;
    expect(location).toMatch(/^https:\/\/provider\.test\/\?state=/);
    const state = new URL(location).searchParams.get('state')!;
    const cookie = res.headers.get('set-cookie')!.match(/pono_oauth_state=([^;]+)/)![1]!;
    const back = await app.request(`/auth/callback/fake?code=ada&state=${state}`, {
      headers: { cookie: `pono_oauth_state=${cookie}` },
    });
    // ada accepted no terms in this database: welcome first, as for any sign-in.
    expect(back.headers.get('location')).toBe('/welcome?next=%2Fprojects%2Fshop');
    await db.query("update accounts set terms_version = '2026-12-17' where login = 'ada'");
    const again = await app.request('/auth/reconnect?next=/projects/shop');
    const state2 = new URL(again.headers.get('location')!).searchParams.get('state')!;
    const cookie2 = again.headers.get('set-cookie')!.match(/pono_oauth_state=([^;]+)/)![1]!;
    const back2 = await app.request(`/auth/callback/fake?code=ada&state=${state2}`, {
      headers: { cookie: `pono_oauth_state=${cookie2}` },
    });
    expect(back2.headers.get('location')).toBe('/projects/shop');
    // Another site is never a destination.
    const evil = await app.request('/auth/reconnect?next=//evil.test');
    expect(evil.headers.get('set-cookie')).not.toContain('evil');
  });

  it('keeps each account to its own grant', async () => {
    const eve = await signInThrough('eve');
    const seen = await withAccount(db, eve.id, async (c) => {
      await c.query(`set local role ${test.restrictedRole}`);
      return (await c.query('select account_id from account_grants')).rows.map((r) => r.account_id);
    });
    expect(seen).toEqual([eve.id]);
  });
});
