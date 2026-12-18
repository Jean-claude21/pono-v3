import { randomBytes } from 'node:crypto';
import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import { connectAgent, disconnectAgent, KEYS_MIGRATIONS } from '@pono/keys';
import { PROJECTS_MIGRATIONS } from '@pono/projects';
import {
  createDatabase,
  createVault,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  type Database,
} from '@pono/platform';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import {
  issuePass,
  passHash,
  relayRoutes,
  WORK_MIGRATIONS,
  workRoutes,
  type AgentRuntime,
  type HostStatus,
  type SandboxHost,
  type WorkDeps,
} from './index.ts';

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const RELAY = 'https://pono.test/relay/model';
const REAL = `sk-ant-oat01-${'r'.repeat(48)}`;

/** A sandbox host in memory that records every call. */
function fakeHost() {
  const calls: string[] = [];
  const boxes = new Map<string, HostStatus>();
  let n = 0;
  let listening = false;
  const host: SandboxHost = {
    base: { home: '/home/node', path: '/usr/bin' },
    async create() {
      n += 1;
      calls.push('create');
      boxes.set(`box-${n}`, 'provisioning');
      return { externalId: `box-${n}`, status: 'provisioning', region: 'eu' };
    },
    async status(id) {
      const s = boxes.get(id) ?? null;
      if (s === 'provisioning') boxes.set(id, 'running');
      return s;
    },
    async wake(id) {
      calls.push(`wake:${id}`);
      if (!boxes.has(id)) throw new Error('gone');
      boxes.set(id, 'running');
    },
    async sleep(id) {
      calls.push(`sleep:${id}`);
      boxes.set(id, 'sleeping');
    },
    async destroy(id) {
      calls.push(`destroy:${id}`);
      boxes.delete(id);
    },
    async setNetwork(id, allow) {
      calls.push(`network:${id}:${allow.join(',')}`);
    },
    async run(id, command) {
      if (command.includes('npm install')) {
        calls.push(`prepare:${id}`);
        return { exitCode: 0, stdout: 'pono-ready\n', stderr: '' };
      }
      return { exitCode: 0, stdout: listening ? '200' : '000', stderr: '' };
    },
    async previewLink(id, port) {
      return {
        url: `https://${id}.preview.test:${port}/?sig=x`,
        expiresAt: new Date('2027-01-01'),
      };
    },
  };
  return { calls, host, boxes, listen: (on: boolean) => (listening = on) };
}

/** A runtime that records what would reach the model provider. */
function fakeRuntime() {
  const forwarded: {
    path: string;
    token: string;
    headers: Record<string, string>;
    body: string;
  }[] = [];
  const runtime: AgentRuntime = {
    agent: 'claude',
    packages: ['adapter@1.0.0'],
    environment: (pass, relayUrl) => ({ AGENT_TOKEN: pass, AGENT_URL: relayUrl }),
    async forward(input) {
      forwarded.push({
        path: input.pathAndQuery,
        token: input.token,
        headers: Object.fromEntries(input.headers),
        body: input.body ? new TextDecoder().decode(input.body) : '',
      });
      return new Response('data: {"type":"message_stop"}\n\n', {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
      });
    },
  };
  return { runtime, forwarded };
}

