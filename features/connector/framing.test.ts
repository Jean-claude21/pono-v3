import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import { baseMethods, METHODS_MIGRATIONS } from '@pono/methods';
import { planFiles, readPlan } from '@pono/plan';
import { createDatabase, PLATFORM_MIGRATIONS, runMigrations, type Database } from '@pono/platform';
import { findProject, PROJECTS_MIGRATIONS, startingFiles, type ProjectsDeps } from '@pono/projects';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import { hasNoPhase, methodText, planProject } from './framing.ts';

const adminUrl = process.env.PONO_TEST_DATABASE_URL;

describe('framing in the chat (061)', () => {
  it('asks what version 1 is for before any question, advises, never blocks (C4)', () => {
    const shop = methodText(
      baseMethods().find((k) => k.method.id === 'shop')!,
      [],
    );
    const at = (words: string) => {
      expect(shop).toContain(words);
      return shop.indexOf(words);
    };
    expect(at('what is version 1 for?')).toBeLessThan(at('Questions (only those'));
    at('- trial: Show the idea, with made-up products. Left out: The owner cannot sell yet');
    at('- launch (advised by default): Real customers order');
    at('- full: The launch, then online payment');
    at('« Essai »');
    at('take the level you advised and go on');
    at('design, security and tests stay the same');
  });

  it('knows a project without a plan from a plan it cannot read (C6)', () => {
    const of = (plan: string | null) =>
      hasNoPhase(planFiles('staging', plan === null ? {} : { '.pono/plan.yaml': plan }));
    expect(of('version: 1\nproject: x\nphases: []\n')).toBe(true);
    expect(of(null)).toBe(true);
    expect(of('version: 1\nproject: x\nphases: [{ id: p1, title: A, specs: [] }]\n')).toBe(false);
    expect(of('phases: [')).toBe(false);
    expect(hasNoPhase(null)).toBe(false);
  });
});

describe.skipIf(!adminUrl)('framing a project that exists, on a real Postgres (061)', () => {
  let test: TestDatabase;
  let db: Database;
  let ana: { id: string; login: string };
  const repo = new Map<string, string>();
  const commits: string[][] = [];
  const deps = () =>
    ({
      db,
      repositoryToken: async () => 'token',
      repositories: {
        addFiles: async (
          _t: string,
          _name: string,
          branch: string,
          files: { path: string; content: string }[],
        ) => {
          expect(branch).toBe('staging');
          commits.push(files.map((f) => f.path));
          for (const f of files) repo.set(f.path, f.content);
        },
      },
    }) as unknown as ProjectsDeps;
  const now = () => planFiles('staging', Object.fromEntries(repo));
  const plan = async (args: Record<string, unknown>, files = now()) =>
    planProject(deps(), ana, await findProject(db, ana.id, 'shop'), files, args);
  const titles = () => readPlan(repo.get('.pono/plan.yaml')!).plan!.phases.map((p) => p.title);

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      METHODS_MIGRATIONS,
      PROJECTS_MIGRATIONS,
    ]);
    const { account } = await signIn(
      db,
      { provider: 'fake', subject: 'ana', login: 'ana', name: null, email: null },
      { adminLogins: [] },
    );
    ana = { id: account.id, login: 'ana' };
    const { rows } = await db.query(
      "insert into projects (account_id, slug, name, idea, state) values ($1, 'shop', 'Shop', 'Shirts', 'ready') returning id",
      [ana.id],
    );
    await db.query(
      "insert into project_resources (project_id, account_id, step, external_id) values ($1, $2, 'repository', 'ana/shop')",
      [rows[0].id, ana.id],
    );
    for (const f of startingFiles({ name: 'Shop', idea: 'Shirts' })) repo.set(f.path, f.content);
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('frames it as a trial: brief, method and one phase on staging (C7)', async () => {
    const said = await plan({ method: 'shop', level: 'trial', brief: { audience: 'Samira' } });
    expect(said).toContain('Phases added: A shop to try.');
    expect(commits).toEqual([['brief.md', '.pono/plan.yaml', '.pono/method.yaml']]);
    expect(titles()).toEqual(['A shop to try']);
    const brief = repo.get('brief.md')!;
    expect(brief).toContain('## Idea\n\nShirts\n\n## What version 1 is for\n\nTrial:');
    expect(brief).toContain('- Left out for now: The owner cannot sell yet');
    expect(brief).not.toContain('## Scoping');
    expect((await findProject(db, ana.id, 'shop')).frame).toMatchObject({
      level: { id: 'trial' },
      method: { id: 'shop' },
    });
  });

  it('goes further: adds what is missing, keeps words, states and comments; twice writes nothing (C7, C8)', async () => {
    const path = '.pono/plan.yaml';
    repo.set(
      path,
      `# My own note\n${repo.get(path)!.replace('state: todo', 'state: done # seen by Samira')}`,
    );
    repo.set('brief.md', `${repo.get('brief.md')!}\n## Notes\n\nKept as written.\n`);
    await plan({ level: 'full' });
    expect(titles()).toEqual([
      'A shop to try',
      'The catalogue',
      'Orders',
      'Online',
      'Online payment',
      'Regular customers',
      'Grow',
    ]);
    const text = repo.get(path)!;
    expect(text).toContain('# My own note');
    expect(text).toContain('state: done # seen by Samira');
    expect(readPlan(text).problems).toEqual([]);
    const brief = repo.get('brief.md')!;
    expect(brief.match(/## What version 1 is for/g)).toHaveLength(1);
    expect(brief).toContain('Full product:');
    expect(brief).toContain('## For whom\n\nSamira');
    expect(brief).toContain('## Notes\n\nKept as written.\n');
    const before = commits.length;
    expect(await plan({ level: 'full' })).toContain('nothing was written');
    expect(commits).toHaveLength(before);
  });

  it("takes the person's phases, in their words", async () => {
    await plan({
      level: 'full',
      phases: [{ title: 'Les retours', specs: ['Demander un retour'] }],
    });
    expect(titles().at(-1)).toBe('Les retours');
  });

  it('never writes over a plan it cannot read, nor for someone else (C9, C11)', async () => {
    const before = commits.length;
    const broken = planFiles('staging', { '.pono/plan.yaml': 'phases: [' });
    await expect(plan({ level: 'launch' }, broken)).rejects.toMatchObject({
      code: 'plan_unreadable',
    });
    await expect(plan({ level: 'huge' })).rejects.toMatchObject({ code: 'invalid_project' });
    const project = await findProject(db, ana.id, 'shop');
    const { account } = await signIn(
      db,
      { provider: 'fake', subject: 'dee', login: 'dee', name: null, email: null },
      { adminLogins: [] },
    );
    await expect(
      planProject(deps(), { id: account.id, login: 'dee' }, project, now(), {
        level: 'launch',
        method: 'shop',
        phases: [{ title: 'Intruder' }],
      }),
    ).rejects.toMatchObject({ code: 'not_found' });
    expect(commits).toHaveLength(before);
  });
});
