import { randomBytes } from 'node:crypto';
import { Hono } from 'hono';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import { connectAgent, KEYS_MIGRATIONS } from '@pono/keys';
import { METHODS_MIGRATIONS } from '@pono/methods';
import {
  createDatabase,
  createVault,
  PLATFORM_MIGRATIONS,
  runMigrations,
  type Database,
} from '@pono/platform';
import { PROJECTS_MIGRATIONS } from '@pono/projects';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import {
  agentLimits,
  launchableAgents,
  relayRoutes,
  startWork,
  stopSandbox,
  trialLeft,
  WORK_MIGRATIONS,
  workRoutes,
  type AgentRuntime,
  type WorkDeps,
} from './index.ts';
import { closeAllowance, openAllowance } from './included.ts';
import type { BridgeEntry } from './ports.ts';
import { ableAgent, BRIDGE_VERSION } from './works.ts';

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const PASTED = `sk-ant-oat01-${'r'.repeat(48)}`;
const DOLLAR = 1_000_000;

const base = {
  packages: [],
  mode: null,
  modelPaths: [],
  environment: () => ({}),
  files: () => [],
  forward: () => Promise.reject(new Error('unused')),
  readQuota: () => [],
  refusal: () => null,
};
const own: AgentRuntime = { ...base, agent: 'claude', adapter: 'own-acp' };
const included: AgentRuntime = {
  ...base,
  agent: 'opencode',
  adapter: 'included-agent',
  adapterArgs: ['acp'],
  included: {
    network: ['models.test'],
    prepare: 'put-the-key',
    isSpent: (error) => (error as { message?: string }).message === 'budget exhausted',
    environment: () => ({ AGENT_RULES: 'ask' }),
  },
};

