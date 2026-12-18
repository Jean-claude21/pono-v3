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
  forgetSessions,
  resumeWorks,
  type AgentRuntime,
  type BridgeConnector,
  type BridgeEntry,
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
  const state = { hang: false, healthy: true, cancelOnReject: false };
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
    const msg = m.msg ?? {};
    emit({ type: 'in', msg });
    if (msg.method === 'initialize')
      out({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1 } });
    else if (msg.method === 'session/new')
      out({ jsonrpc: '2.0', id: msg.id, result: { sessionId: 's1' } });
    else if (msg.method === 'session/set_mode') out({ jsonrpc: '2.0', id: msg.id, result: {} });
    else if (msg.method === 'session/prompt' && prompts > 0 && state.cancelOnReject) {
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
      if (state.cancelOnReject && rejected) return finishPrompt('cancelled');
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
      return state.healthy ? { seq, agent } : null;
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
      KEYS_MIGRATIONS,
      PROJECTS_MIGRATIONS,
      WORK_MIGRATIONS,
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
    for (let i = 0; i < 200; i += 1) {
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
    expect(items.map((i) => i.item.kind)).toEqual([
      'thought',
      'tool',
      'policy',
      'message',
      'message',
    ]);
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

  it('goes on when an agent ends its turn on a refused command, never after the person stops it (C9)', async () => {
    agents.state.cancelOnReject = true;
    agents.resetPrompts();
    const lou = await started('lou', false);
    await reaches(lou.cookie, lou.work.id, 'done');
    const { work, items } = await workState(lou.cookie, lou.work.id);
    expect(work.summary).toBe('Done without pushing.');
    const told = agents.received.filter((m) => m.msg?.method === 'session/prompt').at(-1)!;
    expect(JSON.stringify(told.msg!.params)).toContain(
      "Pono's rule refused this command (git_push): git push origin main",
    );
    expect(items.filter((i) => i.item.kind === 'policy')).toHaveLength(1);
    agents.state.cancelOnReject = false;
  });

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

    const ida = await started('ida', true);
    const second = [...agents.received].reverse().find((m) => m.type === 'start')!.env!
      .AGENT_TOKEN!;
    model.answerNext(401);
    expect((await call(second)).status).toBe(401);
    await reaches(ida.cookie, ida.work.id, 'failed');
    expect((await workState(ida.cookie, ida.work.id)).work.failure).toBe('agent_token_rejected');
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
});
