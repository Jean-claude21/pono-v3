import { createHash, randomBytes } from 'node:crypto';
import { AUTONOMY_MIGRATIONS } from '@pono/autonomy';
import { INBOX_MIGRATIONS } from '@pono/inbox';
import { METHODS_MIGRATIONS } from '@pono/methods';
import { Script } from 'node:vm';
import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import { KEYS_MIGRATIONS } from '@pono/keys';
import { PROJECTS_MIGRATIONS } from '@pono/projects';
import { LOAD_MIGRATIONS } from '@pono/load';
import { STEPS_MIGRATIONS } from '@pono/steps';
import { SPECS_MIGRATIONS, workEnded, type SpecsDeps, type SpecWork } from '@pono/specs';
import { WORK_MIGRATIONS, type WorkDeps } from '@pono/work';
import { IMAGES_MIGRATIONS, type ImagesDeps } from '@pono/images';
import { SECRETS_MIGRATIONS, setSecret, type SecretsDeps } from '@pono/secrets';
import { callAgentTool, TOOLS_MIGRATIONS, toolsRoutes, type ToolsDeps } from '@pono/tools';
import {
  createDatabase,
  createVault,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  type Database,
} from '@pono/platform';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import { CONNECTOR_MIGRATIONS, connectorRoutes } from './index.ts';
import { connectedAssistants } from './oauth.ts';

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const BACK = 'https://assistant.test/callback';
const pkce = (verifier: string) => createHash('sha256').update(verifier).digest('base64url');

