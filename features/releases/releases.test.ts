import { randomBytes } from 'node:crypto';
import { Hono } from 'hono';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import type { ProjectReleasesResponse } from '@pono/contracts';
import {
  createDatabase,
  createVault,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  withSystem,
  type Database,
} from '@pono/platform';
import { databaseContext, PROJECTS_MIGRATIONS } from '@pono/projects';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import { TOOLS_MIGRATIONS, type DeployState, type SiteHost } from '@pono/tools';
import { WORK_MIGRATIONS } from '@pono/work';
import { SPECS_MIGRATIONS } from '@pono/specs';
import { cleanDetail, missingFor, nextLook, siteAddress, siteName } from './domain.ts';
import {
  callReleaseTool,
  failedReleases,
  forgetReleases,
  hostingNoticeRoutes,
  RELEASES_MIGRATIONS,
  releasesRoutes,
  resumeReleases,
  siteExists,
  specAccepted,
  type ReleasesDeps,
} from './index.ts';

describe('the rules of a release (025)', () => {
  it('keeps no value of the project in what the host says (C7)', () => {
    const said = cleanDetail(
      'npm ERR sk_live_123456 at postgres://u:p@host/db \u001b[31mred\u001b[0m',
      ['sk_live_123456', 'abc'],
    );
    expect(said).toBe('npm ERR ••• at postgres://••• red');
    expect(cleanDetail('x'.repeat(5000), [])).toHaveLength(2001);
    expect(cleanDetail(null, [])).toBeNull();
  });
  it('opens public https addresses only, and names a site simply', () => {
    expect(siteAddress('https://a.example/x')).toBe('https://a.example');
    for (const bad of ['http://a.example', 'https://u:p@a.example', 'a.example'])
      expect(siteAddress(bad), bad).toBeNull();
    expect(siteName('a-very-long-name-that-goes-on-and-on-and-on', 'staging', 'abc123')).toMatch(
      /^pono-[a-z0-9-]{1,32}[a-z0-9]?-test-abc123$/,
    );
    expect(missingFor(['a', 'b'], ['b', 'c'])).toEqual(['a']);
    // A host that calls back is asked rarely.
    expect(nextLook(0, true)).toBeGreaterThan(nextLook(0, false));
  });
});

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const PUBLIC = 'https://console.example';