describe.skipIf(!adminUrl)('sandbox and model relay on a real Postgres', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  let deps: WorkDeps;
  const vault = createVault(randomBytes(32).toString('base64'));
  const hosts = fakeHost();
  const model = fakeRuntime();

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      KEYS_MIGRATIONS,
      PROJECTS_MIGRATIONS,
      WORK_MIGRATIONS,
    ]);
    deps = {
      db,
      vault,
      host: hosts.host,
      runtimes: [model.runtime],
      relayUrl: RELAY,
      pause: async () => {},
    };
    app = new Hono();
    app.route('/', workRoutes({ db, deps, publicUrl: PUBLIC }));
    app.route('/', relayRoutes({ deps }));
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
  });

  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  async function person(login: string, project = 'shop') {
    const { token, account } = await signIn(
      db,
      { provider: 'fake', subject: login, login, name: null, email: null },
      { adminLogins: [] },
    );
    await db.query("update accounts set terms_version = '2026-12-17' where id = $1", [account.id]);
    await db.query(
      "insert into projects (account_id, slug, name, state) values ($1, $2, $2, 'ready') on conflict do nothing",
      [account.id, project],
    );
    return { cookie: `pono_session=${token}`, account };
  }

  const send = (cookie: string, path: string, method = 'POST') =>
    app.request(path, {
      method,
      headers: { cookie, origin: PUBLIC, 'content-type': 'application/json' },
    });
  type Answer = { state: string; failure: string | null; network: string[]; url: string };
  const body = async (res: Response | Promise<Response>) => (await (await res).json()) as Answer;
  const state = async (cookie: string) =>
    ((await body(send(cookie, '/v1/projects/shop/sandbox', 'GET'))) as { state: string }).state;

  it('opens once, wakes after, pauses, stops and recreates; journals no secret (C3)', async () => {
    const ada = await person('ada');
    expect(await state(ada.cookie)).toBe('none');
    const opened = await body(send(ada.cookie, '/v1/projects/shop/sandbox/open'));
    expect(opened).toEqual({
      state: 'running',
      failure: null,
      network: ['pono.test', 'registry.npmjs.org'],
      idleMinutes: 15,
    });
    expect(hosts.calls).toEqual([
      'create',
      'network:box-1:pono.test,registry.npmjs.org',
      'prepare:box-1',
    ]);
    await send(ada.cookie, '/v1/projects/shop/sandbox/open');
    expect(hosts.calls.filter((c) => c === 'create')).toHaveLength(1);
    expect((await body(send(ada.cookie, '/v1/projects/shop/sandbox/pause'))).state).toBe('paused');
    expect((await body(send(ada.cookie, '/v1/projects/shop/sandbox/open'))).state).toBe('running');
    expect(hosts.calls).toContain('wake:box-1');
    // The host paused it by itself: the sheet says so.
    hosts.boxes.set('box-1', 'sleeping');
    expect(await state(ada.cookie)).toBe('paused');
    await send(ada.cookie, '/v1/projects/shop/sandbox/open');
    const stopped = await body(send(ada.cookie, '/v1/projects/shop/sandbox/stop'));
    expect(stopped.state).toBe('stopped');
    expect(hosts.calls).toContain('destroy:box-1');
    expect((await body(send(ada.cookie, '/v1/projects/shop/sandbox/open'))).state).toBe('running');
    expect(hosts.calls.filter((c) => c === 'create')).toHaveLength(2);
    const journal = await db.query(
      "select kind, data::text as data from journal where kind like 'sandbox.%' and account_id = $1 order by id",
      [ada.account.id],
    );
    expect(journal.rows.map((r) => r.kind)).toEqual([
      'sandbox.opened',
      'sandbox.resumed',
      'sandbox.paused',
      'sandbox.resumed',
      'sandbox.resumed',
      'sandbox.stopped',
      'sandbox.opened',
    ]);
    expect(JSON.stringify(journal.rows)).not.toMatch(/pono-pass-|sk-ant-/);
  });

  it('marks a failed environment and lets the person open again', async () => {
    const bob = await person('bob');
    const run = hosts.host.run;
    hosts.host.run = async () => ({ exitCode: 1, stdout: '', stderr: 'npm error' });
    const failed = await body(send(bob.cookie, '/v1/projects/shop/sandbox/open'));
    expect(failed).toMatchObject({ state: 'failed', failure: 'environment_failed' });
    hosts.host.run = run;
    expect((await body(send(bob.cookie, '/v1/projects/shop/sandbox/open'))).state).toBe('running');
  });

  it('gives a pass once, keeps only its hash, revokes it at stop (C4)', async () => {
    const cy = await person('cy');
    await send(cy.cookie, '/v1/projects/shop/sandbox/open');
    const { pass, environment } = await issuePass(deps, cy.account, 'shop', 'claude');
    expect(pass).toMatch(/^pono-pass-[A-Za-z0-9_-]{43}$/);
    expect(environment).toEqual({ AGENT_TOKEN: pass, AGENT_URL: RELAY });
    const stored = await db.query(
      'select pass_hash, revoked_at from model_passes where account_id = $1',
      [cy.account.id],
    );
    expect(stored.rows).toEqual([{ pass_hash: passHash(pass), revoked_at: null }]);
    expect(JSON.stringify((await db.query('select * from model_passes')).rows)).not.toContain(pass);
    await send(cy.cookie, '/v1/projects/shop/sandbox/stop');
    const after = await db.query('select revoked_at from model_passes where account_id = $1', [
      cy.account.id,
    ]);
    expect(after.rows[0].revoked_at).not.toBeNull();
  });

  const call = (token: string | null, path = '/relay/model/v1/messages?beta=true') =>
    app.request(path, {
      method: 'POST',
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        'content-type': 'application/json',
        'x-model-version': '2023-06-01',
        cookie: 'pono_session=should-not-pass',
      },
      body: '{"model":"m","messages":[]}',
    });

  it('relays a valid pass with the real token, streaming the answer back (C6)', async () => {
    const dee = await person('dee');
    await connectAgent(db, vault, dee.account, 'claude', REAL);
    await send(dee.cookie, '/v1/projects/shop/sandbox/open');
    const { pass } = await issuePass(deps, dee.account, 'shop', 'claude');
    model.forwarded.length = 0;
    const res = await call(pass);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/event-stream');
    expect(await res.text()).toContain('message_stop');
    expect(model.forwarded).toHaveLength(1);
    const sent = model.forwarded[0]!;
    expect(sent.path).toBe('/v1/messages?beta=true');
    expect(sent.token).toBe(REAL);
    expect(sent.body).toBe('{"model":"m","messages":[]}');
    expect(sent.headers['x-model-version']).toBe('2023-06-01');
  });

  it('refuses without a pass, an unknown, revoked or disconnected one, and other paths (C5)', async () => {
    const eve = await person('eve');
    await connectAgent(db, vault, eve.account, 'claude', REAL);
    await send(eve.cookie, '/v1/projects/shop/sandbox/open');
    const { pass } = await issuePass(deps, eve.account, 'shop', 'claude');
    model.forwarded.length = 0;
    const refused = async (res: Response) => {
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: { code: 'agent_disconnected' } });
    };
    await refused(await call(null));
    await refused(await call(`pono-pass-${'Z'.repeat(43)}`));
    await refused(await call(REAL));
    await refused(await call(pass, '/relay/model/v1/files'));
    await refused(await call(pass, '/relay/model/api/oauth/profile'));
    await disconnectAgent(db, eve.account, 'claude');
    await refused(await call(pass));
    await connectAgent(db, vault, eve.account, 'claude', REAL);
    expect((await call(pass)).status).toBe(200);
    await send(eve.cookie, '/v1/projects/shop/sandbox/stop');
    await refused(await call(pass));
    expect(model.forwarded).toHaveLength(1);
  });

  it('keeps each account to its own sandbox and checks the session (C7)', async () => {
    const fay = await person('fay', 'other');
    expect((await send(fay.cookie, '/v1/projects/shop/sandbox/open')).status).toBe(404);
    expect(
      (await app.request('/v1/projects/shop/sandbox', { headers: { origin: PUBLIC } })).status,
    ).toBe(401);
    const foreign = await app.request('/v1/projects/other/sandbox/open', {
      method: 'POST',
      headers: {
        cookie: fay.cookie,
        origin: 'https://evil.test',
        'content-type': 'application/json',
      },
    });
    expect(foreign.status).toBe(403);
  });

  it('links a preview only when something listens (preview)', async () => {
    const gil = await person('gil');
    await send(gil.cookie, '/v1/projects/shop/sandbox/open');
    hosts.listen(false);
    const nothing = await send(gil.cookie, '/v1/projects/shop/sandbox/preview');
    expect(nothing.status).toBe(409);
    expect(await nothing.json()).toEqual({ error: { code: 'preview_unavailable' } });
    hosts.listen(true);
    const link = await body(send(gil.cookie, '/v1/projects/shop/sandbox/preview'));
    expect(link.url).toMatch(/^https:\/\/box-\d+\.preview\.test:3000\//);
  });
});
