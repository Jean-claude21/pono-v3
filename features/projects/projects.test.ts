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
  databaseContext,
  HostError,
  PROJECTS_MIGRATIONS,
  projectsRoutes,
  type DatabaseHost,
  type ProjectsDeps,
  type RepositoryHost,
} from './index.ts';

type Sheet = { project: Record<string, unknown> };

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';

/** In-memory hosts that count their calls and fail once on demand. */
function fakeHosts() {
  const calls: string[] = [];
  const repos = new Set<string>(['ada/taken']);
  const fail = new Set<string>();
  const once = (what: string) => {
    calls.push(what);
    if (fail.delete(what)) throw new HostError('host_failed', `${what} failed`);
  };
  const repositories: RepositoryHost = {
    async create(_token, { name }) {
      once('create');
      if (repos.has(`ada/${name}`)) throw new HostError('repository_exists', 'taken');
      repos.add(`ada/${name}`);
      return { fullName: `ada/${name}`, url: `https://repos.test/ada/${name}` };
    },
    async seed() {
      once('seed');
    },
    async pipeline() {
      once('pipeline');
      return 'installed';
    },
    async branch() {
      once('branch');
    },
    async protect() {
      once('protect');
      return 'unavailable';
    },
  };
  let n = 0;
  const databases: DatabaseHost = {
    async create(name) {
      once(`database:${name.endsWith('-staging') ? 'staging' : 'production'}`);
      n += 1;
      return {
        id: `db-${n}`,
        connectionUri: `postgresql://u:secret-${n}@host/db`,
        region: 'eu-test',
      };
    },
    async delete() {},
  };
  return { calls, fail, repositories, databases };
}