describe.skipIf(!adminUrl)("the included agent's trial (064)", () => {
  let test: TestDatabase;
  let db: Database;
  let deps: WorkDeps;
  const networks = new Map<string, readonly string[]>();
  const sent: { type: string; args?: string[]; env?: Record<string, string> }[] = [];
  /** The host's meters, by sandbox: what it would enforce and has counted. */
  const host = {
    month: '2026-12',
    caps: new Map<string, number>(),
    used: new Map<string, number>(),
  };
  const totals = new Map<string, number>();
  let boxes = 0;
  let ending: {
    error?: { code: number; message: string };
    spends: number;
    hang?: boolean;
    /** What a turn that hangs does when it is interrupted: ends, or stays silent. */
    cancelled?: 'ends' | 'stuck';
    words?: string[];
  };

  const spend = (id: string, micros: number) => {
    const next = Math.min(host.caps.get(id) ?? 0, (host.used.get(id) ?? 0) + micros);
    host.used.set(id, Math.max(host.used.get(id) ?? 0, next));
  };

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
    let current = '';
    deps = {
      db,
      vault: createVault(randomBytes(32).toString('base64')),
      runtimes: [own, included],
      relayUrl: 'https://pono.test/relay/model',
      pause: async () => {},
      included: {
        perPersonMicros: DOLLAR,
        meter: async (id) =>
          host.used.has(id) ? { period: host.month, consumed: host.used.get(id)! } : null,
        monthTotal: async (id, period) => totals.get(`${id}:${period}`) ?? 0,
        setCap: async (id, micros) => void host.caps.set(id, micros),
      },
      bridge: {
        health: async () => ({ seq: 0, agent: null, version: BRIDGE_VERSION }),
        connect: async ({ onEntry }) => {
          let seq = 0;
          let prompted: number | undefined;
          const out = (msg: unknown) =>
            onEntry({ seq: (seq += 1), at: Date.now(), type: 'out', msg } as BridgeEntry);
          return {
            close: () => {},
            send: (raw) => {
              const m = raw as (typeof sent)[number] & { msg?: { id?: number; method?: string } };
              sent.push(m);
              const { id, method } = m.msg ?? {};
              if (method === 'session/cancel' && ending.cancelled === 'ends') {
                ending = { spends: 0 };
                out({ id: prompted, result: { stopReason: 'cancelled' } });
              }
              if (method === 'session/prompt') prompted = id;
              if (method === 'initialize')
                out({
                  id,
                  result: {
                    protocolVersion: 1,
                    agentCapabilities: { mcpCapabilities: { http: true } },
                  },
                });
              if (method === 'session/new') out({ id, result: { sessionId: 's1' } });
              if (method === 'session/prompt') {
                spend(current, ending.spends);
                if (ending.hang) return;
                for (const sessionUpdate of ['agent_thought_chunk', 'agent_message_chunk'])
                  for (const text of ending.words ?? [])
                    out({
                      method: 'session/update',
                      params: { update: { sessionUpdate, content: { type: 'text', text } } },
                    });
                out(
                  ending.error
                    ? { id, error: ending.error }
                    : { id, result: { stopReason: 'end_turn' } },
                );
              }
            },
          };
        },
      },
      host: {
        base: { home: '/home/node', path: '/usr/bin' },
        create: async () => {
          current = `box-${(boxes += 1)}`;
          host.used.set(current, 0);
          host.caps.set(current, 0);
          return { externalId: current, status: 'running', region: 'eu' };
        },
        status: async () => 'running',
        wake: async () => {},
        sleep: async () => {},
        destroy: async (id) => void host.used.delete(id),
        setNetwork: async (id, allow) => void networks.set(id, [...allow]),
        run: async (_id, command) => ({
          exitCode: 0,
          stdout:
            command === 'put-the-key' ? 'included-ready' : 'pono-ready bridge-ready agent-ready',
          stderr: '',
        }),
        start: async () => {},
        publishPort: async () => ({ url: 'https://bridge.test' }),
        previewLink: async () => ({ url: 'https://x.test', expiresAt: new Date() }),
      },
    };
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });
  beforeEach(() => {
    host.month = '2026-12';
    sent.length = 0;
    ending = { spends: 250_000 };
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
    return { ...account, token };
  }
  const boxOf = async (accountId: string, slug: string) =>
    (
      await db.query<{ external_id: string }>(
        'select s.external_id from sandboxes s join projects p on p.id = s.project_id where p.account_id = $1 and p.slug = $2',
        [accountId, slug],
      )
    ).rows[0]!.external_id;
  const ended = (id: string) =>
    vi.waitFor(async () => {
      const work = (await db.query('select state, failure from works where id = $1', [id]))
        .rows[0]!;
      expect(['done', 'failed']).toContain(work.state);
      return work as { state: string; failure: string | null };
    });
  const build = { agent: 'opencode', prompt: 'A page of ideas' };

  it('starts with nothing connected, and closes the budget after the work (I1, I4, I5)', async () => {
    const ada = await person('inc-ada');
    expect(await launchableAgents(deps, ada.id)).toEqual(['opencode']);
    const work = await startWork(deps, ada, 'shop', build);
    expect(await ended(work.id)).toEqual({ state: 'done', failure: null });
    const box = await boxOf(ada.id, 'shop');
    expect(sent.find((m) => m.type === 'start')).toMatchObject({
      args: ['acp'],
      env: { AGENT_RULES: 'ask' },
    });
    expect(networks.get(box)).toContain('models.test');
    expect(host.caps.get(box)).toBe(0);
    expect(await trialLeft(deps, ada.id)).toBe(75);

    // The other project draws on the same trial (I4).
    const other = await startWork(deps, ada, 'notes', build);
    await ended(other.id);
    expect(await trialLeft(deps, ada.id)).toBe(50);

    const app = new Hono();
    app.route('/', workRoutes({ db, deps, publicUrl: 'https://console.test' }));
    const said = await app.request('/v1/me/included', {
      headers: { cookie: `pono_session=${ada.token}` },
    });
    expect(await said.json()).toEqual({ available: true, leftPercent: 50 });
  });

  it('stops when the trial is used up, says why, and refuses the next work (I6)', async () => {
    const bob = await person('inc-bob');
    ending = { spends: 5 * DOLLAR, error: { code: -32603, message: 'budget exhausted' } };
    const work = await startWork(deps, bob, 'shop', build);
    expect(await ended(work.id)).toEqual({ state: 'failed', failure: 'trial_spent' });
    // The host never let more than the allowance through.
    expect(host.used.get(await boxOf(bob.id, 'shop'))).toBe(DOLLAR);
    expect(await trialLeft(deps, bob.id)).toBe(0);
    expect(await launchableAgents(deps, bob.id)).toEqual([]);
    await expect(startWork(deps, bob, 'notes', build)).rejects.toMatchObject({
      code: 'trial_spent',
    });
  });

  it("writes the agent's words together, none lost, before what follows them", async () => {
    const amy = await person('inc-amy');
    ending = { spends: 0, words: ['I ', 'read ', 'the ', 'page.'] };
    const work = await startWork(deps, amy, 'shop', build);
    await ended(work.id);
    const kept = await db.query('select item from work_events where work_id = $1 order by seq', [
      work.id,
    ]);
    expect(kept.rows.map((r) => r.item)).toEqual([
      { kind: 'thought', text: 'I read the page.' },
      { kind: 'message', text: 'I read the page.' },
    ]);
    const read = await db.query('select summary from works where id = $1', [work.id]);
    expect(read.rows[0].summary).toBe('I read the page.');
  });

  it('interrupts an agent stuck on a command that never ends, and lets it finish', async () => {
    const max = await person('inc-max');
    ending = { spends: 0, hang: true, cancelled: 'ends' };
    const work = await startWork({ ...deps, silenceMs: 200 }, max, 'shop', build);
    expect(await ended(work.id)).toEqual({ state: 'done', failure: null });
    const asked = JSON.stringify(sent);
    expect(asked).toContain('session/cancel');
    expect(asked).toContain('Pono interrupted your last command');
  });

  it('ends the work of an agent that stays silent once interrupted', async () => {
    const sam = await person('inc-sam');
    ending = { spends: 0, hang: true, cancelled: 'stuck' };
    const work = await startWork({ ...deps, silenceMs: 200 }, sam, 'shop', build);
    expect(await ended(work.id)).toEqual({ state: 'failed', failure: 'agent_silent' });
    expect(host.caps.get(await boxOf(sam.id, 'shop'))).toBe(0);
  });

  it("has Pono's tools while it works, with no token at Pono, and never the relay", async () => {
    const joe = await person('inc-joe');
    ending = { spends: 0, hang: true };
    const work = await startWork(deps, joe, 'shop', build);
    const opened = () =>
      JSON.stringify(sent.find((m) => JSON.stringify(m).includes('"session/new"')) ?? '');
    await vi.waitFor(() => expect(opened()).toContain('Bearer '));
    const authorization = /Bearer [^"]+/.exec(opened())![0];
    const app = new Hono();
    app.route('/', relayRoutes({ deps }));
    const ask = async (path: string) =>
      app.request(path, {
        method: 'POST',
        headers: { authorization, 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      });
    const listed = await ask('/relay/mcp');
    expect(listed.status).toBe(200);
    expect(await listed.text()).toContain('"look"');
    expect((await ask('/relay/model/v1/messages')).status).toBe(401);
    await db.query("update works set state = 'done' where id = $1", [work.id]);
    expect((await ask('/relay/mcp')).status).toBe(401);
  });

  it('any other error of the agent stays an error', async () => {
    const eve = await person('inc-eve');
    ending = { spends: 0, error: { code: -32603, message: 'Internal error' } };
    const work = await startWork(deps, eve, 'shop', build);
    expect(await ended(work.id)).toEqual({ state: 'failed', failure: 'agent_error' });
  });

  it("never takes the place of the person's own agent (I7)", async () => {
    const kim = await person('inc-kim');
    await connectAgent(db, deps.vault, kim, 'claude', PASTED);
    expect(await launchableAgents(deps, kim.id)).toEqual(['claude', 'opencode']);
    const project = await db.query('select id from projects where account_id = $1 limit 1', [
      kim.id,
    ]);
    await db.query(
      `insert into works (project_id, account_id, agent, request, state, base_seq, last_seq, resets_at)
       values ($1, $2, 'claude', 'x', 'waiting_quota', 0, 0, now() + interval '2 hours')`,
      [project.rows[0].id, kim.id],
    );
    // At its limit, the own agent stays first and is waited for.
    expect(await launchableAgents(deps, kim.id)).toEqual(['claude', 'opencode']);
    expect(await ableAgent(deps, kim.id, 'claude')).toBe('claude');
    expect(await ableAgent(deps, kim.id, 'opencode')).toBe('opencode');
  });

  it('two sandboxes never hold the trial at once; one left open by a stop is closed', async () => {
    const lea = await person('inc-lea');
    ending = { spends: 100_000, hang: true };
    const work = await startWork(deps, lea, 'shop', build);
    const box = await boxOf(lea.id, 'shop');
    await vi.waitFor(() => expect(host.used.get(box)).toBe(100_000));
    host.used.set('box-x', 0);
    await expect(openAllowance(deps, lea.id, 'box-x')).rejects.toMatchObject({
      code: 'trial_busy',
    });
    // The server stopped in the middle: the work is over, the budget stayed open.
    await db.query("update works set state = 'interrupted' where id = $1", [work.id]);
    await openAllowance(deps, lea.id, 'box-x');
    expect(host.caps.get(box)).toBe(0);
    expect(host.caps.get('box-x')).toBe(900_000);
    await closeAllowance(deps, 'box-x');
    expect(await trialLeft(deps, lea.id)).toBe(90);
    // Stopping the sandbox loses nothing of what it spent.
    await stopSandbox(deps, lea, 'shop');
    expect(await trialLeft(deps, lea.id)).toBe(90);
  });

  it('counts across the turn of the month', async () => {
    const zoe = await person('inc-zoe');
    host.used.set('box-m', 0);
    await openAllowance(deps, zoe.id, 'box-m');
    totals.set('box-m:2026-12', 300_000);
    host.month = '2027-01';
    host.used.set('box-m', 200_000);
    await closeAllowance(deps, 'box-m');
    expect(await trialLeft(deps, zoe.id)).toBe(50);
  });

  it('without the setting, nothing is included and no address opens (I9)', async () => {
    const ian = await person('inc-ian');
    const without: WorkDeps = { ...deps };
    delete without.included;
    expect(await agentLimits(without, ian.id)).toEqual([]);
    await expect(startWork(without, ian, 'shop', build)).rejects.toMatchObject({
      code: 'agent_not_connected',
    });
  });
});
