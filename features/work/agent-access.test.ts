import { randomBytes } from 'node:crypto';
import { Hono } from 'hono';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import { connectAgent, KEYS_MIGRATIONS } from '@pono/keys';
import { METHODS_MIGRATIONS } from '@pono/methods';
import {
  createDatabase,
  createVault,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  type Database,
} from '@pono/platform';
import { PROJECTS_MIGRATIONS } from '@pono/projects';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import { agentAccess, mayWork } from './agent-access.ts';
import {
  agentLimits,
  stopSandbox,
  WORK_MIGRATIONS,
  workRoutes,
  type AgentRuntime,
  type WorkDeps,
} from './index.ts';

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const SECRET = 'credential-that-stays-in-the-sandbox';
const PASTED = `sk-ant-oat01-${'r'.repeat(48)}`;

/** An agent that can be reached both ways: through the relay, or signed in in the sandbox. */
const runtime: AgentRuntime = {
  agent: 'claude',
  packages: [],
  adapter: 'agent-acp',
  modelPaths: ['/v1/messages'],
  mode: null,
  environment: (pass, relayUrl) => ({ AGENT_TOKEN: pass, AGENT_URL: relayUrl }),
  files: () => [],
  forward: () => Promise.reject(new Error('unused')),
  readQuota: () => [],
  refusal: () => null,
  signIn: {
    program: '~/agent',
    start: ['auth', 'login'],
    status: ['auth', 'status'],
    end: ['auth', 'logout'],
    linkHosts: ['agent.test'],
    network: ['api.agent.test'],
    readStatus: (stdout) => {
      const said = JSON.parse(stdout) as { loggedIn: boolean; loginExpiresAt: string | null };
      return {
        signedIn: said.loggedIn,
        endsAt: said.loginExpiresAt ? new Date(said.loginExpiresAt) : null,
      };
    },
    readRefusal: () => null,
    readUsage: () => [],
    environment: () => ({ AGENT_QUIET: '1' }),
  },
};