describe.skipIf(!adminUrl)('projects on a real Postgres', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  const vault = createVault(randomBytes(32).toString('base64'));
  const hosts = fakeHosts();

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [PLATFORM_MIGRATIONS, ACCOUNTS_MIGRATIONS, PROJECTS_MIGRATIONS]);
    const deps: ProjectsDeps = {
      db,
      vault,
      repositories: hosts.repositories,
      databases: hosts.databases,
      repositoryToken: async () => 'token',
    };
    app = new Hono();
    app.route('/', projectsRoutes({ db, deps, publicUrl: PUBLIC }));
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
  });

  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  async function person(login: string, accept = true) {
    const { token, account } = await signIn(
      db,
      { provider: 'fake', subject: login, login, name: null, email: null },
      { adminLogins: [] },
    );
    if (accept)
      await db.query("update accounts set terms_version = '2026-12-17' where id = $1", [
        account.id,
      ]);
    return { cookie: `pono_session=${token}`, account };
  }

  const send = (cookie: string, method: string, path: string, body?: unknown) =>
    app.request(path, {
      method,
      headers: { cookie, 'content-type': 'application/json', origin: PUBLIC },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

  it('creates every resource, seals the database addresses, journals no secret (C2)', async () => {
    const ada = await person('ada');
    const res = await send(ada.cookie, 'POST', '/v1/projects', {
      name: 'Shop One',
      idea: 'Sell shoes',
    });
    expect(res.status).toBe(201);
    const text = await res.text();
    expect(text).not.toContain('secret-');
    const sheet = JSON.parse(text);
    expect(sheet.project).toMatchObject({ slug: 'shop-one', state: 'ready' });
    expect(sheet.steps.every((s: { done: boolean }) => s.done)).toBe(true);
    expect(sheet.steps.find((s: { step: string }) => s.step === 'repository').url).toBe(
      'https://repos.test/ada/shop-one',
    );
    expect(sheet.steps.find((s: { step: string }) => s.step === 'ci').detail).toBe('installed');
    expect(sheet.steps.find((s: { step: string }) => s.step === 'protection').detail).toBe(
      'unavailable',
    );
    const sealed = await db.query(
      'select step, sealed from project_resources where sealed is not null order by step',
    );
    expect(sealed.rows.map((r) => r.step)).toEqual(['database_production', 'database_staging']);
    const projectId = (await db.query('select id from projects')).rows[0].id;
    for (const row of sealed.rows) {
      expect(row.sealed).toMatch(/^v1:/);
      expect(vault.open(row.sealed, databaseContext(projectId, row.step))).toMatch(
        /^postgresql:\/\//,
      );
    }
    const journal = await db.query(
      "select kind, data::text from journal where kind like 'project.%' order by id",
    );
    expect(journal.rows.map((r) => r.kind)).toEqual(['project.created', 'project.ready']);
    expect(JSON.stringify(journal.rows)).not.toContain('secret-');
  });

  it('stops at a failed step and resumes without redoing anything (C3)', async () => {
    const ada = await person('ada');
    hosts.calls.length = 0;
    hosts.fail.add('database:staging');
    const failed = (await (
      await send(ada.cookie, 'POST', '/v1/projects', { name: 'Blog' })
    ).json()) as Sheet;
    expect(failed.project).toMatchObject({
      state: 'failed',
      failedStep: 'database_staging',
      failure: 'host_failed',
    });
    const resumed = (await (
      await send(ada.cookie, 'POST', '/v1/projects/blog/resume')
    ).json()) as Sheet;
    expect(resumed.project).toMatchObject({ state: 'ready', failedStep: null });
    expect(hosts.calls.filter((c) => c === 'create')).toHaveLength(1);
    expect(hosts.calls.filter((c) => c === 'database:production')).toHaveLength(1);
    expect(hosts.calls.filter((c) => c === 'database:staging')).toHaveLength(2);
    const kinds = (
      await db.query("select kind from journal where subject = 'blog' order by id")
    ).rows.map((r) => r.kind);
    expect(kinds).toEqual(['project.created', 'project.step_failed', 'project.ready']);
  });

  it('refuses a name taken at the repository host before creating anything (C4)', async () => {
    const ada = await person('ada');
    hosts.calls.length = 0;
    const res = await send(ada.cookie, 'POST', '/v1/projects', { name: 'Taken' });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: { code: 'repository_exists' } });
    expect(hosts.calls).toEqual(['create']);
    expect(
      (await db.query("select count(*)::int as n from projects where slug = 'taken'")).rows[0].n,
    ).toBe(0);
    expect((await send(ada.cookie, 'POST', '/v1/projects', { name: 'Shop one' })).status).toBe(409);
  });

  it('keeps each account to its own projects (C5)', async () => {
    const eve = await person('eve');
    expect(
      ((await (await send(eve.cookie, 'GET', '/v1/projects')).json()) as { projects: unknown[] })
        .projects,
    ).toEqual([]);
    expect((await send(eve.cookie, 'GET', '/v1/projects/shop-one')).status).toBe(404);
    const seen = await withAccount(db, eve.account.id, async (c) => {
      await c.query(`set local role ${test.restrictedRole}`);
      return [
        (await c.query('select * from projects')).rowCount,
        (await c.query('select * from project_resources')).rowCount,
      ];
    });
    expect(seen).toEqual([0, 0]);
  });

  it('guards access and input (C7)', async () => {
    expect((await app.request('/v1/projects')).status).toBe(401);
    const zoe = await person('zoe', false);
    expect((await send(zoe.cookie, 'GET', '/v1/projects')).status).toBe(403);
    const ada = await person('ada');
    expect((await send(ada.cookie, 'POST', '/v1/projects', { name: '!' })).status).toBe(400);
    const foreign = await app.request('/v1/projects', {
      method: 'POST',
      headers: {
        cookie: ada.cookie,
        'content-type': 'application/json',
        origin: 'https://evil.test',
      },
      body: JSON.stringify({ name: 'Evil' }),
    });
    expect(foreign.status).toBe(403);
    const unconfigured = new Hono();
    unconfigured.route('/', projectsRoutes({ db, deps: undefined, publicUrl: PUBLIC }));
    unconfigured.onError((error, c) =>
      c.json(toErrorBody(error).body, toErrorBody(error).status as 400),
    );
    const res = await unconfigured.request('/v1/projects', {
      method: 'POST',
      headers: { cookie: ada.cookie, 'content-type': 'application/json', origin: PUBLIC },
      body: JSON.stringify({ name: 'Later' }),
    });
    expect(res.status).toBe(503);
  });
});