describe.skipIf(!adminUrl)('the test release on Postgres (025)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  let deps: ReleasesDeps;
  const vault = createVault(randomBytes(32).toString('base64'));

  /** A host in memory: what was made there, and what it answers next. */
  let made: { keys: string[]; sites: string[]; variables: Record<string, string>; gone: string[] };
  let deploys: Map<string, DeployState>;
  let breaks: 'create' | 'variables' | null;
  let callsBack: boolean;
  let paths: string[];
  let codeKeys: string[];
  let page: () => number;
  let asks: { title: string; request: string }[];
  let failures: string[];
  let pauses: (() => void)[];
  let hosted: boolean;
  let agentReads: boolean;
  let queries: number;

  const sites: SiteHost = {
    needs: ['Dockerfile'],
    key: async () => {
      made.keys.push(`k${made.keys.length + 1}`);
      return { id: made.keys.at(-1)!, publicKey: 'ssh-rsa AAAA' };
    },
    create: async (_access, input) => {
      if (breaks === 'create')
        throw Object.assign(new Error('down'), { code: 'tool_unreachable', status: 500 });
      made.sites.push(input.name);
      return { id: `s${made.sites.length}`, address: 'https://test.example' };
    },
    variables: async (_access, _id, values, gone) => {
      if (breaks === 'variables')
        throw Object.assign(new Error('refused'), { code: 'tool_key_refused', status: 401 });
      made.variables = { ...made.variables, ...values };
      for (const name of gone) delete made.variables[name];
      made.gone.push(...gone);
    },
    deploy: async () => {
      const id = `d${deploys.size + 1}`;
      deploys.set(id, { state: 'building', commit: null, reason: null });
      return id;
    },
    state: async (_access, _id, deploy) => deploys.get(deploy)!,
    log: async () => 'listening, key dev-secret-value',
    remove: async (_access, { id, keyId }) => {
      if (breaks) throw Object.assign(new Error('down'), { code: 'tool_unreachable' });
      if (id) made.sites = [];
      if (keyId) made.keys = [];
    },
  };

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      PROJECTS_MIGRATIONS,
      WORK_MIGRATIONS,
      SPECS_MIGRATIONS,
      TOOLS_MIGRATIONS,
      RELEASES_MIGRATIONS,
    ]);
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });
  beforeEach(() => {
    made = { keys: [], sites: [], variables: {}, gone: [] };
    deploys = new Map();
    breaks = null;
    callsBack = false;
    paths = ['Dockerfile', 'package.json'];
    codeKeys = [];
    page = () => 200;
    asks = [];
    failures = [];
    pauses = [];
    hosted = true;
    agentReads = true;
    queries = 0;
    deps = {
      db,
      vault,
      publicUrl: PUBLIC,
      hosting: {
        of: async (projectId) => {
          if (!hosted) return null;
          const tool = await withSystem(db, async (c) => {
            const found = await c.query<{ id: string }>(
              `select t.id from tool_accounts t join projects p on p.account_id = t.account_id
               where p.id = $1`,
              [projectId],
            );
            return found.rows[0]!.id;
          });
          return {
            toolId: tool,
            kind: 'box',
            name: 'Box',
            label: 'My box',
            place: 'p1',
            placeName: 'Main',
            agentReads,
            access: { key: 'host-key-value', address: null },
            sites: callsBack
              ? {
                  ...sites,
                  notices: {
                    ask: async (_a, _id, to) => void (made.variables.__secret = to.secret),
                    genuine: (_body, headers, secret) => headers.get('x-sign') === secret,
                  },
                }
              : sites,
          };
        },
      },
      code: {
        paths: async () => paths,
        source: (path) => ({ provider: 'code', path, ssh: `git@code.example:${path}.git` }),
        addReadKey: async () => {
          codeKeys.push('c1');
          return 'c1';
        },
        removeReadKey: async () => void (codeKeys = []),
      },
      secrets: async () => ({ MAIL_API_KEY: 'dev-secret-value' }),
      ask: async (person, slug, input) => {
        asks.push(input);
        return { id: await spec(person.id, slug, `9${asks.length}0`, 'in_progress') };
      },
      visit: async () => page(),
      capture: async () => ({ bytes: Buffer.from('image'), mime: 'image/webp' }),
      onFailed: async ({ releaseId }) => void failures.push(releaseId),
      // Time stands still until the test lets it go.
      pause: () => new Promise<void>((resolve) => void pauses.push(resolve)),
    };
    app = new Hono();
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    app.route('/', releasesRoutes({ deps, publicUrl: PUBLIC }));
    app.route('/', hostingNoticeRoutes({ deps }));
  });

  async function spec(accountId: string, slug: string, number: string, state = 'on_staging') {
    return withSystem(db, async (c) => {
      const made = await c.query<{ id: string }>(
        `insert into specs (project_id, account_id, number, branch, title, request, agent, state, position)
         select id, $1, $3, $3 || '-x', 'Spec ' || $3, 'x', 'claude', $4, 1 from projects
         where account_id = $1 and slug = $2 returning id`,
        [accountId, slug, number, state],
      );
      return made.rows[0]!.id;
    });
  }

  async function person() {
    const login = `p${randomBytes(4).toString('hex')}`;
    const { token, account } = await signIn(
      db,
      { provider: 'fake', subject: login, login, name: null, email: null },
      { adminLogins: [] },
    );
    const project = await withSystem(db, async (c) => {
      await c.query(`update accounts set terms_version = '2026-12-17' where id = $1`, [account.id]);
      const { rows } = await c.query<{ id: string }>(
        `insert into projects (account_id, slug, name, state) values ($1, 'shop', 'Shop', 'ready') returning id`,
        [account.id],
      );
      const id = rows[0]!.id;
      await c.query(
        `insert into project_resources (project_id, account_id, step, external_id, sealed) values
           ($1, $2, 'repository', $3, null), ($1, $2, 'database_staging', 'db1', $4),
           ($1, $2, 'database_production', 'db2', $5)`,
        [
          id,
          account.id,
          `${login}/shop`,
          vault.seal('postgres://staging', databaseContext(id, 'database_staging')),
          vault.seal('postgres://production', databaseContext(id, 'database_production')),
        ],
      );
      await c.query(
        `insert into tool_accounts (account_id, kind, category, label, sealed, identity)
         values ($1, 'box', 'hosting', 'My box', 'x', 'me')`,
        [account.id],
      );
      return id;
    });
    const call = async (method: string, path = '', body?: unknown, as = token) => {
      const r = await app.request(`${PUBLIC}/v1/projects/shop/releases${path}`, {
        method,
        headers: {
          cookie: `pono_session=${as}`,
          origin: PUBLIC,
          'content-type': 'application/json',
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const text = await r.text();
      return { status: r.status, body: text ? JSON.parse(text) : null };
    };
    const read = async () => (await call('GET')).body as ProjectReleasesResponse;
    return { account, project, call, read };
  }
  type Someone = Awaited<ReturnType<typeof person>>;

  /** Lets the follower look at the host, until the last release is in this state. */
  async function until(who: Someone, state: string) {
    for (let i = 0; i < 200; i += 1) {
      const last = (await who.read()).releases[0];
      if (last?.state === state) return last;
      pauses.splice(0).forEach((go) => go());
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error(`never ${state}: ${JSON.stringify((await who.read()).releases[0])}`);
  }
  const finish = (state: DeployState['state'], reason: string | null = null, at = deploys.size) =>
    deploys.set(`d${at}`, { state, commit: 'abcdef1234', reason });

  it('makes the site, gives it staging only, and says live once a page answers (C1, C7)', async () => {
    const ana = await person();
    const first = await spec(ana.account.id, 'shop', '001');
    expect(await ana.read()).toMatchObject({
      hosting: { kind: 'box', label: 'My box', place: 'Main' },
      address: null,
      exists: false,
      missing: [],
      accepted: 1,
    });
    expect((await ana.call('POST')).status).toBe(202);
    await until(ana, 'building');
    expect((await ana.read()).address).toBeNull();
    finish('ready');
    // Built is not enough: the page must answer.
    let tries = 0;
    page = () => ((tries += 1) < 3 ? 503 : 200);
    const live = await until(ana, 'live');
    expect(tries).toBe(3);
    expect(live).toMatchObject({ commit: 'abcdef1234', image: true, specs: [{ id: first }] });
    expect(await ana.read()).toMatchObject({ address: 'https://test.example', pending: [] });
    expect(made.variables).toEqual({
      MAIL_API_KEY: 'dev-secret-value',
      DATABASE_URL: 'postgres://staging',
      APP_URL: 'https://test.example',
      APP_STAGE: 'staging',
    });
    const said = JSON.stringify([
      await ana.read(),
      await withSystem(db, async (c) => (await c.query('select * from journal')).rows),
    ]);
    for (const secret of ['host-key-value', 'dev-secret-value', 'postgres://', 'ssh-rsa'])
      expect(said, secret).not.toContain(secret);
    const image = await app.request(`${PUBLIC}/v1/projects/shop/releases/${live.id}/image`);
    expect(image.status).toBe(401);
  });

  it('follows every accepted spec, the newest wins (C2, C3)', async () => {
    const ana = await person();
    // Never released: an accepted spec publishes nothing by itself.
    await specAccepted(deps, ana.project);
    expect((await ana.read()).releases).toEqual([]);
    await ana.call('POST');
    await until(ana, 'building');
    finish('ready');
    await until(ana, 'live');
    const second = await spec(ana.account.id, 'shop', '002');
    expect((await ana.read()).pending).toMatchObject([{ id: second }]);
    await specAccepted(deps, ana.project);
    await until(ana, 'building');
    await specAccepted(deps, ana.project);
    await until(ana, 'building');
    expect((await ana.read()).releases.map((r) => r.state)).toEqual([
      'building',
      'replaced',
      'live',
    ]);
    // The end of the replaced one changes nothing.
    finish('failed', 'cancelled', deploys.size - 1);
    finish('ready');
    expect((await until(ana, 'live')).specs).toMatchObject([{ id: second }]);
    // Only the newest is online: the ones before say so.
    expect((await ana.read()).releases.map((r) => r.state)).toEqual([
      'live',
      'replaced',
      'replaced',
    ]);
    expect(await ana.read()).toMatchObject({ pending: [], address: 'https://test.example' });
    expect(made.sites).toHaveLength(1);
    expect(made.keys).toHaveLength(1);
  });

  it('says why it failed, keeps the address of the one before, and repairs once (C4, C7)', async () => {
    const ana = await person();
    await ana.call('POST');
    await until(ana, 'building');
    finish('ready');
    await until(ana, 'live');
    await ana.call('POST');
    await until(ana, 'building');
    finish('failed', 'build: dev-secret-value refused');
    const failed = await until(ana, 'failed');
    expect(failed).toMatchObject({ failure: 'release_build', detail: 'build: ••• refused' });
    expect((await ana.read()).address).toBe('https://test.example');
    expect(failures).toEqual([failed.id]);
    expect(await failedReleases(deps, ana.account.id)).toMatchObject([{ releaseId: failed.id }]);
    const fix = await ana.call('POST', '/fix', { locale: 'en' });
    expect(fix.status).toBe(201);
    expect((await ana.call('POST', '/fix')).body.spec).toBe(fix.body.spec);
    expect(asks).toHaveLength(1);
    expect(asks[0]!.request).toContain('> build: ••• refused');
    // In repair, it no longer waits for the person.
    expect(await failedReleases(deps, ana.account.id)).toEqual([]);
    // Built, but the page is broken.
    await ana.call('POST');
    await until(ana, 'building');
    finish('ready');
    page = () => 500;
    expect(await until(ana, 'failed')).toMatchObject({
      failure: 'release_no_answer',
      detail: 'HTTP 500',
    });
  });

  it('starts again after a failure without making anything twice (C5)', async () => {
    const ana = await person();
    breaks = 'create';
    await ana.call('POST');
    expect(await until(ana, 'failed')).toMatchObject({ failure: 'tool_unreachable' });
    breaks = 'variables';
    await ana.call('POST');
    expect(await until(ana, 'failed')).toMatchObject({ failure: 'tool_key_refused' });
    breaks = null;
    await ana.call('POST');
    await until(ana, 'building');
    expect([made.keys.length, codeKeys.length, made.sites.length]).toEqual([1, 1, 1]);
    // A variable that leaves the project leaves the host.
    finish('ready');
    await until(ana, 'live');
    deps.secrets = async () => ({});
    await ana.call('POST');
    await until(ana, 'building');
    expect(made.gone).toEqual(['MAIL_API_KEY']);
  });

  it('believes a signed notice only to read the state again (C8)', async () => {
    callsBack = true;
    const ana = await person();
    await ana.call('POST');
    await until(ana, 'building');
    const secret = made.variables.__secret!;
    const notice = (sign: string, project = ana.project) =>
      app.request(`${PUBLIC}/webhooks/hosting/${project}`, {
        method: 'POST',
        headers: { 'x-sign': sign },
        body: '{"state":"ready"}',
      });
    expect((await notice('wrong')).status).toBe(401);
    expect((await notice(secret, randomBytes(16).toString('hex'))).status).toBe(401);
    expect((await notice(secret, 'x')).status).toBe(401);
    // Genuine, but the host still builds: nothing moves.
    expect((await notice(secret)).status).toBe(200);
    await new Promise((r) => setTimeout(r, 50));
    expect((await ana.read()).releases[0]!.state).toBe('building');
    finish('ready');
    await Promise.all([notice(secret), notice(secret)]);
    await until(ana, 'live');
  });

  it('waits without touching the database (C9)', async () => {
    const ana = await person();
    await ana.call('POST');
    await until(ana, 'building');
    await new Promise((r) => setTimeout(r, 50));
    const connect = db.connect.bind(db);
    const query = db.query.bind(db);
    db.connect = ((...a: []) => ((queries += 1), connect(...a))) as typeof db.connect;
    db.query = ((...a: Parameters<typeof query>) => (
      (queries += 1),
      query(...a)
    )) as typeof db.query;
    try {
      for (let i = 0; i < 20; i += 1) {
        pauses.splice(0).forEach((go) => go());
        await new Promise((r) => setTimeout(r, 2));
      }
      expect(queries).toBe(0);
    } finally {
      db.connect = connect;
      db.query = query;
    }
    // Silent for thirty minutes: given up.
    expect(await until(ana, 'failed')).toMatchObject({ failure: 'release_timeout' });
  });

  it('asks once for the files the host needs (C10)', async () => {
    const ana = await person();
    paths = ['package.json'];
    expect((await ana.read()).missing).toEqual(['Dockerfile']);
    expect((await ana.call('POST')).body.error.code).toBe('release_not_prepared');
    const asked = await Promise.all([ana.call('POST', '/prepare'), ana.call('POST', '/prepare')]);
    expect(asks).toHaveLength(1);
    expect(asked[0]!.body.spec).toBe(asked[1]!.body.spec);
    expect((await ana.read()).prepareSpec).toBe(asked[0]!.body.spec);
    // Nothing is at the host: the person may still change it.
    expect(await siteExists(deps, ana.project)).toBe(false);
    paths = ['Dockerfile'];
    await withSystem(db, (c) => c.query(`update specs set state = 'on_staging'`));
    expect((await ana.call('POST', '/prepare')).body.error.code).toBe('release_prepared');
    expect((await ana.call('POST')).status).toBe(202);
    await until(ana, 'building');
  });

  it('takes the site down with both halves of its key, or says it could not (C11)', async () => {
    const ana = await person();
    expect((await ana.call('DELETE')).status).toBe(404);
    await ana.call('POST');
    await until(ana, 'building');
    expect(await siteExists(deps, ana.project)).toBe(true);
    breaks = 'create';
    expect((await ana.call('DELETE')).body.error.code).toBe('tool_unreachable');
    await expect(forgetReleases(deps, { projectId: ana.project })).rejects.toMatchObject({
      code: 'release_not_removed',
    });
    expect(await siteExists(deps, ana.project)).toBe(true);
    breaks = null;
    expect((await ana.call('DELETE')).status).toBe(204);
    expect([made.sites, made.keys, codeKeys]).toEqual([[], [], []]);
    expect(await ana.read()).toMatchObject({ exists: false, releases: [], address: null });
    // A project without a site is deleted freely.
    await forgetReleases(deps, { projectId: ana.project });
  });

  it('lets the agent read its own release, without a secret (C12)', async () => {
    const ana = await person();
    expect((await callReleaseTool(deps, ana.project)).text).toContain('no test release yet');
    await ana.call('POST');
    await until(ana, 'building');
    const said = await callReleaseTool(deps, ana.project);
    expect(said.text).toContain('Test release at Box: building');
    expect(said.text).toContain('listening, key •••');
    agentReads = false;
    expect(await callReleaseTool(deps, ana.project)).toMatchObject({ failed: true });
  });

  it('goes on after a restart, and shows nothing to someone else', async () => {
    const ana = await person();
    await ana.call('POST');
    await until(ana, 'building');
    // The process stops: its follower never wakes again.
    pauses = [];
    finish('ready');
    expect(await resumeReleases(deps)).toBeGreaterThan(0);
    await until(ana, 'live');
    const eve = await person();
    expect((await eve.read()).releases).toEqual([]);
    hosted = false;
    expect((await eve.call('POST')).body.error.code).toBe('release_no_hosting');
  });
});
