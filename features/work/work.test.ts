import { execFile } from 'node:child_process';
import { METHODS_MIGRATIONS } from '@pono/methods';
import { IMAGES_MIGRATIONS } from '@pono/images';
import { SECRETS_MIGRATIONS, setSecret, type SecretsDeps } from '@pono/secrets';
import { PREVIEW_SH } from './previews.ts';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it, onTestFinished } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import { connectAgent, disconnectAgent, KEYS_MIGRATIONS, sealContext } from '@pono/keys';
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
  forgetProjectWork,
  issuePass,
  passHash,
  projectFiles,
  relayRoutes,
  WORK_MIGRATIONS,
  workRoutes,
  codeHostRoutes,
  forgetSessions,
  resumeWorks,
  type AgentRuntime,
  type BridgeConnector,
  type BridgeEntry,
  type HostStatus,
  type SandboxHost,
  type WorkDeps,
  startVerify,
  launchableAgents,
  specLooksClosed,
  startJudge,
  startReview,
  startStep,
} from './index.ts';
import { ableAgent, BRIDGE_VERSION } from './works.ts';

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
      if (command.includes('bridge-ready')) {
        calls.push(`bridge:${id}`);
        return { exitCode: 0, stdout: 'bridge-ready\n', stderr: '' };
      }
      if (command.includes('agent-ready'))
        return { exitCode: 0, stdout: 'agent-ready\n', stderr: '' };
      if (command.includes('npm install')) {
        calls.push(`prepare:${id}`);
        return { exitCode: 0, stdout: 'pono-ready\n', stderr: '' };
      }
      return { exitCode: 0, stdout: listening ? '200' : '000', stderr: '' };
    },
    async start(id, command, name) {
      calls.push(`start:${id}:${name}:${command.includes('BRIDGE_KEY=') ? 'key' : 'nokey'}`);
    },
    async publishPort(id, port) {
      return { url: `https://${id}-${port}.bridge.test` };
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
    connection: string;
    headers: Record<string, string>;
    body: string;
  }[] = [];
  // The next answer of the provider, when a test wants a refusal.
  let next: { status: number; headers: Record<string, string> } | null = null;
  const runtime: AgentRuntime = {
    agent: 'claude',
    packages: ['adapter@1.0.0'],
    adapter: 'agent-acp',
    modelPaths: ['/v1/messages', '/v1/messages/count_tokens'],
    mode: 'acceptEdits',
    environment: (pass, relayUrl) => ({ AGENT_TOKEN: pass, AGENT_URL: relayUrl }),
    skillsDir: '.agent/skills',
    files: () => [{ path: '.agent/settings.json', content: '{}' }],
    readQuota: (headers) =>
      headers.get('x-used')
        ? [{ window: 'five_hour', usedPercent: Number(headers.get('x-used')), resetsAt: null }]
        : [],
    refusal: (status, headers) =>
      status === 401
        ? { kind: 'token' }
        : status === 429 && headers.get('x-quota') === 'rejected'
          ? { kind: 'quota', resetsAt: new Date('2027-01-01T10:00:00Z') }
          : null,
    async forward(input) {
      forwarded.push({
        path: input.pathAndQuery,
        connection: input.connection,
        headers: Object.fromEntries(input.headers),
        body: input.body ? new TextDecoder().decode(input.body) : '',
      });
      if (next) {
        const answer = next;
        next = null;
        return new Response('{}', { status: answer.status, headers: answer.headers });
      }
      return new Response('data: {"type":"message_stop"}\n\n', {
        status: 200,
        headers: { 'content-type': 'text/event-stream', 'x-used': '12' },
      });
    },
  };
  return {
    runtime,
    forwarded,
    answerNext: (status: number, headers: Record<string, string> = {}) =>
      (next = { status, headers }),
  };
}

/** One open photo of the test library (018b). */
const photoOf = (id: string) => ({
  id,
  title: 'Bakery',
  creator: 'Ana',
  licence: 'by',
  licenceVersion: '2.0',
  licenceUrl: 'https://creativecommons.org/licenses/by/2.0/',
  pageUrl: `https://example.org/${id}`,
  width: 3000,
  height: 2000,
});

type Rpc = { id?: number; method?: string; params?: Record<string, unknown>; result?: unknown };

/**
 * A bridge in memory that plays an ACP agent: it numbers every line, keeps them for replay
 * (`since`), and on a prompt thinks, calls a tool, asks to run `git push`, then answers.
 * `hang` keeps the prompt open (for stop, quota, resume); `drop()` cuts the link.
 */
function fakeBridge() {
  const log: BridgeEntry[] = [];
  const received: { type: string; msg?: Rpc; env?: Record<string, string>; adapter?: string }[] =
    [];
  let seq = 0;
  let agent: string | null = null;
  let link: { onEntry: (e: BridgeEntry) => void; onClose: () => void } | null = null;
  let promptId: number | null = null;
  const state = {
    hang: false,
    healthy: true,
    /** How the agent ends its turn on a refused command, when it does. */
    cancelOnReject: null as 'cancelled' | 'end_turn' | null,
    mcp: false,
    version: BRIDGE_VERSION,
    silent: false,
    signedOut: false,
  };
  let prompts = 0;
  const emit = (entry: Omit<BridgeEntry, 'seq' | 'at'>) => {
    seq += 1;
    const full = { seq, at: Date.now(), ...entry } as BridgeEntry;
    log.push(full);
    link?.onEntry(full);
  };
  const out = (msg: unknown) => emit({ type: 'out', msg });
  const update = (u: Record<string, unknown>) =>
    out({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: 's1', update: u } });
  const finishPrompt = (stopReason: string) => {
    if (promptId === null) return;
    out({ jsonrpc: '2.0', id: promptId, result: { stopReason } });
    promptId = null;
  };
  function handle(m: (typeof received)[number]) {
    received.push(m);
    if (m.type === 'start') {
      agent = m.adapter ?? null;
      return emit({ type: 'started' });
    }
    if (m.type === 'stop') {
      agent = null;
      return;
    }
    if (m.type === 'note') {
      const note = m as unknown as { key: string; text: string };
      return emit({ type: 'note', key: note.key, text: note.text });
    }
    const msg = m.msg ?? {};
    emit({ type: 'in', msg });
    if (state.silent) return;
    if (msg.method === 'initialize')
      out({
        jsonrpc: '2.0',
        id: msg.id,
        result: {
          protocolVersion: 1,
          agentCapabilities: {
            mcpCapabilities: { http: state.mcp },
            promptCapabilities: { image: true },
          },
        },
      });
    else if (msg.method === 'session/new')
      out({ jsonrpc: '2.0', id: msg.id, result: { sessionId: 's1' } });
    else if (msg.method === 'session/set_mode') out({ jsonrpc: '2.0', id: msg.id, result: {} });
    else if (
      msg.method === 'session/prompt' &&
      JSON.stringify(msg.params).includes('You write the review')
    ) {
      // The review (019): it answers the review and ends.
      promptId = msg.id ?? null;
      update({
        sessionUpdate: 'agent_message_chunk',
        content: {
          type: 'text',
          text: '{"summary":"Les deux critères tiennent.","lessons":["Garder les crédits."],"planChanges":[],"next":{"title":"Contact","request":"Une page contact","criteria":["L’adresse s’affiche"],"tasks":["Écrire la page"]}}',
        },
      });
      finishPrompt('end_turn');
    } else if (
      msg.method === 'session/prompt' &&
      JSON.stringify(msg.params).includes('You are a judge')
    ) {
      // The bench's blind judge (024): it answers its scores and ends.
      promptId = msg.id ?? null;
      update({
        sessionUpdate: 'agent_message_chunk',
        content: { type: 'text', text: '{"A": {"design": 8}}' },
      });
      finishPrompt('end_turn');
    } else if (
      msg.method === 'session/prompt' &&
      JSON.stringify(msg.params).includes('You check the security')
    ) {
      // One check of a spec (050): it answers and ends, unless the test speaks for it.
      promptId = msg.id ?? null;
      if (JSON.stringify(msg.params).includes('Take your time')) return;
      update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: '[]' } });
      finishPrompt('end_turn');
    } else if (
      msg.method === 'session/prompt' &&
      JSON.stringify(msg.params).includes('You are a verifier')
    ) {
      // The separate verifier (018): it answers its verdict and ends.
      promptId = msg.id ?? null;
      update({
        sessionUpdate: 'agent_message_chunk',
        content: {
          type: 'text',
          text: '[{"criterion":1,"verdict":"pass","reason":"La galerie est là.","captures":[3,5,99]},{"criterion":2,"verdict":"fail","reason":"Pas de pied de page.","captures":[7]}]',
        },
      });
      finishPrompt('end_turn');
    } else if (msg.method === 'session/prompt' && state.signedOut) {
      // The protocol's « sign-in required ».
      promptId = msg.id ?? null;
      out({
        jsonrpc: '2.0',
        id: msg.id,
        error: { code: -32000, message: 'Authentication required' },
      });
      promptId = null;
    } else if (msg.method === 'session/prompt' && prompts > 0 && state.cancelOnReject) {
      // Told by Pono after a refusal: finishes without the command.
      promptId = msg.id ?? null;
      prompts += 1;
      update({
        sessionUpdate: 'agent_message_chunk',
        content: { type: 'text', text: 'Done without pushing.' },
      });
      finishPrompt('end_turn');
    } else if (msg.method === 'session/prompt') {
      promptId = msg.id ?? null;
      prompts += 1;
      update({
        sessionUpdate: 'agent_thought_chunk',
        content: { type: 'text', text: 'Reading the folder.' },
      });
      update({
        sessionUpdate: 'tool_call',
        toolCallId: 't1',
        title: 'Write README.md',
        status: 'completed',
      });
      out({
        jsonrpc: '2.0',
        id: 900,
        method: 'session/request_permission',
        params: {
          sessionId: 's1',
          toolCall: {
            title: 'git push origin main',
            rawInput: { command: 'git push origin main' },
          },
          options: [
            { optionId: 'yes', kind: 'allow_once' },
            { optionId: 'no', kind: 'reject_once' },
          ],
        },
      });
    } else if (msg.id === 900 && !msg.method) {
      const rejected = JSON.stringify(msg.result).includes('"no"');
      if (state.cancelOnReject && rejected) return finishPrompt(state.cancelOnReject);
      if (state.hang) return;
      update({
        sessionUpdate: 'agent_message_chunk',
        content: { type: 'text', text: 'Added README.md. ' },
      });
      update({
        sessionUpdate: 'agent_message_chunk',
        content: { type: 'text', text: 'Nothing left.' },
      });
      finishPrompt('end_turn');
    } else if (msg.method === 'session/cancel') finishPrompt('cancelled');
  }
  const bridge: BridgeConnector = {
    async connect({ since, onEntry, onClose }) {
      if (!state.healthy) throw new Error('bridge_refused');
      const me = { onEntry, onClose };
      for (const entry of log) if (entry.seq > since) onEntry(entry);
      link = me;
      return {
        send: (message) => setImmediate(() => handle(message as (typeof received)[number])),
        close: () => {
          if (link === me) link = null;
        },
      };
    },
    async health() {
      return state.healthy ? { seq, agent, version: state.version } : null;
    },
  };
  return {
    bridge,
    received,
    resetPrompts: () => (prompts = 0),
    log,
    state,
    emit,
    update,
    finishPrompt,
    /** The link drops (the bridge keeps running and numbering). */
    drop: () => {
      const gone = link;
      link = null;
      gone?.onClose();
    },
    /** The agent dies. */
    exit: () => {
      agent = null;
      emit({ type: 'exit', code: 1 });
    },
  };
}

