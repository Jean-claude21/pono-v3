import { randomBytes } from 'node:crypto';
import { METHODS_MIGRATIONS } from '@pono/methods';
import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import {
  createDatabase,
  AppError,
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
import { planLine, readPlan } from '@pono/plan';
import { readMethod } from '@pono/methods';

type Sheet = { project: Record<string, unknown> };

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';

/** In-memory hosts that count their calls and fail once on demand. */
function fakeHosts() {
  const calls: string[] = [];
  const seeded: { path: string; content: string }[][] = [];
  const repos = new Set<string>(['ada/taken']);
  /** Existing repositories an import can take: their files on `staging` after the branch step. */
  const existing: Record<string, { files: string[]; admin: boolean; main: boolean }> = {
    'ada/legacy': {
      files: ['README.md', 'src/index.js', 'ci/workflows/test.yml'],
      admin: true,
      main: false,
    },
    'ada/plain': { files: ['index.html', 'BRIEF.md'], admin: true, main: true },
    'ada/empty': { files: [], admin: true, main: false },
    'org/shared': { files: ['a.txt'], admin: false, main: true },
  };
  const added: { repo: string; branch: string; paths: string[] }[] = [];
  const removed: string[] = [];
  const dropped: string[] = [];
  const piped: { repo: string; branch: string | undefined }[] = [];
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
    async seed(_token, _repo, files) {
      seeded.push(files);
      once('seed');
    },
    async pipeline(_token, repo, branch) {
      piped.push({ repo, branch });
      once('pipeline');
      return 'installed';
    },
    async importable() {
      return Object.entries(existing)
        .filter(([, r]) => r.admin)
        .map(([fullName]) => ({
          fullName,
          description: `About ${fullName}`,
          private: true,
          url: `https://repos.test/${fullName}`,
        }));
    },
    async adopt(_token, fullName) {
      once('adopt');
      const repo = existing[fullName];
      if (!repo) throw new HostError('repository_not_found', 'none');
      if (!repo.admin) throw new HostError('repository_not_allowed', 'no admin');
      if (!repo.files.length) throw new HostError('repository_empty', 'empty');
      const mainCreated = !repo.main;
      repo.main = true;
      return {
        fullName,
        url: `https://repos.test/${fullName}`,
        description: `About ${fullName}`,
        mainCreated,
      };
    },
    async ownChecks(_token, fullName) {
      return (existing[fullName]?.files ?? []).some((f) => f.includes('workflows/'));
    },
    async paths(_token, fullName) {
      return existing[fullName]?.files ?? [];
    },
    async addFiles(_token, repo, branch, files) {
      once('addFiles');
      added.push({ repo, branch, paths: files.map((f) => f.path) });
    },
    async branch() {
      once('branch');
    },
    async remove(_token, fullName) {
      once('remove');
      removed.push(fullName);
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
    async delete(id) {
      once('database:delete');
      dropped.push(id);
    },
  };
  return { calls, fail, seeded, added, piped, removed, dropped, repositories, databases };
}

describe.skipIf(!adminUrl)('projects on a real Postgres', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  const vault = createVault(randomBytes(32).toString('base64'));
  const hosts = fakeHosts();
  /** What the work feature is told before a deletion; `refuse` plays a working agent. */
  const forgotten: { projectId: string; repository: string | null }[] = [];
  let refuse = false;

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      METHODS_MIGRATIONS,
      PROJECTS_MIGRATIONS,
    ]);
    const deps: ProjectsDeps = {
      db,
      vault,
      repositories: hosts.repositories,
      databases: hosts.databases,
      repositoryToken: async () => 'token',
      beforeDelete: async ({ projectId, repository }) => {
        if (refuse) throw new AppError('work_running', 409);
        forgotten.push({ projectId, repository });
      },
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
      await db.query("update accounts set terms_version = '2026-12-29' where id = $1", [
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

  it('writes the framed brief, the phases and the method; a resumed creation writes the same (015: C6, C8)', async () => {
    const eva = await person('eva');
    hosts.seeded.length = 0;
    hosts.fail.add('seed');
    const input = {
      name: 'Bread Shop',
      idea: 'Sell our bread online',
      method: 'shop',
      brief: { audience: 'Neighbours', uses: ['Order bread', 'Pick it up'], avoid: 'Delivery' },
    };
    const failed = (await (await send(eva.cookie, 'POST', '/v1/projects', input)).json()) as Sheet;
    expect(failed.project).toMatchObject({ state: 'failed', failedStep: 'seed' });
    await send(eva.cookie, 'POST', '/v1/projects/bread-shop/resume');
    expect(hosts.seeded).toHaveLength(2);
    expect(hosts.seeded[1]).toEqual(hosts.seeded[0]);
    const files = Object.fromEntries(hosts.seeded[1]!.map((f) => [f.path, f.content]));
    expect(files['brief.md']).toBe(
      '# Brief\n\n## Idea\n\nSell our bread online\n\n## Method\n\nOnline shop\n\n## For whom\n\nNeighbours\n\n## Main uses\n\n- Order bread\n- Pick it up\n\n## To avoid\n\nDelivery\n',
    );
    const plan = readPlan(files['.pono/plan.yaml']!);
    expect(plan.problems).toEqual([]);
    expect(planLine(plan.summary!)).toBe(
      'Plan: phase 1 of 3, « The catalogue » — 0/9 specs done — next: p1.1 « Product pages » (todo), p1.2 « Categories and search » (todo), p1.3 « Products managed by the owner » (todo)',
    );
    expect(files['.pono/method.yaml']).toContain('id: shop');
    expect(readMethod(files['.pono/method.yaml']!).problems).toEqual([]);
  });

  it('keeps the objective agreed and writes it in the repository, a mockup first, in French (072: C7, C8)', async () => {
    const lea = await person('lea');
    hosts.seeded.length = 0;
    const objective = {
      lang: 'fr',
      sheet: 'shop',
      goal: 'orders',
      target: 2,
      answers: [{ question: 'Combien de produits vends-tu ?', answer: 'Moins de 20' }],
      criteria: [{ text: 'Le prix se voit tout de suite', mine: true }],
    };
    const input = { name: 'Bijoux', idea: 'Ma boutique de bijoux', level: 'trial', objective };
    const answer = await send(lea.cookie, 'POST', '/v1/projects', input);
    expect(answer.status).toBe(201);
    expect(await answer.json()).toMatchObject({
      objective: { goal: 'orders', target: 2 },
      aim: { fr: 'Commandes pour 100 visites' },
    });
    const files = Object.fromEntries(hosts.seeded[0]!.map((f) => [f.path, f.content]));
    expect(files['.pono/objective.yaml']).toContain('measure: app:order_rate');
    expect(files['.pono/objective.yaml']).toContain('Le prix se voit tout de suite');
    const line = planLine(readPlan(files['.pono/plan.yaml']!).summary!);
    expect(line).toContain('phase 1 of 2, « La maquette »');
    expect(line).toContain('« Maquette à toucher » (todo)');
    expect(files['.pono/plan.yaml']).toContain('Panier et commande de démonstration');
    const unknown = { ...input, name: 'Autre', objective: { ...objective, sheet: 'nope' } };
    expect((await send(lea.cookie, 'POST', '/v1/projects', unknown)).status).toBe(400);
  });

  it('writes the phases of the level and what version 1 is for (061: C5)', async () => {
    const gus = await person('gus');
    const made = async (more: object) => {
      hosts.seeded.length = 0;
      const answer = await send(gus.cookie, 'POST', '/v1/projects', { idea: 'Bread', ...more });
      expect(answer.status).toBe(201);
      return Object.fromEntries(hosts.seeded[0]!.map((f) => [f.path, f.content]));
    };
    const phases = (files: Record<string, string>) =>
      readPlan(files['.pono/plan.yaml']!).summary!.phases;
    const trial = await made({ name: 'Try', method: 'shop', level: 'trial' });
    expect(phases(trial)).toBe(1);
    expect(trial['brief.md']).toContain('## What version 1 is for\n\nTrial:');
    expect(phases(await made({ name: 'All', method: 'shop', level: 'full' }))).toBe(6);
    const own = await made({
      name: 'Own',
      method: 'shop',
      level: 'full',
      phases: [{ title: 'Mine' }],
    });
    expect(phases(own)).toBe(1);
    // From the console: the level alone, the phases come with the assistant.
    const alone = await made({ name: 'Alone', level: 'launch' });
    expect(phases(alone)).toBe(0);
    expect(alone['brief.md']).toContain('Launch: real people use it.');
    const wrong = await send(gus.cookie, 'POST', '/v1/projects', { name: 'Bad', level: 'huge' });
    expect(wrong.status).toBe(400);
  });

  it('takes the phases the person agreed, refuses an unknown method, keeps the short brief without framing (015: C6, C7)', async () => {
    const fay = await person('fay');
    hosts.seeded.length = 0;
    const own = await send(fay.cookie, 'POST', '/v1/projects', {
      name: 'Club',
      idea: 'A chess club',
      phases: [{ title: 'Members', specs: ['Member list'] }],
    });
    expect(own.status).toBe(201);
    let files = Object.fromEntries(hosts.seeded[0]!.map((f) => [f.path, f.content]));
    expect(files['.pono/method.yaml']).toBeUndefined();
    expect(readPlan(files['.pono/plan.yaml']!).summary!.current!.title).toBe('Members');
    const unknown = await send(fay.cookie, 'POST', '/v1/projects', {
      name: 'Other',
      method: 'nope',
    });
    expect(unknown.status).toBe(404);
    expect(await unknown.json()).toEqual({ error: { code: 'method_not_found' } });
    hosts.seeded.length = 0;
    await send(fay.cookie, 'POST', '/v1/projects', { name: 'Plain', idea: 'Just an idea' });
    files = Object.fromEntries(hosts.seeded[0]!.map((f) => [f.path, f.content]));
    expect(files['brief.md']).toContain('## Scoping');
    expect(files['.pono/plan.yaml']).toContain('phases: []');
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

  it('lists the repositories one can import, without those already in Pono (022: C1)', async () => {
    const ada = await person('ada');
    const list = (await (await send(ada.cookie, 'GET', '/v1/projects/importable')).json()) as {
      repositories: { fullName: string }[];
    };
    expect(list.repositories.map((r) => r.fullName)).toEqual([
      'ada/legacy',
      'ada/plain',
      'ada/empty',
    ]);
  });

  it('imports a repository: main created, files only where missing on staging, own CI kept (022: C2–C5)', async () => {
    const ada = await person('ada');
    hosts.calls.length = 0;
    hosts.added.length = 0;
    hosts.piped.length = 0;
    hosts.fail.add('addFiles');
    const failed = (await (
      await send(ada.cookie, 'POST', '/v1/projects/import', { repository: 'legacy' })
    ).json()) as Sheet & { steps: { step: string; detail: string | null }[] };
    expect(failed.project).toMatchObject({
      slug: 'legacy',
      origin: 'imported',
      state: 'failed',
      failedStep: 'seed',
      idea: 'About ada/legacy',
    });
    expect(failed.steps.map((s) => s.step)).toEqual([
      'repository',
      'staging_branch',
      'seed',
      'ci',
      'protection',
      'database_production',
      'database_staging',
    ]);
    expect(failed.steps[0]!.detail).toBe('main_created');
    const resumed = (await (
      await send(ada.cookie, 'POST', '/v1/projects/legacy/resume')
    ).json()) as Sheet & { steps: { step: string; detail: string | null }[] };
    expect(resumed.project).toMatchObject({ state: 'ready' });
    expect(hosts.calls.filter((c) => c === 'adopt')).toHaveLength(1);
    expect(hosts.calls).not.toContain('create');
    expect(hosts.calls).not.toContain('seed');
    expect(hosts.added.at(-1)).toEqual({
      repo: 'ada/legacy',
      branch: 'staging',
      paths: ['brief.md', '.pono/plan.yaml', 'DECISIONS.md', 'LEARNINGS.md', 'AGENTS.md'],
    });
    expect(hosts.added.at(-1)!.paths).not.toContain('README.md');
    expect(hosts.added.at(-1)!.paths).toContain('brief.md');
    expect(resumed.steps.find((s) => s.step === 'ci')!.detail).toBe('existing');
    expect(hosts.piped).toEqual([]);
    const kinds = (
      await db.query("select kind from journal where subject = 'legacy' order by id")
    ).rows.map((r) => r.kind);
    expect(kinds).toEqual(['project.imported', 'project.step_failed', 'project.ready']);
  });

  it('never rewrites a file of the repository and installs the checks on staging when none exist (022: C4, C5)', async () => {
    const ada = await person('ada');
    hosts.added.length = 0;
    hosts.piped.length = 0;
    const res = await send(ada.cookie, 'POST', '/v1/projects/import', {
      repository: 'ada/plain',
      idea: 'A plain site',
    });
    expect(res.status).toBe(201);
    const sheet = (await res.json()) as Sheet & {
      steps: { step: string; detail: string | null }[];
    };
    expect(sheet.project).toMatchObject({ idea: 'A plain site', state: 'ready' });
    expect(sheet.steps[0]!.detail).toBeNull();
    expect(hosts.added[0]!.paths).not.toContain('brief.md');
    expect(hosts.added[0]!.paths).toContain('.pono/plan.yaml');
    expect(hosts.piped).toEqual([{ repo: 'ada/plain', branch: 'staging' }]);
    expect(sheet.steps.find((s) => s.step === 'ci')!.detail).toBe('installed');
  });

  it('refuses an unknown, foreign, empty or already imported repository and keeps nothing (022: C6)', async () => {
    const ada = await person('ada');
    const cases: [string, number, string][] = [
      ['ada/nowhere', 404, 'repository_not_found'],
      ['org/shared', 403, 'repository_not_allowed'],
      ['ada/empty', 409, 'repository_empty'],
      ['ada/legacy', 409, 'repository_in_pono'],
      ['shop-one', 409, 'repository_in_pono'],
    ];
    for (const [repository, status, code] of cases) {
      const res = await send(ada.cookie, 'POST', '/v1/projects/import', { repository });
      expect(res.status, repository).toBe(status);
      expect(await res.json()).toEqual({ error: { code } });
    }
    expect(
      (await send(ada.cookie, 'POST', '/v1/projects/import', { repository: '../x' })).status,
    ).toBe(400);
    const names = (
      await db.query("select slug from projects where origin = 'imported' order by slug")
    ).rows;
    expect(names.map((r) => r.slug)).toEqual(['legacy', 'plain']);
  });

  it('deletes nothing without the written name, nor while an agent works (022b: C1, C4)', async () => {
    const ada = await person('ada');
    hosts.calls.length = 0;
    const wrong = await send(ada.cookie, 'DELETE', '/v1/projects/blog', { confirm: 'blo' });
    expect(wrong.status).toBe(400);
    expect(await wrong.json()).toEqual({ error: { code: 'confirmation_mismatch' } });
    expect((await send(ada.cookie, 'DELETE', '/v1/projects/blog')).status).toBe(400);
    refuse = true;
    const busy = await send(ada.cookie, 'DELETE', '/v1/projects/blog', { confirm: 'Blog' });
    refuse = false;
    expect(busy.status).toBe(409);
    expect(await busy.json()).toEqual({ error: { code: 'work_running' } });
    expect(hosts.calls).toEqual([]);
    expect((await send(ada.cookie, 'GET', '/v1/projects/blog')).status).toBe(200);
  });

  it('deletes the databases, sandbox and rows, keeps the repository unless asked; resumes after a failure (022b: C2, C3, C5, C6)', async () => {
    const ada = await person('ada');
    const eve = await person('eve');
    expect(
      (await send(eve.cookie, 'DELETE', '/v1/projects/blog', { confirm: 'blog' })).status,
    ).toBe(404);
    const project = (await db.query("select id from projects where slug = 'blog'")).rows[0];
    const ids = (
      await db.query(
        "select external_id from project_resources where project_id = $1 and step like 'database_%' order by step",
        [project.id],
      )
    ).rows.map((r) => r.external_id);
    hosts.dropped.length = 0;
    hosts.removed.length = 0;
    hosts.fail.add('database:delete');
    const failed = await send(ada.cookie, 'DELETE', '/v1/projects/blog', { confirm: ' BLOG ' });
    expect(failed.status).toBe(502);
    expect((await send(ada.cookie, 'GET', '/v1/projects/blog')).status).toBe(200);
    const done = await send(ada.cookie, 'DELETE', '/v1/projects/blog', { confirm: 'Blog' });
    expect(done.status).toBe(200);
    expect(await done.json()).toEqual({ repositoryDeleted: false, repository: 'ada/blog' });
    expect(hosts.dropped).toEqual(ids);
    expect(hosts.removed).toEqual([]);
    expect(forgotten.at(-1)).toEqual({ projectId: project.id, repository: 'ada/blog' });
    expect((await send(ada.cookie, 'GET', '/v1/projects/blog')).status).toBe(404);
    for (const table of ['projects', 'project_resources'])
      expect(
        (
          await db.query(
            `select count(*)::int as n from ${table} where ${table === 'projects' ? 'id' : 'project_id'} = $1`,
            [project.id],
          )
        ).rows[0].n,
      ).toBe(0);
    const journal = await db.query(
      "select data from journal where kind = 'project.deleted' and subject = 'blog'",
    );
    expect(journal.rows[0].data).toEqual({
      origin: 'created',
      repository: 'ada/blog',
      repositoryDeleted: false,
    });
    const withRepo = await send(ada.cookie, 'DELETE', '/v1/projects/plain', {
      confirm: 'plain',
      repository: true,
    });
    expect(await withRepo.json()).toEqual({ repositoryDeleted: true, repository: 'ada/plain' });
    expect(hosts.removed).toEqual(['ada/plain']);
  });

  it('starts from the application starter by default, or empty when asked (023: C2)', async () => {
    const gus = await person('gus');
    hosts.seeded.length = 0;
    await send(gus.cookie, 'POST', '/v1/projects', { name: 'Atelier "Bois"', idea: 'Meubles' });
    let files = Object.fromEntries(hosts.seeded[0]!.map((f) => [f.path, f.content]));
    expect(files['package.json']).toContain('"start": "vite dev"');
    expect(files['src/site.ts']).toContain('name: "Atelier \\"Bois\\""');
    expect(files['AGENTS.md']).toContain('## The application (Pono starter)');
    expect(files['.gitignore']).toContain('.output/');
    expect(files['brief.md']).toContain('Meubles');
    expect(Object.keys(files)).not.toContain('gitignore.txt');
    hosts.seeded.length = 0;
    await send(gus.cookie, 'POST', '/v1/projects', { name: 'Vide', starter: 'none' });
    files = Object.fromEntries(hosts.seeded[0]!.map((f) => [f.path, f.content]));
    expect(files['package.json']).toBeUndefined();
    expect(files['AGENTS.md']).not.toContain('Pono starter');
    expect(
      (
        await db.query(
          "select slug, starter from projects where slug in ('atelier-bois', 'vide') order by slug",
        )
      ).rows,
    ).toEqual([
      { slug: 'atelier-bois', starter: 'app' },
      { slug: 'vide', starter: 'none' },
    ]);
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