describe.skipIf(!adminUrl)("the person's own sign-in in a project (063)", () => {
  let test: TestDatabase;
  let db: Database;
  let deps: WorkDeps;
  let app: Hono;
  const vault = createVault(randomBytes(32).toString('base64'));
  /** What the sandbox holds: the sign-in waiting, and the credential once made. */
  const box = { waiting: false, credential: '', ends: '2027-06-01T00:00:00.000Z' };
  const networks: string[][] = [];

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      METHODS_MIGRATIONS,
      KEYS_MIGRATIONS,
      PROJECTS_MIGRATIONS,
      WORK_MIGRATIONS,
    ]);
    deps = {
      db,
      vault,
      runtimes: [runtime],
      relayUrl: 'https://pono.test/relay/model',
      pause: async () => {},
      bridge: { connect: () => Promise.reject(new Error('unused')), health: async () => null },
      host: {
        base: { home: '/home/node', path: '/usr/bin' },
        create: async () => ({ externalId: 'box-1', status: 'running', region: 'eu' }),
        status: async () => 'running',
        wake: async () => {},
        sleep: async () => {},
        destroy: async () => {
          box.credential = '';
        },
        setNetwork: async (_id, allow) => void networks.push([...allow]),
        run: async (_id, command) => {
          const say = (stdout: string) => ({ exitCode: 0, stdout, stderr: '' });
          if (command.includes('mkfifo')) {
            box.waiting = true;
            return say('visit:\nhttps://agent.test/authorize?state=x\nPaste code >');
          }
          if (command.includes("printf '%s")) {
            if (!box.waiting) return say('no-attempt');
            box.waiting = false;
            if (command.includes('good-code#x')) box.credential = SECRET;
            return say('ended');
          }
          if (command.includes('auth logout')) {
            box.credential = '';
            return say('');
          }
          if (command.includes('auth status'))
            return say(
              JSON.stringify({
                loggedIn: Boolean(box.credential),
                email: 'ada@example.org',
                loginExpiresAt: box.credential ? box.ends : null,
              }),
            );
          return say('pono-ready');
        },
        start: async () => {},
        publishPort: async () => ({ url: 'https://x.test' }),
        previewLink: async () => ({ url: 'https://x.test', expiresAt: new Date() }),
      },
    };
    app = new Hono();
    app.route('/', workRoutes({ db, deps, publicUrl: PUBLIC }));
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });
  beforeEach(() => {
    Object.assign(box, { waiting: false, credential: '' });
    networks.length = 0;
  });

  async function person(login: string) {
    const { token, account } = await signIn(
      db,
      { provider: 'fake', subject: login, login, name: null, email: null },
      { adminLogins: [] },
    );
    await db.query("update accounts set terms_version = '2026-12-17' where id = $1", [account.id]);
    for (const slug of ['shop', 'notes'])
      await db.query(
        "insert into projects (account_id, slug, name, state) values ($1, $2, $2, 'ready')",
        [account.id, slug],
      );
    const send = async (path: string, method = 'GET', body?: unknown) => {
      const res = await app.request(`/v1/projects/shop/sandbox/agents${path}`, {
        method,
        headers: {
          cookie: `pono_session=${token}`,
          origin: PUBLIC,
          'content-type': 'application/json',
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const text = await res.text();
      return { status: res.status, text, json: text ? JSON.parse(text) : null };
    };
    return { account, send };
  }

  it('signs in, works without the relay, and keeps no credential anywhere (C1, C3, C8)', async () => {
    const ada = await person('ada');
    expect(await mayWork(deps, ada.account, 'shop', 'claude')).toBe(false);
    const started = await ada.send('/claude/sign-in', 'POST');
    expect(started.json).toEqual({ url: 'https://agent.test/authorize?state=x' });
    expect(networks.at(-1)).toEqual(['pono.test', 'registry.npmjs.org', 'api.agent.test']);
    const done = await ada.send('/claude/code', 'POST', { code: 'good-code#x' });
    expect(done.json).toMatchObject({ agent: 'claude', endsAt: box.ends });
    expect((await ada.send('')).json.agents).toMatchObject([{ agent: 'claude', endsAt: box.ends }]);

    const { environment } = await agentAccess(deps, ada.account, 'shop', 'claude', 'box-1');
    expect(environment).toEqual({ AGENT_QUIET: '1' });
    expect(await agentLimits(deps, ada.account.id)).toEqual([{ agent: 'claude', until: null }]);
    // One project's sign-in opens nothing in another.
    expect(await mayWork(deps, ada.account, 'notes', 'claude')).toBe(false);

    const kept = await db.query(
      `select (select json_agg(s) from agent_sign_ins s)::text || (select json_agg(j) from journal j)::text
         || (select json_agg(b) from sandboxes b)::text as all`,
    );
    for (const said of [kept.rows[0].all, started.text, done.text])
      for (const secret of [SECRET, 'good-code', 'ada@example.org'])
        expect(said).not.toContain(secret);
  });

  it('says why a code is refused, and starts again (C2)', async () => {
    const bob = await person('bob');
    expect((await bob.send('/claude/code', 'POST', { code: 'good-code#x' })).json).toEqual({
      error: { code: 'sign_in_expired' },
    });
    await bob.send('/claude/sign-in', 'POST');
    expect((await bob.send('/claude/code', 'POST', { code: 'wrong-code' })).json).toEqual({
      error: { code: 'sign_in_refused' },
    });
    await bob.send('/claude/sign-in', 'POST');
    expect((await bob.send('/claude/code', 'POST', { code: 'good-code#x' })).status).toBe(200);
  });

  it('a sign-in that ended stops the next work and is forgotten (C6)', async () => {
    const eve = await person('eve');
    await eve.send('/claude/sign-in', 'POST');
    await eve.send('/claude/code', 'POST', { code: 'good-code#x' });
    box.credential = '';
    await expect(agentAccess(deps, eve.account, 'shop', 'claude', 'box-1')).rejects.toMatchObject({
      code: 'agent_not_connected',
    });
    expect((await eve.send('')).json.agents).toEqual([
      { agent: 'claude', signedInAt: null, endsAt: null },
    ]);
  });

  it('signs out, and a stopped sandbox takes the sign-in along (C7)', async () => {
    const kim = await person('kim');
    const enter = async () => {
      await kim.send('/claude/sign-in', 'POST');
      await kim.send('/claude/code', 'POST', { code: 'good-code#x' });
    };
    await enter();
    expect((await kim.send('/claude', 'DELETE')).status).toBe(204);
    expect(box.credential).toBe('');
    expect(await mayWork(deps, kim.account, 'shop', 'claude')).toBe(false);
    await enter();
    await stopSandbox(deps, kim.account, 'shop');
    expect(await mayWork(deps, kim.account, 'shop', 'claude')).toBe(false);
  });

  it('a project with a pasted secret keeps the relay until its own sign-in (C9)', async () => {
    const lea = await person('lea');
    await connectAgent(db, vault, lea.account, 'claude', PASTED);
    const before = await agentAccess(deps, lea.account, 'shop', 'claude', 'box-1').catch((e) => e);
    // The pass needs an open sandbox: opened by the sign-in below; the choice of road is what counts.
    expect(before).toMatchObject({ code: 'sandbox_not_running' });
    await lea.send('/claude/sign-in', 'POST');
    const relayed = await agentAccess(deps, lea.account, 'shop', 'claude', 'box-1');
    expect(relayed.environment.AGENT_URL).toBe('https://pono.test/relay/model');
    await lea.send('/claude/code', 'POST', { code: 'good-code#x' });
    const own = await agentAccess(deps, lea.account, 'shop', 'claude', 'box-1');
    expect(own.environment).toEqual({ AGENT_QUIET: '1' });
  });
});
