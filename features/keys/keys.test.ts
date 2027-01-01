import { randomBytes } from 'node:crypto';
import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import {
  createDatabase,
  createVault,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  withAccount,
  type Database,
} from '@pono/platform';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import {
  agentStatuses,
  isUsable,
  KEYS_MIGRATIONS,
  keysRoutes,
  openConnection,
  recordQuota,
  sealContext,
} from './index.ts';

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const CLAUDE = `sk-ant-oat01-${'c'.repeat(48)}`;

describe.skipIf(!adminUrl)('keys on a real Postgres', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  const vault = createVault(randomBytes(32).toString('base64'));

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [PLATFORM_MIGRATIONS, ACCOUNTS_MIGRATIONS, KEYS_MIGRATIONS]);
    app = new Hono();
    app.route('/', keysRoutes({ db, vault, publicUrl: PUBLIC }));
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
  });

  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('the database keeps any well-formed agent, and refuses a malformed name (069, C2)', async () => {
    const { account } = await signIn(
      db,
      { provider: 'fake', subject: 'later', login: 'later', name: null, email: null },
      { adminLogins: [] },
    );
    const keep = (agent: string) =>
      withAccount(db, account.id, (c) =>
        c.query('insert into agent_connections (account_id, agent, sealed) values ($1, $2, $3)', [
          account.id,
          agent,
          'x',
        ]),
      );
    await keep('gemini-cli');
    await expect(keep('Not An Agent')).rejects.toThrow(/agent_check/);
    await withAccount(db, account.id, (c) =>
      c.query('delete from agent_connections where account_id = $1', [account.id]),
    );
  });

  async function person(login: string, accept = true) {
    const { token, account } = await signIn(
      db,
      { provider: 'fake', subject: login, login, name: null, email: null },
      { adminLogins: [] },
    );
    if (accept) {
      await db.query("update accounts set terms_version = '2026-12-29' where id = $1", [
        account.id,
      ]);
    }
    return { cookie: `pono_session=${token}`, account };
  }

  const send = (cookie: string, method: string, path: string, body?: unknown) =>
    app.request(path, {
      method,
      headers: { cookie, 'content-type': 'application/json', origin: PUBLIC },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

  it('connects Claude: sealed in base, never returned, journal without the value (C1, C3)', async () => {
    const ada = await person('ada');
    expect((await send(ada.cookie, 'PUT', '/v1/agents/claude', { secret: CLAUDE })).status).toBe(
      204,
    );
    const stored = await db.query('select sealed from agent_connections');
    expect(stored.rows[0].sealed).toMatch(/^v1:/);
    expect(stored.rows[0].sealed).not.toContain(CLAUDE);
    const list = await app.request('/v1/agents', { headers: { cookie: ada.cookie } });
    const text = await list.text();
    expect(text).not.toContain(CLAUDE);
    expect(
      JSON.parse(text).agents.find((a: { agent: string }) => a.agent === 'claude').connectedAt,
    ).not.toBeNull();
    const journal = await db.query(
      "select kind, subject, data::text from journal where kind like 'agent.%'",
    );
    expect(journal.rows).toEqual([{ kind: 'agent.connected', subject: 'claude', data: '{}' }]);
    expect(await openConnection(db, vault, ada.account.id, 'claude')).toBe(CLAUDE);
  });

  it('refuses an API key or garbage with a code the console translates (C2)', async () => {
    const bob = await person('bob');
    const apiKey = await send(bob.cookie, 'PUT', '/v1/agents/claude', {
      secret: `sk-ant-api03-${'k'.repeat(40)}`,
    });
    expect(apiKey.status).toBe(400);
    expect(await apiKey.json()).toEqual({ error: { code: 'api_key_refused' } });
    expect((await send(bob.cookie, 'PUT', '/v1/agents/gemini', { secret: 'x' })).status).toBe(404);
  });

  it('keeps each account to its own connections (C4)', async () => {
    const eve = await person('eve');
    const ada = (await db.query("select id from accounts where login = 'ada'")).rows[0].id;
    const seen = await withAccount(db, eve.account.id, async (c) => {
      await c.query(`set local role ${test.restrictedRole}`);
      return c.query('select * from agent_connections');
    });
    expect(seen.rowCount).toBe(0);
    // A sealed value copied onto another account does not open.
    const sealed = (
      await db.query('select sealed from agent_connections where account_id = $1', [ada])
    ).rows[0].sealed;
    await db.query(
      "insert into agent_connections (account_id, agent, sealed) values ($1, 'claude', $2)",
      [eve.account.id, sealed],
    );
    await expect(openConnection(db, vault, eve.account.id, 'claude')).rejects.toThrow();
  });

  it('shows the last quota per window (C6)', async () => {
    const ada = await person('ada');
    await recordQuota(db, ada.account.id, 'claude', {
      window: 'five_hour',
      usedPercent: 40,
      resetsAt: new Date('2026-12-18T15:00:00Z'),
    });
    await recordQuota(db, ada.account.id, 'claude', {
      window: 'five_hour',
      usedPercent: 72,
      resetsAt: new Date('2026-12-18T15:00:00Z'),
    });
    const list = (await (
      await app.request('/v1/agents', { headers: { cookie: ada.cookie } })
    ).json()) as {
      agents: { agent: string; quotas: { window: string; usedPercent: number }[] }[];
    };
    expect(list.agents.find((a) => a.agent === 'claude')!.quotas).toMatchObject([
      { window: 'five_hour', usedPercent: 72 },
    ]);
  });

  it('forgets the old quotas when a new secret is connected (found in the real run, E8)', async () => {
    const bea = await person('bea');
    const put = () =>
      app.request('/v1/agents/claude', {
        method: 'PUT',
        headers: { cookie: bea.cookie, 'content-type': 'application/json', origin: PUBLIC },
        body: JSON.stringify({ secret: CLAUDE }),
      });
    expect((await put()).status).toBe(204);
    await recordQuota(db, bea.account.id, 'claude', {
      window: 'five_hour',
      usedPercent: 20,
      resetsAt: new Date('2026-12-18T15:00:00Z'),
    });
    expect((await put()).status).toBe(204);
    const list = (await (
      await app.request('/v1/agents', { headers: { cookie: bea.cookie } })
    ).json()) as { agents: { agent: string; quotas: unknown[] }[] };
    expect(list.agents.find((a) => a.agent === 'claude')!.quotas).toEqual([]);
  });

  it('forgets a connection and its quotas everywhere (C5)', async () => {
    const ada = await person('ada');
    expect((await send(ada.cookie, 'PUT', '/v1/agents/claude', { secret: CLAUDE })).status).toBe(
      204,
    );
    expect((await send(ada.cookie, 'DELETE', '/v1/agents/claude')).status).toBe(204);
    expect(await openConnection(db, vault, ada.account.id, 'claude')).toBeNull();
    const left = await db.query(
      'select count(*)::int as n from agent_quotas where account_id = $1',
      [ada.account.id],
    );
    expect(left.rows[0].n).toBe(0);
  });

  it('knows when a sign-in ends, refuses an ended one, and learns the date of an older one (076)', async () => {
    const file = (exp: number) =>
      JSON.stringify({
        tokens: {
          refresh_token: 'r',
          access_token: `h.${Buffer.from(JSON.stringify({ exp })).toString('base64url')}.s`,
        },
      });
    const { account, cookie } = await person('ending');
    const call = (method: string, path: string, body: unknown) => send(cookie, method, path, body);
    const later = Math.floor(Date.now() / 1000) + 86_400;
    const past = Math.floor(Date.now() / 1000) - 60;
    const refused = await call('PUT', '/v1/agents/codex', { secret: file(past) });
    expect(refused.status).toBe(400);
    expect(await refused.json()).toMatchObject({ error: { code: 'sign_in_ended' } });
    expect((await call('PUT', '/v1/agents/codex', { secret: file(later) })).status).toBe(204);
    const codex = async () =>
      (await agentStatuses(db, account.id)).find((s) => s.agent === 'codex')!;
    expect((await codex()).endsAt?.getTime()).toBe(later * 1000);
    expect(isUsable(await codex())).toBe(true);

    // A connection kept before the date was known, and ended since.
    await db.query(
      'update agent_connections set ends_at = null, sealed = $2 where account_id = $1',
      [account.id, vault.seal(file(past), sealContext(account.id, 'codex'))],
    );
    expect(isUsable(await codex())).toBe(true);
    await openConnection(db, vault, account.id, 'codex');
    expect(isUsable(await codex())).toBe(false);
  });

  it('needs a session with accepted terms, and the vault to connect (C7)', async () => {
    expect((await app.request('/v1/agents')).status).toBe(401);
    const zoe = await person('zoe', false);
    expect((await app.request('/v1/agents', { headers: { cookie: zoe.cookie } })).status).toBe(403);
    const noVault = new Hono();
    noVault.route('/', keysRoutes({ db, vault: undefined, publicUrl: PUBLIC }));
    noVault.onError((error, c) =>
      c.json(toErrorBody(error).body, toErrorBody(error).status as 400),
    );
    const ada = await person('ada');
    const res = await noVault.request('/v1/agents/claude', {
      method: 'PUT',
      headers: { cookie: ada.cookie, 'content-type': 'application/json', origin: PUBLIC },
      body: JSON.stringify({ secret: CLAUDE }),
    });
    expect(res.status).toBe(503);
  });
});