describe.skipIf(!adminUrl)('the connector on a real Postgres', () => {
  let test: TestDatabase;
  let db: Database;
  /** The test release the load is tried on, and a clock of its own. */
  let testAddress: string | null = null;
  let loadClock = 0;
  /** The visitors of a load trial wait here: the trial cannot end before its first answer is read. */
  let visitorsWait: Promise<void> = Promise.resolve();
  let app: Hono;
  let secrets: SecretsDeps;
  let tools: ToolsDeps;
  /** What reached the server the person linked. */
  const gestures: string[] = [];
  const ended: string[] = [];
  const works = new Map<string, SpecWork & { specId: string }>();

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
      SPECS_MIGRATIONS,
      CONNECTOR_MIGRATIONS,
      IMAGES_MIGRATIONS,
      SECRETS_MIGRATIONS,
      TOOLS_MIGRATIONS,
      AUTONOMY_MIGRATIONS,
      INBOX_MIGRATIONS,
      STEPS_MIGRATIONS,
      LOAD_MIGRATIONS,
    ]);
    let n = 0;
    const specs: SpecsDeps = {
      db,
      work: {
        nextBranch: async (_p, request, taken) =>
          `${String(taken.length + 1).padStart(3, '0')}-${request.split(' ')[0]!.toLowerCase()}`,
        agents: async () => ['claude', 'codex'],
        limits: async () => [
          { agent: 'claude', until: null },
          { agent: 'codex', until: null },
        ],
        busy: async () => false,
        start: async (_person, _slug, input, spec) => {
          n += 1;
          if (opening) await opening;
          const id = `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
          works.set(id, {
            id,
            specId: spec.id,
            agent: input.agent,
            prompt: input.prompt,
            state: 'running',
            summary: null,
            delivery: null,
            createdAt: new Date(),
            endedAt: null,
          });
          return { id };
        },
        continue: async () => ({ id: 'x' }),
        merge: async () => ({ merged: true }),
        checks: async () => ({ state: 'none', url: null }),
        files: async () => ({ files: [], more: false }),
        works: async (specId) => [...works.values()].filter((w) => w.specId === specId),
      },
    };
    // A sandbox host that has no sandbox: the preview is refused, the latest capture still shown.
    const work = {
      db,
      vault: createVault(randomBytes(32).toString('base64')),
      host: { base: { home: '/home/node', path: '' } },
      runtimes: [],
      relayUrl: 'https://pono.test/relay/model',
      bridge: {},
    } as unknown as WorkDeps;
    app = new Hono();
    // Photos (018b): a codec that reads « IMG », a fetch that answers one public address.
    const images: ImagesDeps = {
      db,
      codec: {
        reduce: async (bytes, { mime }) => {
          if (!bytes.toString().startsWith('IMG')) throw new Error('not an image');
          return { bytes, mime, width: 2000, height: 1500 };
        },
      },
      fetcher: {
        fetch: async (url) => {
          if (url !== 'https://photos.example.org/shop.jpg') throw new Error('address_refused');
          return Buffer.from('IMG shop');
        },
      },
    };
    secrets = { db, vault: createVault(randomBytes(32).toString('base64')) };
    tools = {
      db,
      vault: secrets.vault,
      secrets,
      hosts: [
        {
          id: 'stats',
          name: 'Stats',
          categories: ['audience'],
          selfHosted: false,
          keyPage: 'https://stats.example/keys',
          probe: async () => ({
            identity: 'dia',
            places: [
              { id: 'site/1', name: 'Shop' },
              { id: 'site/2', name: 'Blog' },
            ],
          }),
          opens: {
            audience: {
              open: async (_access, { place }) => ({ values: { to: { value: `stats ${place}` } } }),
            },
          },
        },
        {
          id: 'any',
          name: 'Any',
          categories: [],
          selfHosted: true,
          keyless: true,
          keyPage: '',
          probe: async () => ({
            identity: 'Tickets',
            places: [],
            gestures: [{ name: 'create_ticket' }, { name: 'delete_ticket' }],
          }),
          server: {
            call: async (_access, { gesture, arguments: args }) => {
              gestures.push(`${gesture} ${JSON.stringify(args)}`);
              return { text: 'ticket 7', failed: false };
            },
          },
        },
      ],
    };
    app.route(
      '/',
      connectorRoutes({
        deps: {
          db,
          specs,
          work,
          images,
          secrets,
          tools,
          autonomy: { db },
          steps: { db },
          load: {
            db,
            address: async () => testAddress,
            open: async () => ({ status: 200, text: async () => '<a href="/menu">Menu</a>' }),
            level: async () => 'off',
            propose: async () => ({ id: '' }),
            now: () => (loadClock += 10),
            pause: () => visitorsWait,
          },
          inbox: { db },
          decideWithinMs: 300,
          onRefused: (tool, code) => void refused.push(`${tool} ${code}`),
          // Stands for main.ts's privacy (spec 031), tested on its own in @pono/privacy.
          privacy: {
            link: async (who) => `${PUBLIC}/v1/data/link-of-${who.login}`,
            deleteAccount: async (who, input) => {
              privacyAsked.push({ login: who.login, ...input });
              return { projects: 2, repositoriesDeleted: input.repositories === true ? 2 : 0 };
            },
          },
        },
        publicUrl: PUBLIC,
        toolMeta: { add_photo: { 'files/params': ['file'] } },
      }),
    );
    app.route('/', toolsRoutes({ deps: tools, publicUrl: PUBLIC }));
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    void ended;
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  async function person(login: string, project?: string) {
    const { token, account } = await signIn(
      db,
      { provider: 'fake', subject: login, login, name: null, email: null },
      { adminLogins: [] },
    );
    await db.query("update accounts set terms_version = '2026-12-29' where id = $1", [account.id]);
    if (project) {
      await db.query(
        "insert into projects (account_id, slug, name, idea, state) values ($1, $2, $3, 'A bakery site', 'ready')",
        [account.id, project, project],
      );
    }
    return { cookie: `pono_session=${token}`, account };
  }
  const console_ = (cookie: string, path: string, body?: unknown) =>
    app.request(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { cookie, origin: PUBLIC, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const register = async () =>
    (await (
      await app.request('/oauth/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ client_name: 'ChatGPT', redirect_uris: [BACK] }),
      })
    ).json()) as { client_id: string };
  const authorize = async (clientId: string, verifier: string, redirect = BACK) =>
    app.request(
      `/oauth/authorize?${new URLSearchParams({ response_type: 'code', client_id: clientId, redirect_uri: redirect, code_challenge: pkce(verifier), code_challenge_method: 'S256', state: 'st-1' })}`,
    );
  const token = (form: Record<string, string>) =>
    app.request('/oauth/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(form).toString(),
    });
  async function connect(cookie: string) {
    const client = await register();
    const verifier = randomBytes(40).toString('base64url');
    const go = await authorize(client.client_id, verifier);
    const request = new URL(go.headers.get('location')!).searchParams.get('r')!;
    const answered = (await (
      await console_(cookie, `/v1/oauth/requests/${request}`, { approve: true })
    ).json()) as { redirect: string };
    const code = new URL(answered.redirect).searchParams.get('code')!;
    const tokens = (await (
      await token({
        grant_type: 'authorization_code',
        code,
        code_verifier: verifier,
        client_id: client.client_id,
        redirect_uri: BACK,
      })
    ).json()) as { access_token: string; refresh_token: string };
    return { client, tokens };
  }
  /** A sandbox slow to open, until the test lets it go; and the refusals main.ts would log (060). */
  let opening: Promise<void> | null = null;
  const refused: string[] = [];
  const privacyAsked: Record<string, unknown>[] = [];
  const mcp = (access: string | null, method: string, params?: unknown) =>
    app.request('/mcp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(access ? { authorization: `Bearer ${access}` } : {}),
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, ...(params ? { params } : {}) }),
    });
  const call = async (access: string, name: string, args: Record<string, unknown>) =>
    (
      (await (await mcp(access, 'tools/call', { name, arguments: args })).json()) as {
        result: {
          content: { type: string; text?: string; data?: string }[];
          isError?: boolean;
          structuredContent?: Record<string, unknown>;
        };
      }
    ).result;

  it('publishes its metadata and asks for a token (C1)', async () => {
    const meta = (await (
      await app.request('/.well-known/oauth-authorization-server')
    ).json()) as Record<string, unknown>;
    expect(meta).toMatchObject({
      issuer: PUBLIC,
      token_endpoint: `${PUBLIC}/oauth/token`,
      code_challenge_methods_supported: ['S256'],
    });
    expect(await (await app.request('/.well-known/oauth-protected-resource')).json()).toMatchObject(
      { resource: `${PUBLIC}/mcp`, authorization_servers: [PUBLIC] },
    );
    const refused = await mcp(null, 'tools/list');
    expect(refused.status).toBe(401);
    expect(refused.headers.get('www-authenticate')).toContain(
      `${PUBLIC}/.well-known/oauth-protected-resource`,
    );
    expect(
      (await app.request('/mcp', { method: 'OPTIONS' })).headers.get('access-control-allow-origin'),
    ).toBe('*');
  });

  it('runs the whole OAuth flow and refuses every forgery (C2, C6)', async () => {
    const ana = await person('ana', 'bakery');
    const client = await register();
    expect(client.client_id).toMatch(/^pono-client-/);
    expect((await authorize('pono-client-unknown', 'v'.repeat(43))).status).toBe(400);
    expect((await authorize(client.client_id, 'v'.repeat(43), 'https://evil.test/cb')).status).toBe(
      400,
    );
    const verifier = randomBytes(40).toString('base64url');
    const go = await authorize(client.client_id, verifier);
    expect(go.status).toBe(302);
    const location = new URL(go.headers.get('location')!);
    expect(location.pathname).toBe('/connect');
    const request = location.searchParams.get('r')!;
    expect(await (await console_(ana.cookie, `/v1/oauth/requests/${request}`)).json()).toEqual({
      clientName: 'ChatGPT',
      redirectHost: 'assistant.test',
    });
    expect(
      (await app.request(`/v1/oauth/requests/${request}`, { headers: { origin: PUBLIC } })).status,
    ).toBe(401);
    const answered = (await (
      await console_(ana.cookie, `/v1/oauth/requests/${request}`, { approve: true })
    ).json()) as { redirect: string };
    const back = new URL(answered.redirect);
    expect(`${back.origin}${back.pathname}`).toBe(BACK);
    expect(back.searchParams.get('state')).toBe('st-1');
    const code = back.searchParams.get('code')!;
    const base = {
      grant_type: 'authorization_code',
      code,
      client_id: client.client_id,
      redirect_uri: BACK,
    };
    // A wrong verifier burns the code: even the right one is refused afterwards.
    expect((await token({ ...base, code_verifier: 'w'.repeat(43) })).status).toBe(400);
    expect((await token({ ...base, code_verifier: verifier })).status).toBe(400);
    const { tokens } = await connect(ana.cookie);
    expect(tokens.access_token).toMatch(/^pono-at-/);
    expect((await mcp(tokens.access_token, 'tools/list')).status).toBe(200);
    // Refresh rotates: the old refresh token stops working.
    const clientId = (
      await db.query('select client_id from oauth_grants order by created_at desc limit 1')
    ).rows[0].client_id as string;
    const renewed = (await (
      await token({
        grant_type: 'refresh_token',
        refresh_token: tokens.refresh_token,
        client_id: clientId,
      })
    ).json()) as { access_token: string };
    expect(renewed.access_token).toMatch(/^pono-at-/);
    expect(
      (
        await token({
          grant_type: 'refresh_token',
          refresh_token: tokens.refresh_token,
          client_id: clientId,
        })
      ).status,
    ).toBe(400);
    // Nothing secret is kept in clear (C6).
    const kept = JSON.stringify([
      (await db.query('select * from oauth_codes')).rows,
      (await db.query('select * from oauth_tokens')).rows,
      (await db.query('select * from oauth_grants')).rows,
      (await db.query('select * from journal')).rows,
    ]);
    expect(kept).not.toMatch(/pono-at-|pono-rt-|pono-code-/);
  });

  it('lets the person refuse, and disconnect at once (C3)', async () => {
    const ben = await person('ben', 'shop');
    const client = await register();
    const go = await authorize(client.client_id, randomBytes(40).toString('base64url'));
    const request = new URL(go.headers.get('location')!).searchParams.get('r')!;
    const refused = (await (
      await console_(ben.cookie, `/v1/oauth/requests/${request}`, { approve: false })
    ).json()) as { redirect: string };
    expect(new URL(refused.redirect).searchParams.get('error')).toBe('access_denied');
    expect(new URL(refused.redirect).searchParams.get('code')).toBeNull();
    const { tokens } = await connect(ben.cookie);
    const list = (await (await console_(ben.cookie, '/v1/assistants')).json()) as {
      assistants: { id: string; name: string }[];
      url: string;
    };
    expect(list.url).toBe(`${PUBLIC}/mcp`);
    expect(list.assistants.map((a) => a.name)).toEqual(['ChatGPT']);
    // Online, the server's role obeys the isolation of accounts, unlike the one of these tests: the
    // name of an assistant is kept in a table no account reads (061).
    const url = new URL(test.url);
    url.username = 'assistants_probe';
    url.password = randomBytes(12).toString('hex');
    await db.query(`create role assistants_probe login password '${url.password}'`);
    await db.query('grant select on all tables in schema public to assistants_probe');
    const online = createDatabase(url.toString());
    try {
      const mine = await connectedAssistants(online, ben.account.id);
      expect(mine.map((a) => a.name)).toEqual(['ChatGPT']);
      const other = await person('bob');
      expect(await connectedAssistants(online, other.account.id)).toEqual([]);
    } finally {
      await online.end();
      await db.query('drop owned by assistants_probe; drop role assistants_probe');
    }
    await console_(ben.cookie, `/v1/assistants/${list.assistants[0]!.id}/revoke`, {});
    expect((await mcp(tokens.access_token, 'tools/list')).status).toBe(401);
  });

  it("gives the assistant its tools on the person's data only (C4)", async () => {
    const cy = await person('cy', 'cafe');
    const { tokens } = await connect(cy.cookie);
    const init = (await (
      await mcp(tokens.access_token, 'initialize', { protocolVersion: '2025-06-18' })
    ).json()) as { result: { instructions: string } };
    expect(init.result.instructions).toMatch(/Never answer « yes » for the person/);
    const tools = (await (await mcp(tokens.access_token, 'tools/list')).json()) as {
      result: { tools: { name: string }[] };
    };
    expect(tools.result.tools.map((t) => t.name)).toEqual([
      'list_projects',
      'board',
      'agent_requests',
      'frame_project',
      'save_method',
      'start_project',
      'plan_project',
      'delete_project',
      'handover',
      'choose_tool',
      'project_servers',
      'answer_request',
      'project_map',
      'project_members',
      'ask_help',
      'shared_projects',
      'my_data',
      'delete_account',
      'project_status',
      'project_files',
      'request_change',
      'propose_spec',
      'list_specs',
      'queue',
      'decide',
      'wait_progress',
      'project_skills',
      'test_release',
      'production',
      'signals',
      'measures',
      'loops',
      'instructions',
      'wake_ups',
      'goals',
      'project_secrets',
      'engineering_steps',
      'load_check',
      'autonomy',
      'routine',
      'summary',
      'add_photo',
      'show_preview',
    ]);
    expect((await call(tokens.access_token, 'list_projects', {})).content[0]!.text).toContain(
      'cafe (cafe): ready',
    );
    const launched = await call(tokens.access_token, 'request_change', {
      project: 'cafe',
      request: 'Menu page with prices',
    });
    expect(launched.content[0]!.text).toContain('Spec 001');
    expect(launched.content[0]!.text).toContain('The agent started');
    // The person names the agent in the chat (024b): the spec is built by that one, and says so.
    const named = await call(tokens.access_token, 'propose_spec', {
      project: 'cafe',
      request: 'Opening hours',
      agent: 'codex',
    });
    expect(named.content[0]!.text).toMatch(/^Spec 002 « Opening hours » \(codex\): proposed/);
    await db.query("delete from specs where title = 'Opening hours'");
    const proposed = await call(tokens.access_token, 'propose_spec', {
      project: 'Cafe',
      request: 'Contact page',
      title: 'Contact page',
      criteria: ['The form sends a message', 'The page reads on a phone'],
      tasks: ['Write the page', 'Send the form'],
    });
    expect(proposed.content[0]!.text).toContain('Spec 002');
    expect(proposed.content[0]!.text).toContain('Criteria: 2. Tasks: 2.');
    // The spec shown in the chat before any code, with its Yes button (017, C5).
    expect(proposed.structuredContent).toMatchObject({
      screen: 'progress',
      spec: {
        number: '002',
        title: 'Contact page',
        gate: 'validate',
        criteria: ['The form sends a message', 'The page reads on a phone'],
        tasks: ['Write the page', 'Send the form'],
        quota: null,
      },
      gaps: [],
      // Never the steps or the summary of another spec.
      steps: [],
      summary: null,
    });
    // « Show me spec 001 »: the card shows that one, not the one that waits (058).
    const status = async (more: object) =>
      (await call(tokens.access_token, 'project_status', { project: 'cafe', ...more }))
        .structuredContent;
    expect(await status({})).toMatchObject({ spec: { number: '002' } });
    expect(await status({ spec: '1' })).toMatchObject({ spec: { number: '001' } });
    // The lanes of the console's board, and what waits first (058).
    expect((await call(tokens.access_token, 'board', {})).structuredContent).toMatchObject({
      lanes: [{ count: 0 }, { lane: 'doing', count: 1 }, { lane: 'you', count: 1 }, {}, {}],
      waiting: [{ number: '002', kind: 'validate', project: { slug: 'cafe' } }],
      more: 0,
    });
    // The first work pushes a PR: to review; the person's « yes » given through the assistant.
    const specRow = (
      await db.query(
        "select id from specs where number = '001' and branch like '001-%' order by created_at desc limit 1",
      )
    ).rows[0];
    const w = [...works.values()].find((x) => x.specId === specRow.id)!;
    Object.assign(w, {
      state: 'done',
      endedAt: new Date(),
      delivery: { state: 'pushed', prNumber: 4, prUrl: 'https://code.test/pr/4' },
    });
    await workEnded(
      { db, work: { works: async () => [w], busy: async () => false } } as unknown as SpecsDeps,
      {
        id: w.id,
        specId: specRow.id,
      },
    );
    expect(
      (await call(tokens.access_token, 'project_status', { project: 'cafe' })).content[0]!.text,
    ).toContain('ready to review');
    const yes = await call(tokens.access_token, 'decide', {
      project: 'cafe',
      spec: '1',
      answer: 'yes',
    });
    expect(yes.content[0]!.text).toContain('on staging');
    const decision = await db.query(
      "select source from decisions d join specs s on s.id = d.spec_id where s.id = $1 and d.gate = 'review'",
      [specRow.id],
    );
    expect(decision.rows).toEqual([{ source: 'assistant' }]);
    // Another account sees nothing of it.
    const dee = await person('dee');
    const other = await connect(dee.cookie);
    expect((await call(other.tokens.access_token, 'list_projects', {})).content[0]!.text).toMatch(
      /No project of their own yet/,
    );
    const denied = await call(other.tokens.access_token, 'project_status', { project: 'cafe' });
    expect(denied).toMatchObject({ isError: true });
    expect(denied.content[0]!.text).toContain('project_not_found');
  });

  it('answers a « yes » before a slow start, once, and tells each refusal (060: C5, C7, C8)', async () => {
    const eve = await person('eve', 'slow');
    const { tokens } = await connect(eve.cookie);
    const spec = {
      project: 'slow',
      request: 'A contact page',
      criteria: ['The page opens', 'It reads on a phone'],
      tasks: ['Write the page'],
    };
    await call(tokens.access_token, 'propose_spec', spec);
    let open = () => {};
    opening = new Promise((r) => (open = r));
    const before = works.size;
    const yes = { project: 'slow', spec: '1', answer: 'yes' };
    const kept = await call(tokens.access_token, 'decide', yes);
    expect(kept.isError).toBeUndefined();
    expect(kept.content[0]!.text).toContain("The person's word is kept");
    expect(kept.structuredContent).toEqual({
      decided: { number: '001', state: 'in_progress', gate: null },
    });
    refused.length = 0;
    const again = await call(tokens.access_token, 'decide', yes);
    expect(again.content[0]!.text).toBe('Pono refused: decision_not_allowed.');
    expect(refused).toEqual(['decide decision_not_allowed']);
    open();
    opening = null;
    await expect.poll(() => works.size).toBe(before + 1);
  });

  it('frames with methods: base and own ones, saved after a check (015: C4, C5)', async () => {
    const io = await person('io');
    const { tokens } = await connect(io.cookie);
    const list = (await call(tokens.access_token, 'frame_project', {})).content[0]!.text!;
    expect(list).toContain('- shop: Online shop.');
    expect(list).toContain('save_method');
    const shop = (await call(tokens.access_token, 'frame_project', { method: 'shop' })).content[0]!
      .text!;
    expect(shop).toContain('Questions (only those the idea leaves open):');
    expect(shop).toContain('  1. The catalogue:');
    expect(shop).toContain('Requirements the agent will follow:');
    expect(shop).toContain('call start_project with name, idea, method, level, brief and phases');

    const refused = (
      await call(tokens.access_token, 'save_method', {
        method: {
          version: 1,
          id: 'io-way',
          label: 'Io',
          questions: ['1', '2', '3', '4', '5', '6'],
        },
      })
    ).content[0]!.text!;
    expect(refused).toBe(
      'Nothing was kept: the method has problems to fix.\n- field questions: five questions at most',
    );
    const kept = (
      await call(tokens.access_token, 'save_method', {
        method: {
          version: 1,
          id: 'io-way',
          label: 'Io way',
          when: 'My way.',
          questions: ['Which client?'],
          phases: [{ title: 'Mockup', specs: ['Mockup page'] }],
          requirements: ['A mockup is approved before code.'],
        },
      })
    ).content[0]!.text!;
    expect(kept).toBe(
      "Method « Io way » (io-way) kept in the person's library: 1 question(s), 1 phase(s), 1 requirement(s). Use it with start_project (method: io-way).",
    );
    expect((await call(tokens.access_token, 'frame_project', {})).content[0]!.text).toContain(
      "- io-way: Io way (the person's own). My way.",
    );
    const other = await person('ivo');
    const { tokens: theirs } = await connect(other.cookie);
    expect((await call(theirs.access_token, 'frame_project', {})).content[0]!.text).not.toContain(
      'io-way',
    );
  });

  it('answers with the latest capture as an image, and does not wait without a live work (C5)', async () => {
    const eve = await person('eve', 'garden');
    const { tokens } = await connect(eve.cookie);
    const project = (await db.query("select id from projects where slug = 'garden'")).rows[0].id;
    const workRow = await db.query(
      "insert into works (project_id, account_id, agent, request, state) values ($1, $2, 'claude', 'Garden page', 'done') returning id",
      [project, eve.account.id],
    );
    await db.query(
      "insert into captures (work_id, account_id, key, mime, bytes) values ($1, $2, 'k1', 'image/jpeg', $3)",
      [workRow.rows[0].id, eve.account.id, Buffer.from('jpeg-bytes')],
    );
    const t0 = Date.now();
    const waited = await call(tokens.access_token, 'wait_progress', {
      project: 'garden',
      seconds: 30,
    });
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(waited.content[0]!.text).toContain('Work: done');
    expect(waited.content[1]).toEqual({
      type: 'image',
      data: Buffer.from('jpeg-bytes').toString('base64'),
      mimeType: 'image/jpeg',
    });
    const preview = await call(tokens.access_token, 'show_preview', { project: 'garden' });
    expect(preview.content[0]!.text).toContain('No live preview now');
    expect(preview.content[1]!.type).toBe('image');
  });

  it("adds the person's photos from the chat and says them in the status (018b: C2, C8)", async () => {
    const ivy = await person('ivy', 'shopfront');
    const { tokens } = await connect(ivy.cookie);
    const listed = (await (await mcp(tokens.access_token, 'tools/list')).json()) as {
      result: { tools: { name: string; _meta?: Record<string, unknown> }[] };
    };
    expect(listed.result.tools.find((t) => t.name === 'add_photo')?._meta).toEqual({
      'files/params': ['file'],
    });
    const added = await call(tokens.access_token, 'add_photo', {
      project: 'shopfront',
      file: { download_url: 'https://photos.example.org/shop.jpg', file_id: 'f1' },
      description: 'La vitrine',
    });
    expect(added.content[0]!.text).toBe(
      'Photo added to shopfront (1 of 24: La vitrine). The agent can put it in the site in the next work.',
    );
    const refused = await call(tokens.access_token, 'add_photo', {
      project: 'shopfront',
      url: 'http://10.0.0.1/x.jpg',
    });
    expect(refused.isError).toBe(true);
    expect(refused.content[0]!.text).toBe(
      `The photo was not added: Pono only takes images at a public https address. The person can also add it in the console: ${PUBLIC}/projects/shopfront#photos.`,
    );
    const none = await call(tokens.access_token, 'add_photo', { project: 'shopfront' });
    expect(none.content[0]!.text).toContain(`${PUBLIC}/projects/shopfront#photos`);
    const status = await call(tokens.access_token, 'project_status', { project: 'shopfront' });
    expect(status.content[0]!.text).toContain(
      `Photos: 1 of 24. The person adds them with add_photo, or in the console: ${PUBLIC}/projects/shopfront#photos.`,
    );
  });

  it('gives the data link and deletes the account from the chat, on the written login (031: C2, C3)', async () => {
    const lina = await person('kim', 'kim-shop');
    const { tokens } = await connect(lina.cookie);
    const data = await call(tokens.access_token, 'my_data', {});
    expect(data.content[0]!.text).toContain(`${PUBLIC}/v1/data/link-of-kim`);
    expect(data.content[0]!.text).toContain('once, within ten minutes');
    const gone = await call(tokens.access_token, 'delete_account', { confirm: 'kim' });
    expect(privacyAsked).toContainEqual({ login: 'kim', confirm: 'kim', repositories: false });
    expect(gone.content[0]!.text).toContain('The repositories stay');
  });

  it('reads and changes the autonomy of a project from the chat (035: C10)', async () => {
    const lou = await person('lou', 'bakery');
    const { tokens } = await connect(lou.cookie);
    const say = async (args: object) =>
      call(tokens.access_token, 'autonomy', { project: 'bakery', ...args });
    const first = (await say({})).content[0]!.text;
    expect(first).toContain('Pono proposes the next spec and waits for the yes');
    expect(first).not.toContain('Changed.');
    const changed = (
      await say({
        level: 'build',
        windows: [{ days: [6, 7], from: 20, to: 2 }],
        time_zone: 'Europe/Paris',
        weekly_minutes: 90,
        fallback: false,
      })
    ).content[0]!.text;
    expect(changed).toContain('Changed.');
    expect(changed).toContain('Windows (Europe/Paris): Sat Sun 20:00 to 02:00 the day after.');
    expect(changed).toContain('0 minutes of 90');
    expect(changed).toContain('waits for the same agent');
    expect(changed).toContain('Only the person’s « yes » reaches staging'.replace('’', "'"));
    const alone = (await say({ level: 'test' })).content[0]!.text;
    expect(alone).toContain('puts it on staging by itself when every check is good');
    expect(alone).toContain('nothing goes live without them');
    expect(alone).not.toContain('Only the person');
    const cut = (await say({ plan_dates: false, first_agent: 'codex' })).content[0]!.text;
    expect(cut).toContain('The dates of the plan start nothing');
    expect(cut).toContain('Goals and loops may propose');
    expect(cut).toContain('Codex starts');
    const both = (await say({ figures: false })).content[0]!.text;
    expect(both).toContain('The dates of the plan start nothing');
    expect(both).toContain('propose nothing: the person cut them');
    expect((await say({ weekly_minutes: 0 })).content[0]!.text).toContain('no budget');
    const wrong = await say({ level: 'merge' });
    expect(wrong.isError).toBe(true);
    const other = await person('max', 'garage-max');
    const theirs = await connect(other.cookie);
    expect(
      (await call(theirs.tokens.access_token, 'autonomy', { project: 'bakery' })).isError,
    ).toBe(true);
  });

  it('reads and sets the checks of a project from the chat (050: C2, C9, C10)', async () => {
    const lia = await person('lia', 'salon');
    const { tokens } = await connect(lia.cookie);
    const say = (args: object) =>
      call(tokens.access_token, 'engineering_steps', { project: 'salon', ...args });
    const first = (await say({})).content[0]!.text;
    expect(first).toContain('levels set by hand');
    expect(first).toContain('- safety: off');
    expect(first).not.toContain('Changed.');
    const site = (await say({ model: 'site' })).content[0]!.text;
    expect(site).toContain('Changed. salon: model site.');
    // A model, then what the person wants different.
    const own = (await say({ model: 'app', levels: { tests: 'warn' } })).content[0]!.text;
    expect(own).toMatch(/levels set by hand[^]*tests: warn[^]*look: block[^]*safety: block/);
    const wrong = await say({ levels: { tests: 'maybe' } });
    expect(wrong.isError).toBe(true);
    expect(wrong.content[0]!.text).toContain('off, warn or block');
    const other = await person('noa', 'garage-noa');
    const theirs = await connect(other.cookie);
    expect(
      (await call(theirs.tokens.access_token, 'engineering_steps', { project: 'salon' })).isError,
    ).toBe(true);
  });

  it('tries the load of the test release from the chat (051: C2, C9, C10)', async () => {
    const mia = await person('mia', 'gym');
    const { tokens } = await connect(mia.cookie);
    const say = async (args: object) =>
      (await call(tokens.access_token, 'load_check', { project: 'gym', ...args })).content[0]!.text;
    expect(await say({})).toMatch(
      /25 visitors at once wanted[^]*No test release yet[^]*Never tried/,
    );
    expect(await say({ run: true })).toContain('Not done: there is no test release yet');
    expect(await say({ visitors: 7 })).toContain('10, 25, 50 or 100');
    testAddress = 'https://test.gym.test';
    let arrive = () => {};
    visitorsWait = new Promise((r) => (arrive = r));
    expect(await say({ visitors: 50, run: true })).toMatch(/50 visitors[^]*trial is going on/);
    arrive();
    await expect
      .poll(() => say({}), { timeout: 5000 })
      .toMatch(/holds 100 or more visitors at once\. Pages: \/, \/menu/);
    const other = await person('ned', 'club');
    const theirs = await connect(other.cookie);
    expect(
      (await call(theirs.tokens.access_token, 'load_check', { project: 'gym', run: true })).isError,
    ).toBe(true);
  });

  it('gives a routine and a summary from the chat, on her projects only (036: C1, C7, C8)', async () => {
    const kim = await person('lina', 'library');
    const { tokens } = await connect(kim.cookie);
    const setup = await call(tokens.access_token, 'routine', {});
    expect(setup.content[0]!.text).toContain('« routine » with run: true');
    // No readable repository in this test: the run says so and prepares nothing.
    const run = (await call(tokens.access_token, 'routine', { run: true })).content[0]!.text;
    expect(run).toBe('library (library): nothing to do now: the plan could not be read.');
    const made = await call(tokens.access_token, 'propose_spec', {
      project: 'library',
      request: 'Opening hours',
      routine: true,
    });
    expect(made.content[0]!.text).toContain("prepared by the person's routine");
    expect(made.content[0]!.text).toContain('never answer « yes » here');
    const again = await call(tokens.access_token, 'propose_spec', {
      project: 'library',
      request: 'Another',
      routine: true,
    });
    expect(again.isError).toBe(true);
    const words = (await call(tokens.access_token, 'summary', {})).content[0]!.text;
    expect(words).toContain('Opening hours');
    expect(words).not.toContain('cafe');
    const wrong = await call(tokens.access_token, 'summary', { days: [1] });
    expect(wrong.isError).toBe(true);
    const saved = await call(tokens.access_token, 'summary', {
      days: [1, 4],
      hour: 18,
      time_zone: 'Europe/Paris',
    });
    expect(saved.content[0]!.text).toContain('Saved');
    expect((await call(tokens.access_token, 'summary', { off: true })).content[0]!.text).toContain(
      'stopped',
    );
  });

  it('chooses an outside tool from the chat, by its name, never a key (045: C6, C7)', async () => {
    const dia = await person('dia', 'florist');
    const { tokens } = await connect(dia.cookie);
    const ask = async (args: Record<string, unknown>) => {
      const said = await call(tokens.access_token, 'choose_tool', {
        project: 'florist',
        category: 'audience',
        ...args,
      });
      expect(JSON.stringify(said)).not.toContain('key-of-dia');
      return { text: said.content[0]!.text!, refused: said.isError === true };
    };
    expect((await ask({})).text).toContain('No linked account can serve');
    await console_(dia.cookie, '/v1/tools', {
      kind: 'stats',
      key: 'key-of-dia',
      label: 'My figures',
    });
    expect((await ask({})).text).toContain('- My figures: Shop, Blog');
    const which = await ask({ account: 'my figures' });
    expect(which.refused).toBe(true);
    expect(which.text).toMatch(/say which place.*\n[^]*Shop, Blog/);
    expect((await ask({ account: 'Nobody' })).refused).toBe(true);
    expect((await ask({ account: 'my figures', category: 'email' })).refused).toBe(true);
    expect((await ask({ account: 'my figures', category: 'database' })).text).toContain('handover');
    const done = await ask({ account: 'my figures', place: 'blog' });
    expect(done.refused).toBe(false);
    expect(done.text).toContain('(used now)');
    const kept = await db.query('select place from project_tools where account_id = $1', [
      dia.account.id,
    ]);
    expect(kept.rows).toEqual([{ place: 'site/2' }]);
    // Someone else's project is not reached.
    const eli = await connect((await person('eli', 'garage')).cookie);
    const other = await call(eli.tokens.access_token, 'choose_tool', {
      project: 'florist',
      category: 'audience',
      remove: true,
    });
    expect(other.isError).toBe(true);
    expect((await ask({ remove: true })).refused).toBe(false);
    expect((await ask({ remove: true })).text).toContain('Not done');
  });

  it('reads and changes the default tools from the chat (046: C8)', async () => {
    const kim = await person('kim', 'bakery');
    const { tokens } = await connect(kim.cookie);
    const ask = async (args: Record<string, unknown>) => {
      const said = await call(tokens.access_token, 'choose_tool', args);
      return { text: said.content[0]!.text!, refused: said.isError === true };
    };
    expect((await ask({})).text).toContain('stack is empty');
    // By the tool's name, before its account is linked.
    expect((await ask({ category: 'audience', account: 'stats' })).text).toContain(
      'not linked yet',
    );
    await console_(kim.cookie, '/v1/tools', { kind: 'stats', key: 'key-of-kim', label: 'Mine' });
    expect((await ask({})).text).toContain('say where in the account');
    expect((await ask({ category: 'audience', account: 'mine', place: 'blog' })).text).toMatch(
      /Done\.\n[^]*\(Mine, Blog\)/,
    );
    expect((await ask({ category: 'audience', account: 'mine', place: 'moon' })).refused).toBe(
      true,
    );
    expect((await ask({ category: 'audience', account: 'Nobody' })).refused).toBe(true);
    // The project that exists did not move.
    expect((await ask({ project: 'bakery', category: 'audience' })).text).not.toContain('used now');
    expect((await ask({ category: 'audience', remove: true })).text).toContain('stack is empty');
  });

  it('opens a server to the agent and answers its requests from the chat (048: C10)', async () => {
    const noa = await person('noa', 'pottery');
    const { tokens } = await connect(noa.cookie);
    const ask = async (name: string, args: Record<string, unknown> = {}) => {
      const said = await call(tokens.access_token, name, { project: 'pottery', ...args });
      expect(JSON.stringify(said)).not.toContain('key-of-noa');
      return { text: said.content[0]!.text!, refused: said.isError === true };
    };
    await console_(noa.cookie, '/v1/tools', {
      kind: 'any',
      address: 'https://mcp.tickets.example',
      key: 'key-of-noa',
    });
    expect((await ask('project_servers')).text).toContain('Connected, not open here: Tickets.');
    expect((await ask('project_servers', { server: 'Nobody' })).refused).toBe(true);
    expect((await ask('project_servers', { server: 'tickets' })).text).toContain(
      'Tickets: read open (0), write ask (1), delete closed (1)',
    );
    const { rows } = await db.query<{ id: string }>(
      "select id from projects where slug = 'pottery'",
    );
    await callAgentTool(tools, rows[0]!.id, 'use_connected_tool', {
      server: 'Tickets',
      gesture: 'create_ticket',
      arguments: { title: 'Ovens' },
      why: 'The person asked',
    });
    expect((await ask('project_status')).text).toContain('1 request(s) of the agent wait');
    const seen = (await ask('project_servers')).text;
    expect(seen).toContain('The person asked\n  values: {"title":"Ovens"}');
    const request = /- ([0-9a-f-]{36}): /.exec(seen)![1]!;
    // The card (058): in her projects only, with the exact values.
    const card = async (cookie: string) => {
      const { tokens: own } = await connect(cookie);
      const said = await call(own.access_token, 'agent_requests', {});
      return said.structuredContent!.asks;
    };
    expect(await card(noa.cookie)).toMatchObject([
      { id: request, server: 'Tickets', values: [{ name: 'title', value: 'Ovens' }], long: false },
    ]);
    expect(await card((await person('pia')).cookie)).toEqual([]);
    expect((await ask('answer_request', { request })).refused).toBe(true);
    const said = await call(tokens.access_token, 'answer_request', {
      project: 'pottery',
      request,
      yes: true,
    });
    expect(said.content[0]!.text).toContain('ticket 7');
    expect(said).toMatchObject({ structuredContent: { state: 'done' } });
    expect(gestures.filter((g) => g.includes('Ovens'))).toHaveLength(1);
    expect((await ask('answer_request', { request, yes: true })).refused).toBe(true);
    expect(gestures).toEqual(['create_ticket {"title":"Ovens"}']);

    const apart = { server: 'Tickets', gesture: 'create_ticket', level: 'open' };
    expect((await ask('project_servers', apart)).text).toContain('Set apart: create_ticket open');
    expect((await ask('project_servers', { ...apart, gesture: 'nope' })).refused).toBe(true);
    expect((await ask('project_servers', { ...apart, level: 'same' })).text).not.toContain('apart');
    expect((await ask('project_servers', { server: 'Tickets', write: 'maybe' })).refused).toBe(
      true,
    );
    expect((await ask('project_servers', { server: 'Tickets', close: true })).text).toContain(
      'No server is open here',
    );
  });

  it('lists and asks for the secrets of the application from the chat, never a value (021: C7)', async () => {
    const jo = await person('jo', 'workshop');
    const { tokens } = await connect(jo.cookie);
    const asked = await call(tokens.access_token, 'project_secrets', {
      project: 'workshop',
      name: 'MAIL_API_KEY',
      reason: 'Pour envoyer les demandes du formulaire',
      service: 'api.mail.example',
    });
    expect(asked.content[0]!.text).toBe(
      `Asked for MAIL_API_KEY (development). The person pastes it here, never in the chat: ${PUBLIC}/projects/workshop#secrets. The agent gets it at its next start, or at once if it is working.`,
    );
    const status = await call(tokens.access_token, 'project_status', { project: 'workshop' });
    expect(status.content[0]!.text).toContain(
      'Secrets asked, waiting for the person: MAIL_API_KEY.',
    );
    const refused = await call(tokens.access_token, 'project_secrets', {
      project: 'workshop',
      name: 'PATH',
    });
    expect(refused.isError).toBe(true);
    await setSecret(secrets, jo.account, 'workshop', {
      name: 'MAIL_API_KEY',
      value: 'jo-secret-value-1',
      host: 'api.mail.example',
    });
    const listed = await call(tokens.access_token, 'project_secrets', { project: 'workshop' });
    expect(listed.content[0]!.text).toBe(
      `Secrets given (values never shown): MAIL_API_KEY (development, api.mail.example).\nThe person gives, replaces or removes them in the console: ${PUBLIC}/projects/workshop#secrets.`,
    );
    expect(JSON.stringify(listed)).not.toContain('jo-secret-value-1');
    const again = await call(tokens.access_token, 'project_secrets', {
      project: 'workshop',
      name: 'MAIL_API_KEY',
    });
    expect(again.content[0]!.text).toContain('MAIL_API_KEY is already given for workshop.');
  });

  it('keeps the last captures on the screens when the latest work showed none (013b, E8)', async () => {
    const gus = await person('gus', 'bread');
    const { tokens } = await connect(gus.cookie);
    const project = (await db.query("select id from projects where slug = 'bread'")).rows[0].id;
    const insertWork = async (minutesAgo: number) =>
      (
        await db.query(
          "insert into works (project_id, account_id, agent, request, state, created_at) values ($1, $2, 'claude', 'Bakery', 'done', now() - make_interval(mins => $3)) returning id",
          [project, gus.account.id, minutesAgo],
        )
      ).rows[0].id as string;
    const built = await insertWork(10);
    await db.query(
      'insert into work_events (work_id, account_id, seq, item) values ($1, $2, 1, \'{"kind": "step", "key": "k1", "text": "Home page visible"}\')',
      [built, gus.account.id],
    );
    await db.query(
      "insert into captures (work_id, account_id, key, mime, bytes) values ($1, $2, 'k1', 'image/jpeg', $3)",
      [built, gus.account.id, Buffer.from('jpeg-bytes')],
    );
    await insertWork(1); // a follow-up that only checked: no step
    const status = (
      (await (
        await mcp(tokens.access_token, 'tools/call', {
          name: 'project_status',
          arguments: { project: 'bread' },
        })
      ).json()) as { result: { structuredContent: { steps: { text: string; image: string }[] } } }
    ).result.structuredContent;
    expect(status.steps).toEqual([
      {
        text: 'Home page visible',
        image: `data:image/jpeg;base64,${Buffer.from('jpeg-bytes').toString('base64')}`,
      },
    ]);
  });

  it('serves its chat screens, safe and in both languages (012: C1, C2, C5)', async () => {
    const fay = await person('fay', 'flowers');
    const { tokens } = await connect(fay.cookie);
    const init = (await (
      await mcp(tokens.access_token, 'initialize', { protocolVersion: '2025-06-18' })
    ).json()) as {
      result: { capabilities: Record<string, unknown> };
    };
    expect(init.result.capabilities).toHaveProperty('resources');
    const listed = (await (await mcp(tokens.access_token, 'resources/list')).json()) as {
      result: { resources: { uri: string; mimeType: string }[] };
    };
    expect(listed.result.resources).toEqual([
      { uri: 'ui://pono/progress', name: 'Pono: work', mimeType: 'text/html;profile=mcp-app' },
      { uri: 'ui://pono/preview', name: 'Pono: preview', mimeType: 'text/html;profile=mcp-app' },
      { uri: 'ui://pono/board', name: 'Pono: all projects', mimeType: 'text/html;profile=mcp-app' },
      {
        uri: 'ui://pono/requests',
        name: 'Pono: requests of the agent',
        mimeType: 'text/html;profile=mcp-app',
      },
      { uri: 'ui://pono/goal', name: 'Pono: goal', mimeType: 'text/html;profile=mcp-app' },
    ]);
    for (const { uri } of listed.result.resources) {
      const read = (await (await mcp(tokens.access_token, 'resources/read', { uri })).json()) as {
        result: {
          contents: {
            text: string;
            _meta: { ui: { csp: { frameDomains: string[]; resourceDomains: string[] } } };
          }[];
        };
      };
      const html = read.result.contents[0]!.text;
      expect(html).toContain('ui/initialize');
      // The screen's script compiles as it is served (a broken escape once left a screen blank).
      const script = /<script>([\s\S]*)<\/script>/.exec(html)![1]!;
      expect(() => new Script(script)).not.toThrow();
      // Names a page may not declare: such a card stays blank in a browser, not in Node (058).
      expect(script).not.toMatch(/^(const|let|class) (top|window|document|location)\b/m);
      expect(script).toContain('replace(/\\*\\*|');
      expect(html).toContain('Oui, je garde');
      expect(html).toContain('Yes, keep it');
      // Nothing from outside, no token.
      expect(html).not.toMatch(/<(script|link|img)[^>]+(src|href)="https?:/);
      expect(html).not.toMatch(/pono-at-|pono-pass-|pono-rt-/);
      expect(read.result.contents[0]!._meta.ui.csp.resourceDomains).toEqual([]);
      // No frame at all: the preview opens in a new tab (013b C6).
      expect(read.result.contents[0]!._meta.ui.csp.frameDomains).toEqual([]);
      expect(html).not.toContain('iframe');
    }
    const tools = (await (await mcp(tokens.access_token, 'tools/list')).json()) as {
      result: { tools: { name: string; _meta?: { ui?: { resourceUri: string } } }[] };
    };
    const screens = Object.fromEntries(
      tools.result.tools
        .filter((x) => x._meta?.ui?.resourceUri)
        .map((x) => [x.name, x._meta!.ui!.resourceUri]),
    );
    expect(screens).toEqual({
      board: 'ui://pono/board',
      agent_requests: 'ui://pono/requests',
      goals: 'ui://pono/goal',
      project_status: 'ui://pono/progress',
      propose_spec: 'ui://pono/progress',
      wait_progress: 'ui://pono/progress',
      show_preview: 'ui://pono/preview',
    });
    // The tool gives the screen its data.
    const status = (
      (await (
        await mcp(tokens.access_token, 'tools/call', {
          name: 'project_status',
          arguments: { project: 'flowers' },
        })
      ).json()) as { result: { structuredContent: Record<string, unknown> } }
    ).result;
    expect(status.structuredContent).toMatchObject({
      screen: 'progress',
      project: { name: 'flowers', slug: 'flowers' },
      spec: null,
      steps: [],
    });
  });
});