describe.skipIf(!adminUrl)('sandbox and model relay on a real Postgres', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  let deps: WorkDeps;
  const vault = createVault(randomBytes(32).toString('base64'));
  const hosts = fakeHost();
  const model = fakeRuntime();
  const agents = fakeBridge();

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
      IMAGES_MIGRATIONS,
      SECRETS_MIGRATIONS,
    ]);
    deps = {
      db,
      vault,
      host: hosts.host,
      bridge: agents.bridge,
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
    await db.query("update accounts set terms_version = '2026-12-29' where id = $1", [account.id]);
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
      roles: { 'pono.test': 'relay', 'registry.npmjs.org': 'registry' },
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

  it('before a project is deleted: refuses while an agent works, then destroys every instance (022b: C2, C4)', async () => {
    const ada = await person('ada');
    const projectId = (
      await db.query("select id from projects where account_id = $1 and slug = 'shop'", [
        ada.account.id,
      ])
    ).rows[0].id;
    const input = { accountId: ada.account.id, projectId, repository: null };
    const work = await db.query(
      "insert into works (project_id, account_id, agent, request, state) values ($1, $2, 'claude', 'x', 'running') returning id",
      [projectId, ada.account.id],
    );
    hosts.calls.length = 0;
    await expect(forgetProjectWork(deps, input)).rejects.toMatchObject({ code: 'work_running' });
    expect(hosts.calls).toEqual([]);
    await db.query("update works set state = 'stopped' where id = $1", [work.rows[0].id]);
    await forgetProjectWork(deps, input);
    expect(hosts.calls.filter((c) => c.startsWith('destroy:')).sort()).toEqual([
      'destroy:box-1',
      'destroy:box-2',
    ]);
    await db.query('delete from works where id = $1', [work.rows[0].id]);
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
    expect(sent.connection).toBe(REAL);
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
  // ── Works (spec 007) ──────────────────────────────────────────────────────────────────────────

  const until = async (check: () => Promise<boolean>, what: string) => {
    for (let i = 0; i < 600; i += 1) {
      if (await check()) return;
      await new Promise((r) => setTimeout(r, 15));
    }
    throw new Error(`timed out waiting for ${what}`);
  };
  type WorkAnswer = {
    id: string;
    state: string;
    failure: string | null;
    stopReason: string | null;
    summary: string | null;
    resetsAt: string | null;
  };
  const launch = (cookie: string, input: unknown) =>
    app.request('/v1/projects/shop/works', {
      method: 'POST',
      headers: { cookie, origin: PUBLIC, 'content-type': 'application/json' },
      body: JSON.stringify(input),
    });
  const workState = async (cookie: string, id: string) => {
    const res = await app.request(`/v1/works/${id}`, { headers: { cookie, origin: PUBLIC } });
    return (await res.json()) as {
      work: WorkAnswer;
      items: { seq: number; item: { kind: string } & Record<string, unknown> }[];
    };
  };
  const reaches = (cookie: string, id: string, state: string) =>
    until(async () => (await workState(cookie, id)).work.state === state, state);
  async function started(login: string, hang: boolean) {
    const who = await person(login);
    await connectAgent(db, vault, who.account, 'claude', REAL);
    agents.state.hang = hang;
    const res = await launch(who.cookie, { prompt: 'Add a README', agent: 'claude' });
    expect(res.status).toBe(202);
    const work = (await res.json()) as WorkAnswer;
    await until(
      async () =>
        (await workState(who.cookie, work.id)).items.some((i) => i.item.kind === 'policy'),
      'the permission request',
    );
    return { ...who, work };
  }

  it('runs a work end to end: bridge, agent start, rule applied, summary, journal (C3, C1)', async () => {
    const ann = await person('ann');
    expect((await launch(ann.cookie, { prompt: 'Add a README', agent: 'claude' })).status).toBe(
      409,
    );
    await connectAgent(db, vault, ann.account, 'claude', REAL);
    expect((await launch(ann.cookie, { prompt: 'x', agent: 'claude' })).status).toBe(400);
    agents.state.hang = false;
    const since = agents.received.length;
    const res = await launch(ann.cookie, { prompt: 'Add a README', agent: 'claude' });
    expect(res.status).toBe(202);
    const work = (await res.json()) as WorkAnswer;
    expect(work.state).toBe('starting');
    await reaches(ann.cookie, work.id, 'done');

    const start = agents.received.slice(since).find((m) => m.type === 'start')!;
    expect(start).toMatchObject({ adapter: 'agent-acp', cwd: '/home/node/work/shop' });
    expect(Object.keys(start.env!).sort()).toEqual([
      'AGENT_TOKEN',
      'AGENT_URL',
      'HOME',
      'LANG',
      'PATH',
    ]);
    expect(start.env!.AGENT_TOKEN).toMatch(/^pono-pass-/);
    expect(JSON.stringify(start)).not.toContain(REAL);
    expect(hosts.calls.some((c) => /^start:box-\d+:pono-bridge:key$/.test(c))).toBe(true);
    const rpc = agents.received.slice(since).flatMap((m) => (m.msg ? [m.msg] : []));
    expect(rpc.find((m) => m.method === 'session/set_mode')?.params).toEqual({
      sessionId: 's1',
      modeId: 'acceptEdits',
    });
    // The rule refused `git push`: the answer picked the reject option.
    expect(rpc.filter((m) => m.id === 900)).toEqual([
      { jsonrpc: '2.0', id: 900, result: { outcome: { outcome: 'selected', optionId: 'no' } } },
    ]);

    const { work: done, items } = await workState(ann.cookie, work.id);
    expect(done).toMatchObject({
      state: 'done',
      stopReason: 'end_turn',
      summary: 'Added README.md. Nothing left.',
    });
    expect(items.map((i) => i.item.kind)).toEqual(['thought', 'tool', 'policy', 'message']);
    expect(items[2]!.item).toEqual({
      kind: 'policy',
      title: 'git push origin main',
      decision: 'refused',
      rule: 'git_push',
    });

    const stream = await app.request(`/v1/works/${work.id}/stream`, {
      headers: { cookie: ann.cookie, origin: PUBLIC },
    });
    const text = await stream.text();
    expect(text).toContain('event: item');
    expect(text).toMatch(/event: work\ndata: \{[^\n]*"state":"done"/);

    const list = await app.request('/v1/projects/shop/works', {
      headers: { cookie: ann.cookie, origin: PUBLIC },
    });
    expect(((await list.json()) as { works: WorkAnswer[] }).works.map((w) => w.id)).toEqual([
      work.id,
    ]);
    const journal = await db.query(
      "select kind from journal where account_id = $1 and kind like 'work.%' order by id",
      [ann.account.id],
    );
    expect(journal.rows.map((r) => r.kind)).toEqual(['work.started', 'work.done']);
    const kept = JSON.stringify([
      (await db.query('select * from works')).rows,
      (await db.query('select * from work_events')).rows,
      (await db.query('select * from journal')).rows,
    ]);
    expect(kept).not.toMatch(/pono-pass-|sk-ant-/);
    await expect(db.query("update work_events set item = '{}'")).rejects.toThrow(/append-only/);

    // A second work reuses the running bridge.
    const bridges = hosts.calls.filter((c) => c.startsWith('bridge:')).length;
    const again = (await (
      await launch(ann.cookie, { prompt: 'Add a licence', agent: 'claude' })
    ).json()) as WorkAnswer;
    await reaches(ann.cookie, again.id, 'done');
    expect(hosts.calls.filter((c) => c.startsWith('bridge:')).length).toBe(bridges);
  });

  it('replaces the bridge of an older version, and stops an agent that never answers (064)', async () => {
    const ona = await person('ona');
    await connectAgent(db, vault, ona.account, 'claude', REAL);
    const first = (await (
      await launch(ona.cookie, { prompt: 'One page', agent: 'claude' })
    ).json()) as WorkAnswer;
    await reaches(ona.cookie, first.id, 'done');
    const starts = () => hosts.calls.filter((c) => c.includes('pono-bridge')).length;
    const before = starts();
    // The sandbox outlived an update of Pono: its bridge says another version until it is replaced.
    agents.state.version = 'older';
    agents.state.silent = true;
    const start = hosts.host.start;
    hosts.host.start = async (...args) => {
      agents.state.version = BRIDGE_VERSION;
      return start(...args);
    };
    try {
      const res = await launch(ona.cookie, { prompt: 'Two pages', agent: 'claude' });
      expect(res.status).toBe(202);
      expect(starts()).toBe(before + 1);
      const second = (await res.json()) as WorkAnswer;
      const stopped = await send(ona.cookie, `/v1/works/${second.id}/cancel`);
      expect(stopped.status).toBe(200);
      await reaches(ona.cookie, second.id, 'stopped');
    } finally {
      hosts.host.start = start;
      agents.state.silent = false;
      agents.state.version = BRIDGE_VERSION;
    }
  });

  it('ignores replayed lines and never answers a request twice; one live work per project (C2)', async () => {
    const ben = await started('ben', true);
    expect((await launch(ben.cookie, { prompt: 'Another one', agent: 'claude' })).status).toBe(409);
    const before = (await workState(ben.cookie, ben.work.id)).items.length;
    const answers = () => agents.received.filter((m) => m.msg?.id === 900 && !m.msg.method).length;
    const answered = answers();
    // The same permission request comes again (a replay of the agent), and old lines are re-sent.
    agents.emit({
      type: 'out',
      msg: {
        jsonrpc: '2.0',
        id: 900,
        method: 'session/request_permission',
        params: {
          toolCall: { title: 'git push' },
          options: [{ optionId: 'no', kind: 'reject_once' }],
        },
      },
    });
    agents.drop(); // the link comes back with ?since and replays nothing already seen
    await new Promise((r) => setTimeout(r, 150));
    expect(answers()).toBe(answered);
    const items = (await workState(ben.cookie, ben.work.id)).items;
    expect(items.filter((i) => i.item.kind === 'policy')).toHaveLength(1);
    expect(items.length).toBe(before);
    // Stop: the agent is cancelled and the work ends « stopped ».
    const cancel = await app.request(`/v1/works/${ben.work.id}/cancel`, {
      method: 'POST',
      headers: { cookie: ben.cookie, origin: PUBLIC, 'content-type': 'application/json' },
    });
    expect(cancel.status).toBe(200);
    await reaches(ben.cookie, ben.work.id, 'stopped');
  });

  // Codex cancels its turn; OpenCode says that it is done, with nothing finished (076).
  it.each([
    ['cancelled', 'lou'],
    ['end_turn', 'mia'],
  ] as const)(
    'goes on when an agent ends its turn on a refused command (%s, C9)',
    async (how, who) => {
      agents.state.cancelOnReject = how;
      agents.resetPrompts();
      const lou = await started(who, false);
      await reaches(lou.cookie, lou.work.id, 'done');
      const { work, items } = await workState(lou.cookie, lou.work.id);
      expect(work.summary).toBe('Done without pushing.');
      const told = agents.received.filter((m) => m.msg?.method === 'session/prompt').at(-1)!;
      expect(JSON.stringify(told.msg!.params)).toContain(
        "Pono's rule refused this command (git_push): git push origin main",
      );
      expect(items.filter((i) => i.item.kind === 'policy')).toHaveLength(1);
      agents.state.cancelOnReject = null;
    },
  );

  it('resumes after Pono restarts, and says why a work was cut (C4)', async () => {
    // Pono restarts while the agent finishes: reattached from the last kept line.
    const cat = await started('cat', true);
    forgetSessions();
    agents.update({
      sessionUpdate: 'agent_message_chunk',
      content: { type: 'text', text: 'Finished while you were away.' },
    });
    agents.finishPrompt('end_turn');
    expect(await resumeWorks(deps)).toEqual({ reattached: 1, interrupted: 0 });
    await reaches(cat.cookie, cat.work.id, 'done');
    const resumed = await workState(cat.cookie, cat.work.id);
    expect(resumed.work.summary).toBe('Finished while you were away.');
    const seqs = resumed.items.map((i) => i.seq);
    expect(new Set(seqs).size).toBe(seqs.length);

    // Pono restarts and the agent is gone.
    const dan = await started('dan', true);
    forgetSessions();
    agents.exit();
    expect(await resumeWorks(deps)).toEqual({ reattached: 0, interrupted: 1 });
    expect((await workState(dan.cookie, dan.work.id)).work).toMatchObject({
      state: 'interrupted',
      failure: 'agent_lost',
    });

    // The agent dies during the work.
    const eli = await started('eli', true);
    agents.exit();
    await reaches(eli.cookie, eli.work.id, 'interrupted');
    expect((await workState(eli.cookie, eli.work.id)).work.failure).toBe('agent_exited');

    // The sandbox stops answering: six tries, then interrupted.
    const flo = await started('flo', true);
    agents.state.healthy = false;
    agents.drop();
    await reaches(flo.cookie, flo.work.id, 'interrupted');
    expect((await workState(flo.cookie, flo.work.id)).work.failure).toBe('sandbox_unreachable');
    agents.state.healthy = true;

    // The sandbox is stopped by the person: the live work ends.
    const gus = await started('gus', true);
    await send(gus.cookie, '/v1/projects/shop/sandbox/stop');
    await reaches(gus.cookie, gus.work.id, 'interrupted');
    expect((await workState(gus.cookie, gus.work.id)).work.failure).toBe('sandbox_stopped');
  }, 30_000);

  it('keeps the quota seen, waits for its reset, and fails on a refused connection (C5)', async () => {
    const hal = await started('hal', true);
    const pass = [...agents.received].reverse().find((m) => m.type === 'start')!.env!.AGENT_TOKEN!;
    expect((await call(pass)).status).toBe(200);
    await until(
      async () =>
        (await db.query('select 1 from agent_quotas where account_id = $1', [hal.account.id]))
          .rowCount === 1,
      'quota',
    );
    const quota = await db.query(
      'select quota_window, used_percent from agent_quotas where account_id = $1',
      [hal.account.id],
    );
    expect(quota.rows.map((r) => [r.quota_window, Number(r.used_percent)])).toEqual([
      ['five_hour', 12],
    ]);
    model.answerNext(429, { 'x-quota': 'rejected' });
    expect((await call(pass)).status).toBe(429);
    await reaches(hal.cookie, hal.work.id, 'waiting_quota');
    expect((await workState(hal.cookie, hal.work.id)).work.resetsAt).toBe(
      '2027-01-01T10:00:00.000Z',
    );
    // A spec without a named agent goes to one that can work now (024e, C5): the agent waiting
    // for its limit comes last; it stays launchable when named.
    const both = await db.query<{ agent: string }>(
      'select agent from agent_connections where account_id = $1',
      [hal.account.id],
    );
    const waiting = both.rows[0]!.agent as 'claude' | 'codex';
    const other: 'claude' | 'codex' = waiting === 'claude' ? 'codex' : 'claude';
    await db.query(
      "insert into agent_connections (account_id, agent, sealed) values ($1, $2, 'sealed')",
      [hal.account.id, other],
    );
    const runtimes = [model.runtime, { ...model.runtime, agent: other }];
    expect(await launchableAgents({ db: deps.db, runtimes }, hal.account.id)).toEqual([
      other,
      waiting,
    ]);
    // The verifier and the review use the free one too (037); alone, the limited one is kept.
    const able = (agent: 'claude' | 'codex', list = runtimes) =>
      ableAgent({ db: deps.db, runtimes: list }, hal.account.id, agent);
    expect(await able(waiting)).toBe(other);
    expect(await able(other)).toBe(other);
    expect(await able(waiting, [model.runtime])).toBe(waiting);
    // An agent no longer linked gives way to one that is (025).
    expect(await able(waiting, [{ ...model.runtime, agent: other }])).toBe(other);
    // One that ended, linked before its date was kept, is never tried first (076).
    const ended = JSON.stringify({
      tokens: {
        refresh_token: 'r',
        access_token: `h.${Buffer.from(JSON.stringify({ exp: 1_700_000_000 })).toString('base64url')}.s`,
      },
    });
    const gil = await person('uma');
    await connectAgent(db, vault, gil.account, 'claude', REAL);
    await db.query(
      "insert into agent_connections (account_id, agent, sealed) values ($1, 'codex', $2)",
      [gil.account.id, vault.seal(ended, sealContext(gil.account.id, 'codex'))],
    );
    expect(await ableAgent({ db: deps.db, vault, runtimes }, gil.account.id, 'codex')).toBe(
      'claude',
    );
    await db.query('delete from agent_connections where account_id = $1 and agent = $2', [
      hal.account.id,
      other,
    ]);

    const ida = await started('ida', true);
    const second = [...agents.received].reverse().find((m) => m.type === 'start')!.env!
      .AGENT_TOKEN!;
    model.answerNext(401);
    expect((await call(second)).status).toBe(401);
    await reaches(ida.cookie, ida.work.id, 'failed');
    expect((await workState(ida.cookie, ida.work.id)).work.failure).toBe('agent_token_rejected');
  });

  it('says that the sign-in is refused when the agent itself says it (076)', async () => {
    const who = await person('ines');
    await connectAgent(db, vault, who.account, 'claude', REAL);
    agents.state.signedOut = true;
    try {
      const res = await launch(who.cookie, { prompt: 'Add a README', agent: 'claude' });
      expect(res.status).toBe(202);
      const work = (await res.json()) as WorkAnswer;
      await reaches(who.cookie, work.id, 'failed');
      expect((await workState(who.cookie, work.id)).work.failure).toBe('agent_token_rejected');
    } finally {
      agents.state.signedOut = false;
    }
  });

  it('keeps each account to its own works (C6)', async () => {
    const jo = await started('jo', false);
    await reaches(jo.cookie, jo.work.id, 'done');
    const kim = await person('kim', 'other');
    for (const path of [
      `/v1/works/${jo.work.id}`,
      `/v1/works/${jo.work.id}/stream`,
      '/v1/works/not-an-id',
    ]) {
      expect(
        (await app.request(path, { headers: { cookie: kim.cookie, origin: PUBLIC } })).status,
      ).toBe(404);
    }
    const cancel = await app.request(`/v1/works/${jo.work.id}/cancel`, {
      method: 'POST',
      headers: { cookie: kim.cookie, origin: PUBLIC, 'content-type': 'application/json' },
    });
    expect(cancel.status).toBe(404);
    expect(
      (await app.request(`/v1/works/${jo.work.id}`, { headers: { origin: PUBLIC } })).status,
    ).toBe(401);
    const foreign = await app.request('/v1/projects/shop/works', {
      method: 'POST',
      headers: {
        cookie: jo.cookie,
        origin: 'https://evil.test',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ prompt: 'Add a README', agent: 'claude' }),
    });
    expect(foreign.status).toBe(403);
  });
  // ── Code and database per branch (spec 008) ──────────────────────────────────────────────────

  describe('code, push and database per branch', () => {
    const git = {
      remote: '',
      home: '',
      prs: [] as { head: string; base: string; title: string; body: string }[],
      /** The title asked for at each delivery. */
      titles: [] as string[],
      revoked: 0,
    };
    const dbs = { created: [] as string[], removed: [] as string[] };
    const sh = (cmd: string) =>
      new Promise<{ exitCode: number; stdout: string; stderr: string }>((resolve) => {
        // The command goes on stdin: a long upload piece passes the command-line limit of Windows.
        const child = execFile(
          'bash',
          ['-s'],
          { env: { ...process.env, HOME: git.home }, maxBuffer: 64 * 1024 * 1024 },
          (error, stdout, stderr) =>
            resolve({ exitCode: error ? 1 : 0, stdout: String(stdout), stderr: String(stderr) }),
        );
        child.stdin!.end(cmd);
      });
    const hookApp = new Hono();
    const previews: string[] = [];
    const inBox = (cmd: string) => sh(`cd "${git.home}/work/shop" && ${cmd}`);

    let root = '';
    // A file still held by git must not fail the tests: what is left is only temporary.
    afterAll(() =>
      rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined),
    );
    beforeAll(async () => {
      root = (await mkdtemp(join(tmpdir(), 'pono-008-'))).replace(/\\/g, '/');
      git.remote = `${root}/remote.git`;
      git.home = `${root}/home`;
      await sh(
        `mkdir -p "${git.home}/pono" && git init -q --bare "${git.remote}" && git init -q "${root}/seed" && cd "${root}/seed" && git config user.name t && git config user.email t@t && echo hi > README.md && git add . && git commit -qm first && git branch -M main && git push -q "${git.remote}" main && git push -q "${git.remote}" main:staging`,
      );
      // The sandbox is a real folder: git runs there; the bridge and agent steps stay canned. Its
      // output is cut at 512 KiB, as the real host does.
      const run = hosts.host.run;
      Object.assign(hosts.host, { base: { home: git.home, path: '/usr/bin' } });
      hosts.host.run = async (id, command, timeout) =>
        /bridge-ready|agent-ready|npm install|curl -s/.test(command)
          ? run(id, command, timeout)
          : /preview-ready/.test(command)
            ? (previews.push(command), { exitCode: 0, stdout: 'preview-ready\n', stderr: '' })
            : sh(command).then((r) => ({ ...r, stdout: r.stdout.slice(0, 524_288) }));
      deps.changes = {
        mirrorsDir: join(root, 'mirrors'),
        code: {
          repositoryToken: async () => ({ token: 'one-hour', expiresAt: new Date() }),
          revoke: async () => void (git.revoked += 1),
          gitUrl: () => git.remote,
          gitAuthHeader: () => 'X-Test: 1',
          pullRequest: async (_t, _f, input) => {
            git.titles.push(input.title);
            const known = git.prs.findIndex((p) => p.head === input.head);
            if (known < 0) git.prs.push(input);
            return {
              number: known < 0 ? git.prs.length : known + 1,
              url: `https://code.test/pr/${known < 0 ? git.prs.length : known + 1}`,
              created: known < 0,
            };
          },
          verifyWebhook: (_body, headers) => headers.get('x-signature') === 'good',
          merge: async () => ({ merged: true as const }),
          checks: async () => ({ state: 'none' as const, url: null }),
          files: async () => ({ files: [], more: false }),
          closedPullRequest: (body) => {
            const event = JSON.parse(body) as { action?: string; repo?: string; branch?: string };
            return event.action === 'closed' && event.repo && event.branch
              ? { fullName: event.repo, branch: event.branch, merged: false }
              : null;
          },
          failedChecks: (body) => {
            const event = JSON.parse(body) as { action?: string; repo?: string; branch?: string };
            return event.action === 'red' && event.repo && event.branch
              ? { fullName: event.repo, branch: event.branch, prNumber: 1 }
              : null;
          },
        },
        databases: {
          agentHint: 'Use the WebSocket driver.',
          create: async (_db, name) => {
            dbs.created.push(name);
            const n = dbs.created.length;
            return {
              id: `br-${n}`,
              host: `ep-${n}.db.test`,
              connectionUri: `postgres://app:pw${n}-secretvalue@ep-${n}.db.test/app`,
            };
          },
          remove: async (_db, id) => void dbs.removed.push(id),
        },
      };
      hookApp.route('/', codeHostRoutes({ deps }));
    });

    async function project(login: string) {
      const who = await person(login);
      await connectAgent(db, vault, who.account, 'claude', REAL);
      const p = await db.query('select id from projects where account_id = $1', [who.account.id]);
      await db.query(
        `insert into project_resources (project_id, account_id, step, external_id) values ($1, $2, 'repository', $3), ($1, $2, 'database_staging', 'db-1')`,
        [p.rows[0].id, who.account.id, `me/${login}-shop`],
      );
      return { ...who, projectId: p.rows[0].id as string };
    }
    /** The agent works on after the refused push, as a real one says it (076). */
    const goesOn = () =>
      agents.update({
        sessionUpdate: 'tool_call',
        toolCallId: 't2',
        title: 'Check the work',
        status: 'pending',
      });
    const lastStart = () => [...agents.received].reverse().find((m) => m.type === 'start')!;
    /** The start reaches the agent a moment after the launch answers. */
    const startAfter = async (before: number) => {
      await until(async () => starts() > before, 'the start');
      return lastStart();
    };
    const starts = () => agents.received.filter((m) => m.type === 'start').length;
    const finishWith = async (who: { cookie: string }, id: string, cmd: string) => {
      await until(
        async () => (await workState(who.cookie, id)).items.some((i) => i.item.kind === 'policy'),
        'agent',
      );
      if (cmd) await inBox(cmd);
      goesOn();
      agents.finishPrompt('end_turn');
      await until(async () => (await workState(who.cookie, id)).work.state === 'done', 'done');
      return (await workState(who.cookie, id)).work as WorkAnswer & {
        branch: string;
        delivery: Record<string, unknown>;
      };
    };
    const send2 = (cookie: string, path: string, body: unknown) =>
      app.request(path, {
        method: 'POST',
        headers: { cookie, origin: PUBLIC, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });

    it('works on a branch of the real code, pushes checked commits and opens the PR; continue keeps it (C5, C6)', async () => {
      agents.state.hang = true;
      const max = await project('max');
      const before = starts();
      const res = await launch(max.cookie, { prompt: 'Add a contact page', agent: 'claude' });
      expect(res.status).toBe(202);
      const first = (await res.json()) as WorkAnswer & { branch: string };
      expect(first.branch).toBe('001-add-contact-page');
      expect((await inBox('git branch --show-current')).stdout.trim()).toBe('001-add-contact-page');
      const start = await startAfter(before);
      expect(start.env!.DATABASE_URL).toBe('postgres://app:pw1-secretvalue@ep-1.db.test/app');
      expect(
        (await db.query('select network from sandboxes where project_id = $1', [max.projectId]))
          .rows[0].network,
      ).toContain('ep-1.db.test');
      // The prompt reaches the agent a moment after the launch answers: wait for this work's one.
      const prompted = () =>
        agents.received.filter(
          (m) =>
            m.msg?.method === 'session/prompt' &&
            JSON.stringify(m.msg.params).includes('001-add-contact-page'),
        );
      await until(async () => prompted().length > 0, 'the prompt');
      const told = prompted().at(-1)!;
      expect(JSON.stringify(told.msg!.params)).toContain('001-add-contact-page');
      expect(JSON.stringify(told.msg!.params)).toContain('Use the WebSocket driver.');

      const done = await finishWith(
        max,
        first.id,
        // A photo of 1.2 MB: the bundle comes back in pieces under the host's output limit (018b).
        // The criteria the agent wrote come back with the delivery (062: C2).
        `echo contact > contact.html && head -c 1200000 /dev/urandom > photo.jpg && mkdir -p specs/001-add-contact-page && printf '# Spec\\n\\n## Criteria\\n- The page shows\\n- It sends\\n' > specs/001-add-contact-page/spec.md && git add . && git commit -qm contact`,
      );
      expect(done.delivery).toMatchObject({
        state: 'pushed',
        prNumber: 1,
        prUrl: 'https://code.test/pr/1',
        commits: 1,
        criteria: ['The page shows', 'It sends'],
      });
      expect(
        (await sh(`git -C "${git.remote}" rev-parse 001-add-contact-page`)).stdout.trim(),
      ).toBe((done.delivery as { sha: string }).sha);
      expect(git.prs[0]).toMatchObject({
        head: '001-add-contact-page',
        base: 'staging',
        title: 'Add a contact page',
      });
      expect(git.revoked).toBeGreaterThanOrEqual(2);

      // Continue: same branch, same database, same PR.
      const again = await send2(max.cookie, `/v1/works/${first.id}/continue`, {
        prompt: 'Fix the contact title',
      });
      expect(again.status).toBe(202);
      const second = (await again.json()) as WorkAnswer & { branch: string };
      expect(second.branch).toBe('001-add-contact-page');
      expect(dbs.created).toEqual(['001-add-contact-page']);
      const next = await finishWith(
        max,
        second.id,
        'echo title >> contact.html && git commit -qam title',
      );
      expect(next.delivery).toMatchObject({ state: 'pushed', prNumber: 1, commits: 1 });
      expect(git.prs).toHaveLength(1);
      expect(git.titles.at(-1)).toBe('Add a contact page');

      // Nothing new: nothing pushed.
      const idle = (await (
        await send2(max.cookie, `/v1/works/${second.id}/continue`, { prompt: 'Only look around' })
      ).json()) as WorkAnswer;
      expect((await finishWith(max, idle.id, '')).delivery).toEqual({ state: 'nothing' });
    }, 60_000);

    it('refuses CI files and secrets, keeps the reasons, pushes nothing (C5, C2)', async () => {
      const ned = await project('ned');
      const work = (await (
        await launch(ned.cookie, { prompt: 'Change the pipeline', agent: 'claude' })
      ).json()) as WorkAnswer & { branch: string };
      const before = (
        await sh(`git -C "${git.remote}" rev-parse --verify -q ${work.branch} || echo none`)
      ).stdout.trim();
      const done = await finishWith(
        ned,
        work.id,
        `mkdir -p .gitea/workflows && echo x > .gitea/workflows/ci.yml && echo "password=pw2-secretvalue" > cfg.txt && git add . && git commit -qm bad`,
      );
      expect(done.delivery).toEqual({
        state: 'refused',
        refusals: [
          { rule: 'ci', path: '.gitea/workflows/ci.yml' },
          { rule: 'secret', path: 'cfg.txt', kind: 'known_secret' },
        ],
      });
      expect(
        (
          await sh(`git -C "${git.remote}" rev-parse --verify -q ${work.branch} || echo none`)
        ).stdout.trim(),
      ).toBe(before);
      const kept = JSON.stringify([
        (await db.query('select * from works')).rows,
        (await db.query('select * from journal')).rows,
        (await db.query('select * from branch_databases')).rows,
      ]);
      expect(kept).not.toMatch(/pw\d-secretvalue|one-hour/);
    }, 60_000);

    it('reads the plan files on staging and says in the PR whether the plan reads (014: C5, C9)', async () => {
      const liv = await project('liv');
      const clone = (await mkdtemp(join(tmpdir(), 'pono-014-'))).replace(/\\/g, '/');
      onTestFinished(() => rm(clone, { recursive: true, force: true, maxRetries: 5 }));
      await sh(
        `git clone -q -b staging "${git.remote}" "${clone}/c" && cd "${clone}/c" && git config user.name t && git config user.email t@t && printf '# Brief\\n' > brief.md && printf '# Decisions\\n\\n## D-001 — First\\n' > DECISIONS.md && git add . && git commit -qm files && git push -q origin staging`,
      );
      const files = await projectFiles(deps, liv.projectId);
      expect(files).toMatchObject({ ref: 'staging', decisions: ['D-001 — First'], plan: null });
      expect(files!.texts.brief).toBe('# Brief\n');
      expect(files!.texts.learnings).toBeNull();

      const work = (await (
        await launch(liv.cookie, { prompt: 'Plan the next phase', agent: 'claude' })
      ).json()) as WorkAnswer & { branch: string };
      const done = await finishWith(
        liv,
        work.id,
        `mkdir -p .pono && printf 'version: 1\\nproject: shop\\nphases:\\n  - id: p1\\n' > .pono/plan.yaml && printf 'version: 1\\nid: mine\\n' > .pono/method.yaml && git add . && git commit -qm plan`,
      );
      // A broken plan never blocks: the PR goes, with what to fix.
      expect(done.delivery).toMatchObject({ state: 'pushed' });
      const pr = git.prs.find((p) => p.head === work.branch)!;
      expect(pr.body).toContain('- .pono/plan.yaml: 1 problem(s) to fix');
      expect(pr.body).toContain('phase 1, field title');
      expect(pr.body).toContain('- .pono/method.yaml: 1 problem(s) to fix');
      expect(pr.body).toContain('field label');
    }, 60_000);

    it('shows each commit and shared step with a capture, never holding the agent (010: C3, C4, C5, C7)', async () => {
      const shots: string[] = [];
      let missed = false;
      deps.retakeMs = 1;
      deps.camera = {
        capture: async (url, options) => {
          await new Promise((resolve) => setTimeout(resolve, 300));
          // The first one does not come, as right after a commit: Pono asks once more (076).
          if (!missed) return ((missed = true), null);
          shots.push(options?.width ? `${url} @${options.width}` : url);
          return { bytes: Buffer.from('jpeg-bytes'), mime: 'image/jpeg' };
        },
      };
      hosts.listen(true);
      agents.state.mcp = true;
      // Images (018b): a codec that keeps the bytes, a library with one open photo.
      deps.images = {
        db,
        codec: {
          reduce: async (bytes, { mime }) => ({ bytes, mime, width: 1600, height: 900 }),
        },
        library: {
          search: async () => [photoOf('lib-1')],
          fetch: async (id) => ({ image: photoOf(id), bytes: Buffer.from(`photo ${id}`) }),
        },
        generator: { model: 'Test model', generate: async () => Buffer.from('generated') },
      };
      const pia = await project('pia');
      const work = (await (
        await launch(pia.cookie, { prompt: 'Add a gallery page', agent: 'claude' })
      ).json()) as WorkAnswer;
      await until(
        async () =>
          (await workState(pia.cookie, work.id)).items.some((i) => i.item.kind === 'policy'),
        'agent',
      );
      // The agent got Pono's tool, with its pass in a header, and was told to use it.
      const created = agents.received.filter((m) => m.msg?.method === 'session/new').at(-1)!;
      const servers = (
        created.msg!.params as { mcpServers: { url: string; headers: { value: string }[] }[] }
      ).mcpServers;
      expect(servers[0]!.url).toBe('https://pono.test/relay/mcp');
      const pass = lastStart().env!.AGENT_TOKEN!;
      expect(servers[0]!.headers[0]!.value).toBe(`Bearer ${pass}`);
      expect(
        JSON.stringify(agents.received.filter((m) => m.msg?.method === 'session/prompt').at(-1)),
      ).toContain('share_progress');

      // A commit: the step is kept at once; the capture follows without holding the feed.
      await inBox('echo g > gallery.html && git add . && git commit -qm "Add the gallery page"');
      const sha = (await inBox('git rev-parse HEAD')).stdout.trim();
      const t0 = Date.now();
      agents.emit({ type: 'commit', sha, text: 'Add the gallery page' });
      await until(
        async () =>
          (await workState(pia.cookie, work.id)).items.some((i) => i.item.kind === 'step'),
        'step',
      );
      expect(Date.now() - t0).toBeLessThan(300);
      await until(
        async () =>
          (
            (await (
              await app.request(`/v1/works/${work.id}`, {
                headers: { cookie: pia.cookie, origin: PUBLIC },
              })
            ).json()) as { captures: string[] }
          ).captures.includes(sha),
        'capture',
      );
      // The preview scripts were written before the preview started.
      expect(previews.some((c) => c.includes('preview.sh') && c.includes('static.cjs'))).toBe(true);
      expect(shots[0]).toMatch(/^https:\/\/box-\d+\.preview\.test:3000\//);

      // share_progress through Pono's MCP server: refused without a valid pass, then shown.
      const mcp = (auth: string | null, body: unknown) =>
        app.request('/relay/mcp', {
          method: 'POST',
          headers: { 'content-type': 'application/json', ...(auth ? { authorization: auth } : {}) },
          body: JSON.stringify(body),
        });
      expect((await mcp(null, { jsonrpc: '2.0', id: 1, method: 'tools/list' })).status).toBe(401);
      expect(
        (
          await mcp(`Bearer pono-pass-${'Z'.repeat(43)}`, {
            jsonrpc: '2.0',
            id: 1,
            method: 'tools/list',
          })
        ).status,
      ).toBe(401);
      const tools = (await (
        await mcp(`Bearer ${pass}`, { jsonrpc: '2.0', id: 1, method: 'tools/list' })
      ).json()) as { result: { tools: { name: string }[] } };
      expect(tools.result.tools.map((x) => x.name)).toEqual([
        'share_progress',
        'look',
        'find_images',
        'place_image',
        'generate_image',
      ]);
      // The design skills are in the sandbox, readable by path and natively, and the agent is
      // told to follow them; it is told about look too (018: C3, C4).
      const written = ((lastStart() as { files?: { path: string }[] }).files ?? []).map(
        (f: { path: string }) => f.path,
      );
      expect(written).toContain('.pono/skills/impeccable/SKILL.md');
      expect(written).toContain('.agent/skills/impeccable/SKILL.md');
      const told = JSON.stringify(
        agents.received.filter((m) => m.msg?.method === 'session/prompt').at(-1),
      );
      expect(told).toContain('.pono/skills/impeccable/SKILL.md');
      expect(told).toContain('look tool');
      // The ready features are there too, and the agent is told how to use them (023: C4).
      expect(written).toContain('.pono/features/contact/files/src/routes/contact.tsx');
      expect(told).toContain('Ready features, tested by Pono');
      expect(told).toContain('.pono/features/<id>/');
      const looked = (await (
        await mcp(`Bearer ${pass}`, {
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/call',
          params: { name: 'look', arguments: { path: '/gallery.html', device: 'phone' } },
        })
      ).json()) as { result: { content: { type: string; text?: string; data?: string }[] } };
      expect(looked.result.content[0]!.text).toMatch(/^\/gallery\.html on a phone \(390 px\)/);
      expect(looked.result.content[1]).toMatchObject({ type: 'image', mimeType: 'image/jpeg' });
      // The signed query of the preview link is kept; only the path changes.
      expect(shots).toContain(
        'https://box-23.preview.test:3000/gallery.html?sig=x @390'.replace(
          /box-\d+/,
          shots[0]!.match(/box-\d+/)![0],
        ),
      );
      const outside = (await (
        await mcp(`Bearer ${pass}`, {
          jsonrpc: '2.0',
          id: 4,
          method: 'tools/call',
          params: { name: 'look', arguments: { path: 'https://evil.test/' } },
        })
      ).json()) as { result: { content: { type: string; text?: string }[] } };
      expect(outside.result.content).toHaveLength(1);
      expect(outside.result.content[0]!.text).toMatch(/is not a path of the application/);
      // Images (018b: C4, C5, C6, C7): told to the agent, found with previews, written in the
      // work's folder with their credits; a path outside the repository is refused.
      expect(told).toContain('Never draw a photograph in SVG or CSS');
      const call = async (name: string, args: Record<string, unknown>) =>
        (
          (await (
            await mcp(`Bearer ${pass}`, {
              jsonrpc: '2.0',
              id: 9,
              method: 'tools/call',
              params: { name, arguments: args },
            })
          ).json()) as { result: { content: { type: string; text?: string }[] } }
        ).result.content;
      const found = await call('find_images', { source: 'library', query: 'bakery' });
      expect(found[0]!.text).toContain('id library:lib-1: « Bakery » by Ana');
      expect(found[1]).toMatchObject({ type: 'image', mimeType: 'image/jpeg' });
      const placed = await call('place_image', { id: 'library:lib-1', path: 'public/hero.jpg' });
      expect(placed[0]!.text).toMatch(
        /^Written at public\/hero\.jpg .*Commit both\. Its licence asks for a visible credit/,
      );
      expect((await inBox('cat public/hero.jpg')).stdout).toBe('photo lib-1');
      const made = await call('generate_image', {
        prompt: 'A bakery counter in morning light',
        path: 'public/counter.webp',
      });
      expect(made[0]!.text).toMatch(/^Written at public\/counter\.webp/);
      expect((await inBox('cat public/counter.webp')).stdout).toBe('generated');
      expect((await inBox('cat CREDITS.md')).stdout).toBe(
        '# Credits\n\nImages of the site and where they come from.\n\n' +
          '- `public/hero.jpg`: « Bakery » by Ana, [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). Source: https://example.org/lib-1\n' +
          '- `public/counter.webp`: generated image (Test model).\n',
      );
      expect(
        (await call('place_image', { id: 'library:lib-1', path: '../x.jpg' }))[0]!.text,
      ).toMatch(/^Give a path inside the repository/);
      const uses = await db.query<{ source: string; path: string }>(
        'select source, path from image_uses order by created_at',
      );
      expect(uses.rows).toEqual([
        { source: 'library', path: 'public/hero.jpg' },
        { source: 'generate', path: 'public/counter.webp' },
      ]);
      await inBox('git checkout -q -- . 2>/dev/null; rm -rf public CREDITS.md');
      delete deps.images;
      const said = (await (
        await mcp(`Bearer ${pass}`, {
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/call',
          params: {
            name: 'share_progress',
            arguments: { message: 'La galerie montre six images.' },
          },
        })
      ).json()) as { result: { content: { text: string }[] } };
      expect(said.result.content[0]!.text).toMatch(/Shown to the person/);
      await until(
        async () =>
          (await workState(pia.cookie, work.id)).items.some(
            (i) => i.item.kind === 'step' && i.item.source === 'agent',
          ),
        'agent step',
      );
      const step = (await workState(pia.cookie, work.id)).items.find(
        (i) => i.item.kind === 'step' && i.item.source === 'agent',
      )!.item as unknown as { key: string; text: string };
      expect(step.text).toBe('La galerie montre six images.');
      await until(
        async () =>
          (
            (await (
              await app.request(`/v1/works/${work.id}`, {
                headers: { cookie: pia.cookie, origin: PUBLIC },
              })
            ).json()) as { captures: string[] }
          ).captures.includes(step.key),
        'agent capture',
      );

      // The capture: the account's own only (C7).
      const own = await app.request(`/v1/works/${work.id}/captures/${sha}`, {
        headers: { cookie: pia.cookie, origin: PUBLIC },
      });
      expect(own.status).toBe(200);
      expect(own.headers.get('content-type')).toBe('image/jpeg');
      const ray = await person('ray', 'other');
      expect(
        (
          await app.request(`/v1/works/${work.id}/captures/${sha}`, {
            headers: { cookie: ray.cookie, origin: PUBLIC },
          })
        ).status,
      ).toBe(404);
      expect(
        (await app.request(`/v1/works/${work.id}/captures/${sha}`, { headers: { origin: PUBLIC } }))
          .status,
      ).toBe(401);

      // The latest image of each project, for its card: the account's own only (038b, C13).
      const latest = async (cookie: string) =>
        app.request('/v1/me/shots', { headers: { cookie, origin: PUBLIC } });
      expect(await (await latest(pia.cookie)).json()).toMatchObject({
        shots: [{ workId: work.id, key: step.key }],
      });
      expect(await (await latest(ray.cookie)).json()).toEqual({ shots: [] });
      expect((await latest('')).status).toBe(401);

      // Delivered with the facts Pono counted itself (C5).
      goesOn();
      agents.finishPrompt('end_turn');
      await until(async () => (await workState(pia.cookie, work.id)).work.state === 'done', 'done');
      const done = (await workState(pia.cookie, work.id)).work as WorkAnswer & {
        delivery: { facts: unknown };
      };
      expect(done.delivery.facts).toEqual({ files: 1, insertions: 1, deletions: 0, preview: 200 });
      expect(git.prs.at(-1)!.body).toContain('1 commit(s), 1 file(s), +1 / -0 lines');
      expect(git.prs.at(-1)!.body).toContain('HTTP 200');

      // The separate verifier (018: C5): a new session in an empty folder, without Pono's tools,
      // that receives only the criteria and the captures, and whose answer is the verdict.
      const specId = randomUUID();
      await db.query('update works set spec_id = $2 where id = $1', [work.id, specId]);
      const verdicts: unknown[] = [];
      deps.onVerified = async (verified) => {
        verdicts.push(verified);
      };
      // Journeys (024c): the agent wrote two; the camera plays them on the preview.
      const played: unknown[][] = [];
      deps.camera!.journey = async (steps) => {
        played.push([...steps]);
        const broken = steps.some((step) => 'click' in step && step.click === 'Missing button');
        return broken
          ? {
              shots: [{ step: 1, bytes: Buffer.from('fail'), mime: 'image/jpeg' }],
              failed: { step: 1, reason: 'no button named Missing button' },
            }
          : {
              shots: [
                { step: 2, bytes: Buffer.from('a'), mime: 'image/jpeg' },
                { step: 3, bytes: Buffer.from('b'), mime: 'image/jpeg' },
              ],
              failed: null,
            };
      };
      await inBox(
        [
          'b=$(git rev-parse --abbrev-ref HEAD) && mkdir -p specs/$b && cat > specs/$b/journeys.yaml <<EOF',
          'journeys:',
          '  - name: Gallery',
          '    criteria: [1]',
          '    steps:',
          '      - goto: /gallery.html',
          '      - fill: Search',
          '        with: vase',
          '      - click: Show',
          '      - see: six images',
          '  - name: Broken',
          '    steps:',
          '      - click: Missing button',
          'EOF',
        ].join('\n'),
      );
      const before = shots.length;
      const started = await startVerify(
        deps,
        { id: pia.account.id, login: 'pia' },
        { slug: 'shop', specId, criteria: ['A gallery shows six images', 'The page has a footer'] },
      );
      expect(started?.workId).toBeTruthy();
      await until(async () => verdicts.length === 1, 'verdict');
      expect(verdicts[0]).toEqual({
        workId: started!.workId,
        specId,
        items: [
          {
            criterion: 1,
            verdict: 'pass',
            reason: 'La galerie est là.',
            proofs: [
              {
                n: 3,
                source: { kind: 'page', path: '/gallery.html', device: 'desktop', before: false },
              },
              { n: 5, source: { kind: 'journey', name: 'Gallery', step: 3, failed: false } },
            ],
          },
          {
            criterion: 2,
            verdict: 'fail',
            reason: 'Pas de pied de page.',
            proofs: [{ n: 7, source: { kind: 'journey', name: 'Broken', step: 1, failed: true } }],
          },
        ],
        captures: expect.any(Array),
        // The agent sent back is told where it broke (076).
        broken: [
          'journey « Broken », failed at step 1 (click « Missing button »): no button named Missing button',
        ],
      });
      // The build has an image to show, its own or the verifier's (076).
      const kept = await db.query('select count(*)::int as n from captures where work_id = $1', [
        work.id,
      ]);
      expect(kept.rows[0].n).toBeGreaterThan(0);
      // The captures the verifier saw go to the quality bench (024).
      const seen = (
        verdicts[0] as { captures: { label: string; data: string; mimeType: string }[] }
      ).captures;
      expect(seen.map((c) => c.label)).toEqual([
        '/ on desktop',
        '/ on phone',
        '/gallery.html on desktop',
        '/gallery.html on phone',
        'journey « Gallery », after step 3 (click « Show ») on desktop',
        'journey « Gallery », after step 4 (see « six images ») on desktop',
        'journey « Broken », failed at step 1 (click « Missing button »): no button named Missing button',
      ]);
      // A journey's own address is the preview's; one without a first page starts on the home page.
      expect((played[0]![0] as { goto: string }).goto).toMatch(/\/gallery\.html\?sig=x$/);
      expect(played[1]![0]).toMatchObject({ goto: expect.stringMatching(/^https:\/\//) });
      expect(played[1]![1]).toEqual({ click: 'Missing button' });
      delete deps.camera!.journey;
      const session = agents.received.filter((m) => m.msg?.method === 'session/new').at(-1)!;
      expect(session.msg!.params).toMatchObject({
        cwd: `${hosts.host.base.home}/verify`,
        mcpServers: [],
      });
      const asked = agents.received.filter((m) => m.msg?.method === 'session/prompt').at(-1)!;
      const blocks = (asked.msg!.params as { prompt: { type: string; text?: string }[] }).prompt;
      expect(blocks[0]!.text).toContain('1. A gallery shows six images');
      // The method's page and the page the agent looked at, each on desktop and phone, then the
      // three captures of the journeys (024c).
      expect(blocks.filter((b) => b.type === 'image')).toHaveLength(7);
      expect(blocks[0]!.text).toContain('Captures labelled « journey »');
      expect(blocks[0]!.text).toContain('/gallery.html on phone');
      expect(shots.slice(before).map((shot) => shot.replace(/^https:\/\/[^/]+/, ''))).toEqual([
        '/?sig=x',
        '/?sig=x @390',
        '/gallery.html?sig=x',
        '/gallery.html?sig=x @390',
      ]);
      // Only the captures it cited are kept, for their own account (038c: C2, C4).
      const proofs = () =>
        db.query<{ work_id: string; n: number }>(
          'select work_id, n from proofs where spec_id = $1 order by n',
          [specId],
        );
      expect((await proofs()).rows).toEqual(
        [3, 5, 7].map((n) => ({ work_id: started!.workId, n })),
      );
      const proof = (n: number | string, cookie?: string) =>
        app.request(`/v1/works/${started!.workId}/proofs/${n}`, {
          headers: { origin: PUBLIC, ...(cookie ? { cookie } : {}) },
        });
      const image = await proof(5, pia.cookie);
      expect(image.headers.get('content-type')).toBe('image/jpeg');
      expect(await image.text()).toBe('a');
      expect((await proof(4, pia.cookie)).status).toBe(404);
      expect((await proof('x', pia.cookie)).status).toBe(404);
      expect((await proof(5)).status).toBe(401);
      const stranger = await person('proof-stranger');
      expect((await proof(5, stranger.cookie)).status).toBe(404);
      // They never become the project's own image, nor the verification's captures (C10).
      expect(
        (await db.query('select 1 from captures where work_id = $1', [started!.workId])).rowCount,
      ).toBe(0);
      // A verification is not a work of the person: it is not listed, and delivers nothing.
      const listed = (await (
        await app.request('/v1/projects/shop/works', {
          headers: { cookie: pia.cookie, origin: PUBLIC },
        })
      ).json()) as { works: { id: string }[] };
      expect(listed.works.map((w) => w.id)).not.toContain(started!.workId);
      const prsBefore = git.prs.length;
      expect(git.prs.length).toBe(prsBefore);

      // Before / after (024e, C2, C3): the verifier's page captures wait with the spec; merged,
      // they become the pages as they are on staging, and the next verification sees each one
      // « before this spec » just ahead of its new capture.
      const looks = () =>
        db.query<{ spec_id: string; path: string; device: string; merged: boolean }>(
          'select spec_id, path, device, merged_at is not null as merged from page_looks where project_id = (select project_id from works where id = $1) order by path, device',
          [work.id],
        );
      expect((await looks()).rows.map((r) => [r.path, r.device, r.merged])).toEqual([
        ['/', 'desktop', false],
        ['/', 'phone', false],
        ['/gallery.html', 'desktop', false],
        ['/gallery.html', 'phone', false],
      ]);
      await specLooksClosed(deps, specId, true);
      expect((await looks()).rows.every((r) => r.merged)).toBe(true);
      await until(
        async () =>
          !(await db.query("select 1 from works where state in ('starting', 'running')")).rowCount,
        'verifier ended',
      );
      const again = await startVerify(
        deps,
        { id: pia.account.id, login: 'pia' },
        { slug: 'shop', specId, criteria: ['A gallery shows six images', 'The page has a footer'] },
      );
      await until(async () => verdicts.length === 2, 'second verdict');
      expect(again?.workId).toBeTruthy();
      // The new verification's proofs replace the former's (038c: C3).
      expect(new Set((await proofs()).rows.map((r) => r.work_id))).toEqual(
        new Set([again!.workId]),
      );
      const twice = (verdicts[1] as { captures: { label: string }[] }).captures.map((c) => c.label);
      expect(twice.slice(0, 4)).toEqual([
        '/ on desktop, before this spec',
        '/ on desktop',
        '/ on phone, before this spec',
        '/ on phone',
      ]);
      // A later spec merged replaces the older look of the same page; an abandoned one keeps nothing.
      const later = randomUUID();
      await db.query(
        `insert into page_looks (project_id, account_id, spec_id, path, device, mime, bytes)
         select project_id, account_id, $2, '/', 'desktop', 'image/png', '\\x00' from works where id = $1`,
        [work.id, later],
      );
      await specLooksClosed(deps, later, true);
      // (the second verification's own looks wait for its next merge)
      const home = (await looks()).rows.filter(
        (r) => r.path === '/' && r.device === 'desktop' && r.merged,
      );
      expect(home).toEqual([{ spec_id: later, path: '/', device: 'desktop', merged: true }]);
      const dropped = randomUUID();
      await db.query(
        `insert into page_looks (project_id, account_id, spec_id, path, device, mime, bytes)
         select project_id, account_id, $2, '/', 'phone', 'image/png', '\\x00' from works where id = $1`,
        [work.id, dropped],
      );
      await specLooksClosed(deps, dropped, false);
      expect((await looks()).rows.some((r) => r.spec_id === dropped)).toBe(false);
      // Merged, the spec keeps its proofs; abandoned, they go (038c: C3).
      await specLooksClosed(deps, specId, false);
      expect((await proofs()).rows).toEqual([]);
      delete deps.onVerified;

      // The bench's blind judge (024): a separate session, in an empty folder, without tools, that
      // receives the bench's prompt and the captures; its raw answer goes to onJudged.
      const judgements: unknown[] = [];
      deps.onJudged = async (judged) => {
        judgements.push(judged);
      };
      const judge = await startJudge(
        deps,
        { id: pia.account.id, login: 'pia' },
        {
          slug: 'shop',
          specId,
          prompt: 'You are a judge, separate from the agent.',
          captures: seen.slice(0, 2).map((c) => ({ ...c, label: `A · ${c.label}` })),
        },
      );
      expect(judge?.workId).toBeTruthy();
      await until(async () => judgements.length === 1, 'judgement');
      expect(judgements[0]).toEqual({
        workId: judge!.workId,
        specId,
        text: '{"A": {"design": 8}}',
      });
      const judgeSession = agents.received.filter((m) => m.msg?.method === 'session/new').at(-1)!;
      expect(judgeSession.msg!.params).toMatchObject({
        cwd: `${hosts.host.base.home}/judge`,
        mcpServers: [],
      });
      const judgeAsked = agents.received.filter((m) => m.msg?.method === 'session/prompt').at(-1)!;
      const judgeBlocks = (judgeAsked.msg!.params as { prompt: { type: string; text?: string }[] })
        .prompt;
      expect(judgeBlocks.filter((b) => b.type === 'image')).toHaveLength(2);
      expect(judgeBlocks.map((b) => b.text).filter(Boolean)).toContain('Capture: A · / on phone');
      expect(git.prs.length).toBe(prsBefore);
      delete deps.onJudged;

      // The review (019: C2): another separate session, in an empty folder, without tools, that
      // reads the project's files on staging; its answer goes to the specs, and it delivers nothing.
      const reviews: unknown[] = [];
      deps.onReviewed = async (reviewed) => {
        reviews.push(reviewed);
      };
      // The sandbox fell asleep after the « yes » (J2): the review wakes it instead of giving up.
      await send(pia.cookie, '/v1/projects/shop/sandbox/stop');
      const reviewed = await startReview(
        deps,
        { id: pia.account.id, login: 'pia' },
        {
          slug: 'shop',
          specId,
          spec: { number: '001', title: 'Gallery', request: 'A gallery', criteria: ['Six images'] },
          verdict: 'criterion 1 pass',
        },
      );
      expect(reviewed?.workId).toBeTruthy();
      await until(async () => reviews.length === 1, 'review');
      expect(reviews[0]).toMatchObject({
        workId: reviewed!.workId,
        specId,
        propose: true,
        answer: { summary: 'Les deux critères tiennent.', next: { title: 'Contact' } },
      });
      const reviewSession = agents.received.filter((m) => m.msg?.method === 'session/new').at(-1)!;
      expect(reviewSession.msg!.params).toMatchObject({
        cwd: `${hosts.host.base.home}/review`,
        mcpServers: [],
      });
      const reviewAsked = agents.received.filter((m) => m.msg?.method === 'session/prompt').at(-1)!;
      const reviewText = (reviewAsked.msg!.params as { prompt: { text?: string }[] }).prompt[0]!
        .text!;
      expect(reviewText).toContain('Spec 001: Gallery');
      expect(reviewText).toContain('Verifier: criterion 1 pass');
      expect(reviewText).toContain('--- DECISIONS.md');
      expect(git.prs.length).toBe(prsBefore);
      delete deps.onReviewed;

      // A check of the engineering steps (050: C5, C8): one more separate session, in an empty
      // folder, that reads the change as the code host tells it, and what the package manager says.
      const answers: unknown[] = [];
      deps.onStep = async (step) => void answers.push(step);
      const files = deps.changes!.code.files;
      deps.changes!.code.files = async () => ({
        files: [{ path: 'src/a.ts', state: 'changed', added: 1, removed: 0, patch: '+const a' }],
        more: false,
      });
      const inHost = hosts.host.run;
      hosts.host.run = async (id, command, timeout) =>
        command.includes('audit')
          ? { exitCode: 1, stdout: '{"vulnerabilities":{}}\n', stderr: '' }
          : inHost(id, command, timeout);
      const check = (words: string) =>
        startStep(
          deps,
          { id: pia.account.id, login: 'pia' },
          {
            slug: 'shop',
            specId,
            step: 'safety',
            prNumber: 1,
            dependencies: true,
            project: words !== 'Now.',
            fallback: false,
            prompt: ({ files: read, dependencies, project }) =>
              `You check the security. ${words} ${read[0]?.patch} ${dependencies} ${JSON.stringify(project)}`,
          },
        );
      const checked = await check('Now.');
      expect(checked?.dependencies).toBe('{"vulnerabilities":{}}');
      await until(async () => answers.length === 1, 'check');
      expect(answers[0]).toEqual({ workId: checked!.workId, specId, step: 'safety', text: '[]' });
      const checkSession = agents.received.filter((m) => m.msg?.method === 'session/new').at(-1)!;
      expect(checkSession.msg!.params).toMatchObject({
        cwd: `${hosts.host.base.home}/step`,
        mcpServers: [],
      });
      const checkAsked = agents.received.filter((m) => m.msg?.method === 'session/prompt').at(-1)!;
      expect(JSON.stringify(checkAsked.msg!.params)).toContain('+const a');

      // Pono restarts while it reads: the session is taken up again, still knows what it answers
      // to, and delivers nothing.
      const slow = await check('Take your time.');
      const promptOf = async () =>
        (await db.query('select prompt_rpc_id from works where id = $1', [slow!.workId])).rows[0]
          .prompt_rpc_id !== null;
      await until(promptOf, 'the prompt');
      // This one asked for the project around the change (052: C4): the branch, not staging.
      const around = agents.received.filter((m) => m.msg?.method === 'session/prompt').at(-1)!;
      expect(JSON.stringify(checkAsked.msg!.params)).toMatch(/ null"/);
      expect(JSON.stringify(around.msg!.params)).toContain('gallery.html');
      expect(JSON.stringify(around.msg!.params)).toContain('src/a.ts');
      // One at a time: a second check cannot start now.
      expect(await check('Now.')).toBeNull();
      forgetSessions();
      agents.update({
        sessionUpdate: 'agent_message_chunk',
        content: { type: 'text', text: '[{"title":"Leak"}]' },
      });
      agents.finishPrompt('end_turn');
      expect(await resumeWorks(deps)).toEqual({ reattached: 1, interrupted: 0 });
      await until(async () => answers.length === 2, 'check after a restart');
      expect(answers[1]).toMatchObject({ workId: slow!.workId, step: 'safety' });
      expect((answers[1] as { text: string }).text).toContain('Leak');
      expect(git.prs.length).toBe(prsBefore);
      hosts.host.run = inHost;
      deps.changes!.code.files = files;
      delete deps.onStep;
      // A revoked pass: the tool refuses (the sandbox stopped).
      await send(pia.cookie, '/v1/projects/shop/sandbox/stop');
      expect(
        (await mcp(`Bearer ${pass}`, { jsonrpc: '2.0', id: 3, method: 'tools/list' })).status,
      ).toBe(401);
      agents.state.mcp = false;
      delete deps.camera;
    }, 90_000);

    it('keeps ten database branches at most per project (C6)', async () => {
      const ola = await project('ola');
      for (let i = 0; i < 10; i += 1) {
        await db.query(
          "insert into branch_databases (project_id, account_id, branch, external_id, host, sealed) values ($1, $2, $3, 'x', 'h', 's')",
          [ola.projectId, ola.account.id, `09${i}-x`],
        );
      }
      const res = await launch(ola.cookie, { prompt: 'One more branch', agent: 'claude' });
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: { code: 'database_branches_full' } });
    }, 60_000);

    it('removes the database of a closed pull request, only on a signed delivery (C7)', async () => {
      const hook = (body: unknown, signature: string) =>
        hookApp.request('/webhooks/code-host', {
          method: 'POST',
          headers: { 'x-signature': signature, 'content-type': 'application/json' },
          body: JSON.stringify(body),
        });
      const closed = { action: 'closed', repo: 'me/max-shop', branch: '001-add-contact-page' };
      expect((await hook(closed, 'bad')).status).toBe(401);
      expect(dbs.removed).toEqual([]);
      expect((await hook({ action: 'opened' }, 'good')).status).toBe(200);
      expect(dbs.removed).toEqual([]);
      expect((await hook(closed, 'good')).status).toBe(200);
      expect(dbs.removed).toEqual(['br-1']);
      const row = await db.query(
        "select removed_at from branch_databases where branch = '001-add-contact-page'",
      );
      expect(row.rows[0].removed_at).not.toBeNull();
      expect((await hook(closed, 'good')).status).toBe(200);
      expect(dbs.removed).toEqual(['br-1']);
    });

    it("gives the application's secrets to the sandbox and the preview, never in a commit (021: C4, C5, C6, C8)", async () => {
      const secrets: SecretsDeps = { db, vault };
      deps.secrets = secrets;
      try {
        agents.state.hang = true;
        const una = await project('una');
        const tricky = "re_a&b'c$HOME";
        await setSecret(secrets, una.account, 'shop', {
          name: 'MAIL_API_KEY',
          value: tricky,
          host: 'api.mail.example',
        });
        await setSecret(secrets, una.account, 'shop', {
          name: 'MAIL_API_KEY',
          value: 'production-only-value',
          scope: 'production',
        });
        const before = starts();
        const work = (await (
          await launch(una.cookie, { prompt: 'Send the contact form by e-mail', agent: 'claude' })
        ).json()) as WorkAnswer & { branch: string };
        // The agent has the development value, never the production one.
        const start = await startAfter(before);
        expect(start.env!.MAIL_API_KEY).toBe(tricky);
        expect(JSON.stringify(start)).not.toContain('production-only-value');
        // The files, single-quoted, read back whole by sh; the network opens the service.
        const appEnv = (await sh(`cat "${git.home}/pono/app.env"`)).stdout;
        expect(appEnv).toContain(`export MAIL_API_KEY='re_a&b'\\''c$HOME'`);
        expect(appEnv).not.toContain('production-only-value');
        expect((await sh(`. "${git.home}/pono/app.env" && printf %s "$MAIL_API_KEY"`)).stdout).toBe(
          tricky,
        );
        expect((await sh(`cat "${git.home}/pono/branch.env"`)).stdout).toMatch(
          /^export DATABASE_URL='postgres:\/\/app:pw\d+-secretvalue@ep-\d+\.db\.test\/app'$/m,
        );
        expect(
          (await db.query('select network from sandboxes where project_id = $1', [una.projectId]))
            .rows[0].network,
        ).toContain('api.mail.example');
        // The preview loads both files before starting the application.
        // One start at a time, earlier starts and any holder of the port stopped, the lock not
        // passed to the application (021: an orphan on the port hid npm start).
        expect(PREVIEW_SH).toContain('flock -w 60 9');
        expect(PREVIEW_SH).toContain('preview.pids');
        // A server the agent left running must not keep this one from starting (062: C3).
        expect(PREVIEW_SH).toMatch(/rm -rf node_modules\/\.vite\/lock\n {2}PORT=/);
        expect(PREVIEW_SH).toMatch(/npm start > ~\/pono\/preview\.log 2>&1 9>&- &/);
        expect(PREVIEW_SH).toMatch(
          /\. ~\/pono\/branch\.env[\s\S]*\. ~\/pono\/app\.env[\s\S]*npm start/,
        );
        const prompt = JSON.stringify(
          agents.received.filter((m) => m.msg?.method === 'session/prompt').at(-1),
        );
        expect(prompt).toContain('MAIL_API_KEY');
        expect(prompt).not.toContain(tricky);

        // request_secret through Pono's MCP server: recorded once, for the console.
        const pass = start.env!.AGENT_TOKEN!;
        const ask = async (args: Record<string, unknown>) =>
          (
            (await (
              await app.request('/relay/mcp', {
                method: 'POST',
                headers: { 'content-type': 'application/json', authorization: `Bearer ${pass}` },
                body: JSON.stringify({
                  jsonrpc: '2.0',
                  id: 7,
                  method: 'tools/call',
                  params: { name: 'request_secret', arguments: args },
                }),
              })
            ).json()) as { result: { content: { text: string }[] } }
          ).result.content[0]!.text;
        expect(await ask({ name: 'PAY_KEY', reason: 'Pour le paiement' })).toContain(
          'Asked the person for PAY_KEY',
        );
        expect(await ask({ name: 'MAIL_API_KEY', reason: 'x' })).toContain('already given');
        expect(await ask({ name: 'PATH', reason: 'x' })).toContain('belongs to the sandbox');
        const requests = await db.query(
          'select name, source from secret_requests where project_id = $1 and closed_at is null',
          [una.projectId],
        );
        expect(requests.rows).toEqual([{ name: 'PAY_KEY', source: 'agent' }]);

        // A commit that holds a value (either scope) is refused, the value never written down.
        const done = await finishWith(
          una,
          work.id,
          `printf 'key=%s\\n' 'production-only-value' > mail.cfg && git add . && git commit -qm mail`,
        );
        expect(done.delivery).toEqual({
          state: 'refused',
          refusals: [{ rule: 'secret', path: 'mail.cfg', kind: 'known_secret' }],
        });
        const kept = JSON.stringify([
          (await db.query('select * from works')).rows,
          (await db.query('select * from journal')).rows,
          (await db.query('select * from app_secrets')).rows,
        ]);
        expect(kept).not.toContain('production-only-value');
        expect(kept).not.toContain(tricky);
      } finally {
        delete deps.secrets;
      }
    }, 60_000);

    it('two starts at once: one agent only, and a preview shows the spec asked for (038: C2, C6)', async () => {
      agents.state.hang = true;
      const duo = await project('duo');
      const both = await Promise.all([
        launch(duo.cookie, { prompt: 'Alpha page', agent: 'claude' }),
        launch(duo.cookie, { prompt: 'Beta page', agent: 'claude' }),
      ]);
      expect(both.map((r) => r.status).sort()).toEqual([202, 409]);
      const first = (await both.find((r) => r.status === 202)!.json()) as WorkAnswer;
      const one = await finishWith(
        duo,
        first.id,
        'echo one > one.html && git add . && git commit -qm one',
      );
      const res = await launch(duo.cookie, { prompt: 'Gamma page', agent: 'claude' });
      const second = (await res.json()) as WorkAnswer & { branch: string };
      const specs = [randomUUID(), randomUUID()];
      await db.query('update works set spec_id = $2 where id = $1', [first.id, specs[0]]);
      await db.query('update works set spec_id = $2 where id = $1', [second.id, specs[1]]);
      hosts.listen(true);
      const preview = (spec: string) =>
        send2(duo.cookie, '/v1/projects/shop/sandbox/preview', { spec });
      const on = async () => (await inBox('git branch --show-current')).stdout.trim();
      // An agent works on the other one: its folder is not touched.
      const refused = await preview(specs[0]!);
      expect(refused.status).toBe(409);
      expect(((await refused.json()) as { error: { code: string } }).error.code).toBe(
        'preview_other_spec',
      );
      expect(await on()).toBe(second.branch);
      await finishWith(duo, second.id, 'echo two > two.html && git add . && git commit -qm two');
      expect((await preview(specs[0]!)).status).toBe(200);
      expect(await on()).toBe(one.branch);
      expect((await inBox('ls')).stdout).toContain('one.html');
      expect((await inBox('ls')).stdout).not.toContain('two.html');
      // Another account's spec, or one never built.
      expect((await preview(randomUUID())).status).toBe(404);
      hosts.listen(false);
    }, 60_000);
  });
});
