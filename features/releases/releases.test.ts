import { randomBytes } from 'node:crypto';
import { Hono } from 'hono';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import type { LiveReleasesResponse, ProjectReleasesResponse } from '@pono/contracts';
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
import {
  breakingMigrations,
  cleanDetail,
  cleanDomain,
  missingFor,
  namesOf,
  nextLook,
  readRecord,
  recordLabel,
  siteAddress,
  siteName,
} from './domain.ts';
import {
  callReleaseTool,
  goLive,
  failedReleases,
  onlineSince,
  forgetReleases,
  hostingNoticeRoutes,
  liveSites,
  lookAtDomains,
  RELEASES_MIGRATIONS,
  releasesRoutes,
  resumeDomains,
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
  it('knows the migrations the version online does not survive (026: C4)', () => {
    const at = (sql: string | null) => breakingMigrations([{ path: 'm', sql }]).length === 1;
    for (const bad of [
      'drop table t',
      'ALTER TABLE t DROP COLUMN v',
      'alter table t rename column a to b',
      'alter table t alter column a type int using a::int',
      'alter table t alter a set not null',
      'delete from t',
      null,
    ])
      expect(at(bad), String(bad)).toBe(true);
    for (const good of [
      'create table t (a text not null)',
      'alter table t add column v int',
      'create index on t (a) -- never drop table t',
    ])
      expect(at(good), good).toBe(false);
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

describe('the rules of a domain (029)', () => {
  it('understands an address typed in any way, and refuses the rest (C1)', () => {
    for (const typed of ['cafe.example', ' HTTPS://Cafe.Example/menu ', 'cafe.example.'])
      expect(cleanDomain(typed), typed).toBe('cafe.example');
    expect(cleanDomain('café.example')).toBe('xn--caf-dma.example');
    for (const bad of [
      '',
      'cafe',
      '10.0.0.1',
      'cafe example.com',
      'a@cafe.example',
      'cafe.example:81',
      '-cafe.example',
      'x'.repeat(301),
      null,
      12,
    ])
      expect(cleanDomain(bad), String(bad)).toBeNull();
  });
  it('asks for a whole domain and its www together, with the short names (C3)', () => {
    expect(namesOf('cafe.example', 'cafe.example')).toEqual(['cafe.example', 'www.cafe.example']);
    expect(namesOf('www.cafe.example', 'cafe.example')[0]).toBe('www.cafe.example');
    expect(namesOf('shop.cafe.example', 'cafe.example')).toEqual(['shop.cafe.example']);
    expect(recordLabel('cafe.example', 'cafe.example')).toBe('@');
    expect(recordLabel('a.shop.cafe.example', 'cafe.example')).toBe('a.shop');
  });
  it('says the state of each record, and what is there instead (C4)', () => {
    const none = { a: [], aaaa: [], cname: [] };
    const a = { type: 'A' as const, name: 'cafe.example', value: '192.0.2.1' };
    const c = { type: 'CNAME' as const, name: 'www.cafe.example', value: 'shop.host.example' };
    expect(readRecord(a, none, []).state).toBe('missing');
    expect(readRecord(a, { ...none, a: ['192.0.2.1'] }, []).state).toBe('ok');
    // One good address among others sends some visitors elsewhere.
    expect(readRecord(a, { ...none, a: ['192.0.2.1', '192.0.2.9'] }, [])).toMatchObject({
      state: 'wrong',
      seen: ['192.0.2.1', '192.0.2.9'],
    });
    expect(readRecord(a, { ...none, a: ['192.0.2.1'], aaaa: ['2001:db8::1'] }, [])).toMatchObject({
      state: 'extra',
      seen: ['2001:db8::1'],
    });
    expect(readRecord(c, { ...none, cname: ['shop.host.example'] }, []).state).toBe('ok');
    expect(readRecord(c, { ...none, cname: ['old.example'] }, [])).toMatchObject({
      state: 'wrong',
      seen: ['old.example'],
    });
    // A manager that copies the name instead of pointing to it.
    expect(readRecord(c, { ...none, a: ['192.0.2.7'] }, ['192.0.2.7', '192.0.2.8']).state).toBe(
      'ok',
    );
    // A relay hides where it leads: said as it is read.
    expect(readRecord(c, { ...none, a: ['198.51.100.1'] }, ['192.0.2.7']).state).toBe('wrong');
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
  /** The production side: the repository, the database copies, what each site was given. */
  let compared: string | null;
  let ahead: Awaited<ReturnType<ReleasesDeps['code']['ahead']>>;
  let story: string[];
  let copies: 'ok' | 'full';
  let given: Record<string, string>;
  let perSite: Record<string, Record<string, string>>;
  /** The person's domain: what the DNS says, and what the host was told. */
  let dns: Record<string, { a?: string[]; aaaa?: string[]; cname?: string[] }>;
  let told: string[];
  let refusesDomain: string | null;
  let certificate: () => boolean;
  let wakes: Date[];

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
      const live = input.repository.branch === 'main';
      return {
        id: `s${made.sites.length}`,
        address: live ? 'https://live.example' : 'https://test.example',
      };
    },
    variables: async (_access, id, values, gone) => {
      perSite[id] = { ...values };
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
    back: async (_access, _id, to) => {
      story.push(`back ${to.deploy}`);
      return to.deploy;
    },
    state: async (_access, _id, deploy) => deploys.get(deploy)!,
    log: async () => 'listening, key dev-secret-value',
    domains: {
      records: async (_access, _id, { names, zone }) =>
        names.map((name) =>
          name === zone
            ? { type: 'A', name, value: '192.0.2.1' }
            : { type: 'CNAME', name, value: 'shop.host.example' },
        ),
      set: async (_access, id, { names }) => {
        told.push(`set ${id} ${names.join(' ')}`);
        if (refusesDomain) throw Object.assign(new Error('no'), { code: refusesDomain });
      },
      secure: async () => certificate(),
      clear: async (_access, id, { address }) => void told.push(`clear ${id} ${address}`),
    },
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
    ahead = {
      commit: 'abcdef1234',
      commits: 1,
      checks: 'success',
      failed: [],
      migrations: [],
      whole: true,
    };
    story = [];
    copies = 'ok';
    given = { MAIL_API_KEY: 'live-secret-value' };
    perSite = {};
    dns = {};
    told = [];
    refusesDomain = null;
    certificate = () => true;
    wakes = [];
    deps = {
      dns: {
        zone: async (name) =>
          name.endsWith('.example') ? name.split('.').slice(-2).join('.') : null,
        servers: async () => ['ns1.manager.example'],
        read: async (name) => ({ a: [], aaaa: [], cname: [], ...dns[name] }),
      },
      wakeAt: (at) => void wakes.push(at),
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
        ahead: async (_repository, served) => {
          compared = served;
          return ahead;
        },
        promote: async (_repository, { commit }) => {
          story.push(`merge ${commit}`);
          return { commit: 'merged' };
        },
      },
      secrets: async (_account, _project, stage) =>
        stage === 'production' ? given : { MAIL_API_KEY: 'dev-secret-value' },
      databases: {
        take: async (id) => {
          if (copies === 'full')
            throw Object.assign(new Error('full'), { code: 'release_database_failed' });
          story.push(`copy ${id}`);
          return { id: `snap${story.length}`, at: new Date('2026-12-23T10:00:00Z') };
        },
        restore: async (id, snapshot) => {
          story.push(`restore ${id} ${snapshot}`);
          return { kept: 'old' };
        },
        forget: async (_id, kept) => void story.push(`forget ${kept}`),
        clear: async (id) => void story.push(`clear ${id}`),
      },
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
      await c.query(`update accounts set terms_version = '2026-12-29' where id = $1`, [account.id]);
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
        `insert into tool_accounts (account_id, kind, label, sealed, identity)
         values ($1, 'box', 'My box', 'x', 'me')`,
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

  it('asks no notice for an address the host cannot reach', async () => {
    callsBack = true;
    deps.publicUrl = 'http://localhost:3099';
    const ana = await person();
    await ana.call('POST');
    await until(ana, 'building');
    expect(made.variables.__secret).toBeUndefined();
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

  /* ---- going live (026) ---- */

  async function untilLive(who: Someone, state: string) {
    for (let i = 0; i < 200; i += 1) {
      const read = (await who.call('GET', '/live')).body as LiveReleasesResponse;
      if (read.releases[0]?.state === state) return read;
      pauses.splice(0).forEach((go) => go());
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error(`live never ${state}`);
  }
  const yes = { commit: 'abcdef1234', accept: [] as string[] };
  async function tested(who: Someone) {
    await who.call('POST');
    await until(who, 'building');
    finish('ready');
    await until(who, 'live');
  }
  async function live(who: Someone, body: object = yes) {
    const asked = await who.call('POST', '/live', body);
    expect(asked).toEqual({ status: 202, body: null });
    await untilLive(who, 'building');
    finish('ready');
    return untilLive(who, 'live');
  }

  it('goes live with the exact commit in test, its own database and secrets (026: C1, C5, C6)', async () => {
    const ana = await person();
    const first = await spec(ana.account.id, 'shop', '001');
    expect((await ana.call('GET', '/live/checks')).body.checks[0]).toMatchObject({
      state: 'blocks',
      reason: 'test_missing',
    });
    await tested(ana);
    // Accepted after the test release: not part of what goes live.
    await spec(ana.account.id, 'shop', '002');
    const read = await live(ana);
    expect(story).toEqual(['copy db2', 'merge abcdef1234']);
    expect(read).toMatchObject({
      address: 'https://live.example',
      previous: null,
      database: null,
      pending: [{ number: '002' }],
      releases: [{ specs: [{ id: first }], back: false }],
    });
    expect(perSite.s2).toEqual({
      MAIL_API_KEY: 'live-secret-value',
      DATABASE_URL: 'postgres://production',
      APP_URL: 'https://live.example',
      APP_STAGE: 'production',
    });
    expect(Object.values(perSite.s1!)).not.toContain('live-secret-value');
    expect(JSON.stringify(read)).not.toMatch(/secret-value|postgres:|host-key/);
    // The test release is where it was.
    expect((await ana.read()).address).toBe('https://test.example');
  });

  it('counts a production key changed since as something to put online (028b)', async () => {
    const ana = await person();
    await spec(ana.account.id, 'shop', '001');
    await tested(ana);
    await live(ana);
    const keys = async () => (await ana.call('GET', '/live/checks')).body.keys;
    let since: Date | null = null;
    deps.changedKeys = async (_account, _project, date) => {
      since = date;
      return [];
    };
    expect(await keys()).toEqual([]);
    expect(since).toBeInstanceOf(Date);
    deps.changedKeys = async () => ['ERRORS_DSN'];
    expect(await keys()).toEqual(['ERRORS_DSN']);
    // Removed since: the site still has it, until it goes live again.
    deps.secrets = async () => ({});
    expect(await keys()).toEqual(['ERRORS_DSN', 'MAIL_API_KEY']);
  });

  it('gives the reporting pass to the live site alone, and says when it is online or gone (028: C14)', async () => {
    const said: string[] = [];
    deps.watch = {
      variables: () => ({ PONO_SIGNALS_TOKEN: 'live-pass' }),
      online: async (site) => void said.push(`online ${site.address} ${site.specIds.length}`),
      gone: () => void said.push('gone'),
    };
    const ana = await person();
    await spec(ana.account.id, 'shop', '001');
    await tested(ana);
    expect(said).toEqual([]);
    await live(ana);
    expect(perSite.s1).not.toHaveProperty('PONO_SIGNALS_TOKEN');
    expect(perSite.s2).toMatchObject({ PONO_SIGNALS_TOKEN: 'live-pass' });
    expect(said).toEqual(['online https://live.example 1']);
    expect(await liveSites({ db })).toContainEqual({
      projectId: ana.project,
      accountId: ana.account.id,
      address: 'https://live.example',
    });
    expect((await ana.call('DELETE', '/live')).status).toBeLessThan(300);
    expect(said.at(-1)).toBe('gone');
    expect((await liveSites({ db })).map((s) => s.projectId)).not.toContain(ana.project);
  });

  it('refuses what is not ready, and asks before a risk (026: C2, C3, C4)', async () => {
    const ana = await person();
    await tested(ana);
    const no = async (code: string, body: object = yes) =>
      expect((await ana.call('POST', '/live', body)).body).toEqual({ error: { code } });
    ahead = { ...ahead, commit: 'newer' };
    await no('release_moved');
    await no('release_not_ready', { ...yes, commit: 'newer' });
    ahead = { ...ahead, commit: yes.commit, checks: 'failure', failed: ['checks'] };
    await no('release_not_ready');
    ahead = {
      ...ahead,
      checks: 'success',
      failed: [],
      migrations: [{ path: 'migrations/0002.sql', sql: 'alter table t drop column v;' }],
    };
    given = {};
    await no('release_confirm', { ...yes, accept: ['keys'] });
    // Counted by commit: a change pushed without a spec can go live too.
    expect((await ana.call('GET', '/live/checks')).body.changes).toBe(1);
    expect((await ana.call('GET', '/live/checks')).body.checks.slice(2)).toEqual([
      { id: 'keys', state: 'warns', reason: 'keys_missing', items: ['MAIL_API_KEY'] },
      {
        id: 'migrations',
        state: 'warns',
        reason: 'migrations_breaking',
        items: ['migrations/0002.sql'],
      },
    ]);
    expect(story).toEqual([]);
    await live(ana, { ...yes, accept: ['keys', 'migrations'] });
    const written = await withSystem(db, (c) =>
      c.query(
        `select data from journal where account_id = $1 and kind = 'release.started'
         and data->>'stage' = 'production'`,
        [ana.account.id],
      ),
    );
    expect(written.rows).toMatchObject([{ data: { accepted: ['keys', 'migrations'] } }]);
  });

  it('tells what the test release does not hold, and never blocks on it (051: C8)', async () => {
    const ana = await person();
    const lives: string[] = [];
    let load: { held: number; wanted: number } | null = null;
    deps.onLive = async ({ stage }) => void lives.push(stage);
    deps.load = async () => load;
    await tested(ana);
    // Told once the release is written as live: a moment later on a busy machine.
    await vi.waitFor(() => expect(lives).toEqual(['staging']));
    const read = async () =>
      (await ana.call('GET', '/live/checks')).body.checks.filter(
        (c: { id: string }) => c.id === 'load',
      );
    expect(await read()).toEqual([]);
    load = { held: 25, wanted: 25 };
    expect(await read()).toEqual([{ id: 'load', state: 'ok', reason: null, items: [] }]);
    load = { held: 5, wanted: 25 };
    expect(await read()).toEqual([
      { id: 'load', state: 'warns', reason: 'load_low', items: ['5', '25'] },
    ]);
    expect((await ana.call('POST', '/live', yes)).body).toEqual({
      error: { code: 'release_confirm' },
    });
    await live(ana, { ...yes, accept: ['load'] });
    // Told once the release is written as live: a moment later on a busy machine.
    await vi.waitFor(() => expect(lives).toEqual(['staging', 'production']));
  });

  it('says since when each spec is online, and keeps the first date (043: G4)', async () => {
    const ana = await person();
    const first = await spec(ana.account.id, 'shop', '001');
    expect((await onlineSince({ db }, ana.project, [first])).size).toBe(0);
    await tested(ana);
    // In test only: not online for everyone.
    expect((await onlineSince({ db }, ana.project, [first])).size).toBe(0);
    await live(ana);
    const since = (await onlineSince({ db }, ana.project, [first])).get(first);
    expect(since).toBeInstanceOf(Date);
    await spec(ana.account.id, 'shop', '002');
    await tested(ana);
    await live(ana);
    expect((await onlineSince({ db }, ana.project, [first])).get(first)).toEqual(since);
  });

  it('merges nothing when the database cannot be copied, nor twice after a stop (026: C5, C10)', async () => {
    const ana = await person();
    await tested(ana);
    copies = 'full';
    await ana.call('POST', '/live', yes);
    expect((await untilLive(ana, 'failed')).releases[0]).toMatchObject({
      failure: 'release_database_failed',
    });
    expect(story).toEqual([]);
    expect(await failedReleases({ db }, ana.account.id)).toHaveLength(1);
    copies = 'ok';
    breaks = 'create';
    await ana.call('POST', '/live', yes);
    await untilLive(ana, 'failed');
    expect(story).toEqual(['copy db2', 'merge abcdef1234']);
    // Pono stopped between the copy and the end: the same release goes on, without a second copy.
    breaks = null;
    await withSystem(db, (c) =>
      c.query(
        `update releases set state = 'starting', failure = null where id =
           (select id from releases where project_id = $1 and stage = 'production'
            order by created_at desc limit 1)`,
        [ana.project],
      ),
    );
    await resumeReleases(deps);
    await untilLive(ana, 'building');
    expect(story.filter((s) => s.startsWith('copy'))).toHaveLength(1);
  });

  it('goes back without touching the database, then puts it back on the written name (026: C7, C8)', async () => {
    const ana = await person();
    await tested(ana);
    const one = await live(ana);
    expect((await ana.call('POST', '/live/back')).body).toEqual({
      error: { code: 'release_no_earlier' },
    });
    ahead = { ...ahead, migrations: [{ path: 'migrations/2.sql', sql: 'drop table t;' }] };
    const two = await live(ana, { ...yes, accept: ['migrations'] });
    expect(two.previous).toMatchObject({ id: one.releases[0]!.id, needsDatabase: true });
    expect((await ana.call('POST', '/live/database', { name: 'Shop' })).body).toEqual({
      error: { code: 'release_no_copy' },
    });
    story = [];
    expect((await ana.call('POST', '/live/back')).status).toBe(202);
    const back = await untilLive(ana, 'live');
    expect(story).toEqual(['back d2']);
    expect(back).toMatchObject({
      previous: null,
      database: { at: '2026-12-23T10:00:00.000Z', needed: true },
      releases: [{ back: true }, { state: 'replaced' }, { state: 'replaced' }],
    });
    expect((await ana.call('POST', '/live/database', { name: 'shop' })).status).toBe(422);
    expect((await ana.call('POST', '/live/database', { name: 'Shop' })).status).toBe(204);
    expect(story[1]).toMatch(/^restore db2 snap/);
    const after = (await ana.call('GET', '/live')).body as LiveReleasesResponse;
    expect(after.database).toBeNull();
    expect(after.restoredAt).not.toBeNull();
    // Forward again: what the restoration replaced is let go, and going back means version one.
    story = [];
    ahead = { ...ahead, migrations: [] };
    const three = await live(ana);
    // Read against the version people saw, not the end of main.
    expect(compared).toBe(back.releases[0]!.commit);
    expect(story).toEqual(['copy db2', 'forget old', 'merge abcdef1234']);
    expect(three.previous).toMatchObject({ id: one.releases[0]!.id, needsDatabase: false });
  });

  it('keeps the version before when a build fails, and removes both sites (026: C9, C13)', async () => {
    const ana = await person();
    await tested(ana);
    await live(ana);
    await ana.call('POST', '/live', yes);
    await untilLive(ana, 'building');
    expect((await ana.call('POST', '/live', yes)).body).toEqual({
      error: { code: 'release_busy' },
    });
    finish('failed', 'boom live-secret-value');
    const failed = await untilLive(ana, 'failed');
    expect(failed).toMatchObject({ address: 'https://live.example' });
    expect(failed.releases[0]!.detail).toBe('boom •••');
    await ana.call('POST', '/live/fix', { locale: 'fr' });
    expect(asks[0]!.title).toBe('Corriger la mise en ligne');
    await forgetReleases(deps, { projectId: ana.project });
    expect(story.at(-1)).toBe('clear db2');
    expect(await siteExists({ db }, ana.project)).toBe(false);
  });

  /* ---- the person's own domain (029) ---- */

  const domainNow = async (who: Someone) =>
    ((await who.call('GET', '/live')).body as LiveReleasesResponse).domain;
  async function online() {
    const who = await person();
    await tested(who);
    await live(who);
    story = [];
    return who;
  }
  const settle = async () => {
    for (let i = 0; i < 10; i += 1) {
      pauses.splice(0).forEach((go) => go());
      await new Promise((r) => setTimeout(r, 5));
    }
  };
  const good = {
    'cafe.example': { a: ['192.0.2.1'] },
    'www.cafe.example': { cname: ['shop.host.example'] },
  };

  it('looks at nothing when no domain waits (029: C8)', async () => {
    const connect = db.connect.bind(db);
    db.connect = ((...a: []) => ((queries += 1), connect(...a))) as typeof db.connect;
    try {
      expect(await lookAtDomains(deps)).toBeNull();
      expect(queries).toBe(0);
    } finally {
      db.connect = connect;
    }
  });

  it('puts the domain in service by itself, once every record is right (029: C3, C5, C6, C7, C10)', async () => {
    const ana = await person();
    await tested(ana);
    const one = await live(ana);
    const two = await live(ana);
    story = [];
    expect(two).toMatchObject({ domains: true, domain: null });
    expect((await ana.call('POST', '/live/domain', { name: 'https://Cafe.example/' })).status).toBe(
      201,
    );
    expect(await domainNow(ana)).toMatchObject({
      name: 'cafe.example',
      state: 'waiting',
      managedBy: 'manager.example',
      watched: true,
      records: [
        { type: 'A', label: '@', value: '192.0.2.1', state: 'missing' },
        { type: 'CNAME', label: 'www', value: 'shop.host.example', state: 'missing' },
      ],
    });
    // On the hour, and not before.
    expect(wakes[0]!.getTime() % 3_600_000).toBe(0);
    dns = { 'cafe.example': good['cafe.example'] };
    expect((await ana.call('POST', '/live/domain/check')).status).toBe(204);
    expect((await domainNow(ana))!.records.map((r) => r.state)).toEqual(['ok', 'missing']);
    expect(told).toEqual([]);
    dns = good;
    let tries = 0;
    certificate = () => (tries += 1) > 2;
    expect(await lookAtDomains(deps)).toBeInstanceOf(Date);
    // Until the certificate is there, the site is the one people know.
    expect((await ana.call('GET', '/live')).body).toMatchObject({
      address: 'https://live.example',
      domain: { state: 'securing' },
    });
    const building = await untilLive(ana, 'building');
    expect(building.releases[0]).toMatchObject({ domain: 'cafe.example' });
    expect(building.domain!.state).toBe('securing');
    finish('ready');
    const read = await untilLive(ana, 'live');
    expect(read).toMatchObject({
      address: 'https://cafe.example',
      domain: { state: 'set', problem: null, watched: false },
      previous: { id: one.releases[0]!.id },
    });
    expect(told).toEqual(['set s2 cafe.example www.cafe.example']);
    expect(perSite.s2!.APP_URL).toBe('https://cafe.example');
    // Neither the code nor the database moved.
    expect(story).toEqual([]);
    expect(await lookAtDomains(deps)).toBeNull();
    // Going back means the version before, not the address before.
    expect((await ana.call('POST', '/live/back')).status).toBe(202);
    expect((await untilLive(ana, 'live')).address).toBe('https://cafe.example');
    expect(story).toEqual(['back d2']);
    // After going back, taking the domain away releases nothing: the branch is ahead.
    expect((await ana.call('DELETE', '/live/domain')).status).toBe(204);
    expect(told.at(-1)).toBe('clear s2 https://live.example');
    expect((await ana.call('GET', '/live')).body).toMatchObject({
      address: 'https://live.example',
      domain: null,
      releases: [{ state: 'live', back: true }, {}, {}, {}],
    });
    expect((await ana.call('POST', '/live/domain', { name: 'cafe.example' })).body).toEqual({
      error: { code: 'domain_after_back' },
    });
  });

  it('gives each refusal its own reason (029: C1, C2)', async () => {
    const ana = await person();
    const no = async (code: string, name: unknown, who = ana) =>
      expect((await who.call('POST', '/live/domain', { name })).body).toEqual({ error: { code } });
    await no('domain_no_site', 'refuse.example');
    await tested(ana);
    await live(ana);
    await no('domain_invalid', 'not a name');
    await no('domain_invalid', 'live.example');
    await no('domain_unknown', 'cafe.nowhere');
    expect((await ana.call('POST', '/live/domain', { name: 'refuse.example' })).status).toBe(201);
    await no('domain_exists', 'other.example');
    const ben = await online();
    await no('domain_used', 'refuse.example', ben);
    // Someone else neither reads nor changes it (C12).
    expect(await domainNow(ben)).toBeNull();
    expect((await ben.call('POST', '/live/domain/check')).status).toBe(404);
    expect((await ben.call('DELETE', '/live/domain')).status).toBe(404);
    expect((await ana.call('DELETE', '/live/domain')).status).toBe(204);
    // Never in service: the site was not released again.
    expect((await ana.call('GET', '/live')).body.releases).toHaveLength(1);
  });

  it('says what the host refuses and tries again later (029: C2, C5)', async () => {
    const ana = await online();
    dns = { 'shop.taken.example': { cname: ['shop.host.example'] } };
    refusesDomain = 'domain_taken';
    await ana.call('POST', '/live/domain', { name: 'shop.taken.example' });
    await settle();
    expect(await domainNow(ana)).toMatchObject({ state: 'waiting', problem: 'domain_taken' });
    refusesDomain = null;
    certificate = () => false;
    await lookAtDomains(deps);
    // The host is asked again and again in the background: its last answer is waited for.
    for (let i = 0; i < 60 && (await domainNow(ana))!.state === 'securing'; i += 1) await settle();
    expect(await domainNow(ana)).toMatchObject({ state: 'waiting', problem: 'domain_certificate' });
    expect((await ana.call('GET', '/live')).body.address).toBe('https://live.example');
    // The record is gone meanwhile: that is what is left to do.
    dns = {};
    await lookAtDomains(deps);
    expect(await domainNow(ana)).toMatchObject({ problem: null, records: [{ state: 'missing' }] });
    await ana.call('DELETE', '/live/domain');
  });

  it('stops looking after seven days, and goes on after a restart (029: C8, C9)', async () => {
    const ana = await online();
    await ana.call('POST', '/live/domain', { name: 'cafe.example' });
    const since = (days: number) =>
      withSystem(db, (c) =>
        c.query(
          `update release_domains set created_at = now() - make_interval(days => $2) where project_id = $1`,
          [ana.project, days],
        ),
      );
    await since(8);
    await resumeDomains(deps);
    expect((await domainNow(ana))!.watched).toBe(false);
    await since(1);
    // Pono stopped while the certificate was asked for.
    await withSystem(db, (c) =>
      c.query("update release_domains set state = 'securing' where project_id = $1", [ana.project]),
    );
    dns = good;
    expect(await resumeDomains(deps)).toBe(1);
    await untilLive(ana, 'building');
    finish('ready');
    expect((await untilLive(ana, 'live')).address).toBe('https://cafe.example');
    // Taken back: the same version, at the address of the host (C11).
    expect((await ana.call('DELETE', '/live/domain')).status).toBe(204);
    await untilLive(ana, 'building');
    finish('ready');
    expect(await untilLive(ana, 'live')).toMatchObject({
      address: 'https://live.example',
      domain: null,
    });
    expect(perSite.s2!.APP_URL).toBe('https://live.example');
    expect(story).toEqual([]);
    // Taking the site down takes its domain too.
    await ana.call('POST', '/live/domain', { name: 'cafe.example' });
    await settle();
    await untilLive(ana, 'building');
    finish('ready');
    await untilLive(ana, 'live');
    expect((await ana.call('DELETE', '/live')).status).toBe(204);
    expect(await domainNow(ana)).toBeNull();
  });

  it('is only for its owner (026: C11)', async () => {
    const [ana, ben] = [await person(), await person()];
    await tested(ana);
    await expect(goLive(deps, ben.account, 'shop', yes, 'assistant')).rejects.toMatchObject({
      code: 'release_not_ready',
    });
    expect(story).toEqual([]);
  });
});
