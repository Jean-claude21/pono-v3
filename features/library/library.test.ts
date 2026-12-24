import { randomBytes } from 'node:crypto';
import { zipSync, strToU8 } from 'fflate';
import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import {
  isSkillPath,
  type ProjectSkillsResponse,
  type SkillFilesResponse,
  type SkillReading,
  type SkillsResponse,
} from '@pono/contracts';
import {
  createDatabase,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  withSystem,
  type Database,
} from '@pono/platform';
import { PROJECTS_MIGRATIONS } from '@pono/projects';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import { filesIn, repositoryOf, stateOf } from './domain.ts';
import {
  LIBRARY_MIGRATIONS,
  libraryRoutes,
  projectSkillSet,
  turnSkill,
  type LibraryDeps,
} from './index.ts';

const md = (name: string, about = `About ${name}.`) =>
  `---\nname: ${name}\ndescription: ${about}\n---\n\nDo it well.\n`;

describe('what a skill may hold (038e)', () => {
  it('stays in its folder (C6)', () => {
    for (const good of ['SKILL.md', 'references/a b.md', 'é/x_1.txt'])
      expect(isSkillPath(good)).toBe(true);
    for (const bad of ['../x', 'a/../x', '/etc/x', 'a//b', 'C:\\x', 'a/$(x)', '`x`', '.', 'a/..'])
      expect(isSkillPath(bad), bad).toBe(false);
  });

  it('keeps text, names what is not, refuses what is too large (C6)', () => {
    const text = (path: string, content: string) => ({ path, bytes: strToU8(content) });
    const found = filesIn(
      [
        text('s/a.md', 'a'),
        text('s/skill.md', 'x'),
        { path: 's/p.png', bytes: new Uint8Array([137, 0, 1]) },
        text('other/z.md', 'z'),
      ],
      's/',
    );
    expect(found).toMatchObject({
      files: [{ path: 'SKILL.md' }, { path: 'a.md' }],
      left: ['p.png'],
    });
    expect(filesIn([text('SKILL.md', 'x'.repeat(600_001))], '')).toEqual({
      problem: 'skill_too_large',
    });
    expect(filesIn([text('a.md', 'x')], '')).toEqual({ problem: 'skill_no_file' });
  });

  it('keeps a real picture, by what it holds and not by its name (055 C4, C5, C6)', () => {
    const main = { path: 'SKILL.md', bytes: strToU8('x') };
    const file = (path: string, bytes: Uint8Array) => filesIn([main, { path, bytes }], '');
    const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 1]);
    const webp = new Uint8Array([...strToU8('RIFF'), 1, 0, 0, 0, ...strToU8('WEBP'), 0]);
    const jpeg = new Uint8Array([255, 216, 255, 0]);
    for (const [path, bytes] of [
      ['a.png', png],
      ['b/c.WEBP', webp],
      ['d.jpeg', jpeg],
      ['named-otherwise.png', webp],
    ] as const)
      expect(file(path, bytes), path).toMatchObject({
        files: [
          { path: 'SKILL.md', content: 'x' },
          { path, content: Buffer.from(bytes).toString('base64'), encoding: 'base64' },
        ],
        left: [],
      });
    // Another kind, another ending, or too heavy: named, not kept.
    const heavy = new Uint8Array(1_000_001);
    heavy.set(png);
    for (const [path, bytes] of [
      ['a.png', new Uint8Array([71, 73, 70, 56, 0])],
      ['a.svgz', png],
      ['a.png', heavy],
    ] as const)
      expect(file(path, bytes)).toMatchObject({ left: [path] });
    const large = heavy.slice(0, 1_000_000);
    expect(
      filesIn([main, ...[1, 2, 3, 4, 5].map((n) => ({ path: `${n}.png`, bytes: large }))], ''),
    ).toEqual({ problem: 'skill_too_large' });
    expect(file('skill.md', strToU8('y'))).toEqual({ problem: 'skill_twice' });
    expect(file('SKILL.md/a.md', strToU8('y'))).toEqual({ problem: 'skill_twice' });
  });

  it('reads the address of a repository, of its own site only (C5)', () => {
    const of = (typed: string) => repositoryOf(typed, 'code.example');
    expect(of('a/b')).toEqual({ repository: 'a/b', ref: null, folder: '' });
    expect(of('https://www.code.example/a/b.git')).toMatchObject({ repository: 'a/b' });
    expect(of('https://code.example/a/b/tree/main/skills/x')).toEqual({
      repository: 'a/b',
      ref: 'main',
      folder: 'skills/x',
    });
    expect(of('https://code.example/a/b/blob/main/skills/x/SKILL.md')).toMatchObject({
      folder: 'skills/x',
    });
    for (const bad of ['a', 'https://elsewhere.example/a/b', 'a/b/issues/3', ''])
      expect(of(bad), bad).toBeNull();
  });

  it('follows the method, then the person, never against safety (C2, C3)', () => {
    expect(stateOf({ always: true, proposed: false }, false)).toEqual({ on: true, why: 'always' });
    expect(stateOf({ always: false, proposed: true }, undefined)).toEqual({
      on: true,
      why: 'method',
    });
    expect(stateOf({ always: false, proposed: true }, false)).toEqual({ on: false, why: null });
    expect(stateOf({ always: false, proposed: false }, true)).toEqual({ on: true, why: 'person' });
  });
});

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const PUBLIC = 'https://console.example';

describe.skipIf(!adminUrl)('the library on Postgres (038e)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  let deps: LibraryDeps;
  let methodSkills = ['impeccable'];

  const archive = zipSync({
    'repo-main/README.md': strToU8('hello'),
    'repo-main/skills/one/SKILL.md': strToU8(md('one')),
    'repo-main/skills/one/notes.md': strToU8('notes'),
    'repo-main/skills/one/look.png': new Uint8Array([137, 0, 1]),
    'repo-main/skills/two/SKILL.md': strToU8(md('two')),
  });

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      PROJECTS_MIGRATIONS,
      LIBRARY_MIGRATIONS,
    ]);
    deps = {
      db,
      source: {
        host: 'code.example',
        archive: async (repository) => {
          if (repository !== 'a/skills') throw new Error('missing');
          return archive;
        },
      },
      directory: {
        search: async (words) => {
          if (words === 'down') throw new Error('down');
          return [{ repository: 'a/skills', skill: 'two', installs: 12 }];
        },
      },
      proposed: async () => methodSkills,
    };
    app = new Hono();
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    app.route('/', libraryRoutes({ deps, publicUrl: PUBLIC }));
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  async function person(login: string) {
    const { token, account } = await signIn(
      db,
      { provider: 'fake', subject: login, login, name: null, email: null },
      { adminLogins: [] },
    );
    const slug = `p-${randomBytes(4).toString('hex')}`;
    const project = await withSystem(db, async (c) => {
      await c.query(`update accounts set terms_version = '2026-12-17' where id = $1`, [account.id]);
      const made = await c.query<{ id: string }>(
        `insert into projects (account_id, slug, name, state) values ($1, $2, $2, 'ready') returning id`,
        [account.id, slug],
      );
      return made.rows[0]!.id;
    });
    const call = async (method: string, path: string, body?: unknown) => {
      const r = await app.request(`${PUBLIC}${path}`, {
        method,
        headers: {
          cookie: `pono_session=${token}`,
          origin: PUBLIC,
          'content-type': 'application/json',
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const text = await r.text();
      return { status: r.status, body: text ? JSON.parse(text) : null };
    };
    return { account, slug, project, call };
  }
  const codeOf = (r: { body: { error?: { code?: string } } }) => r.body.error?.code;

  it('reads a skill from each place before keeping it (C1, C5, C6)', async () => {
    const ana = await person('ana');
    const read = (body: unknown) => ana.call('POST', '/v1/skills/read', body);
    // A repository with several: choose, then read.
    const several = (await read({ from: 'repository', address: 'a/skills' })).body as SkillReading;
    expect(several.choices.map((c) => c.name)).toEqual(['one', 'two']);
    expect(several.skill).toBeNull();
    const one = (
      await read({ from: 'repository', address: 'a/skills', folder: several.choices[0]!.folder })
    ).body as SkillReading;
    expect(one.skill).toMatchObject({
      name: 'one',
      left: ['look.png'],
      source: 'a/skills/skills/one',
    });
    expect(one.skill!.files.map((f) => f.path)).toEqual(['SKILL.md', 'notes.md']);
    // The directory gives the name of the skill, not its folder.
    const found = (await ana.call('GET', '/v1/skills/search?q=two')).body.found[0];
    const two = (await read({ from: 'repository', address: found.repository, folder: found.skill }))
      .body as SkillReading;
    expect(two.skill?.name).toBe('two');
    // A folder, a zip, a text.
    const folder = await read({
      from: 'files',
      files: [{ path: 'mine/SKILL.md', content: md('mine') }],
    });
    expect(folder.body.skill.name).toBe('mine');
    const zip = Buffer.from(archive).toString('base64');
    expect((await read({ from: 'zip', data: zip })).body.choices).toHaveLength(2);
    expect(
      (await read({ from: 'zip', data: zip, folder: 'repo-main/skills/two/' })).body.skill.name,
    ).toBe('two');
    const written = await read({
      from: 'text',
      name: 'Mon Ton',
      description: 'Tone: "ours"',
      body: 'Say it.',
    });
    expect(written.body.skill).toMatchObject({ name: 'mon-ton', description: 'Tone: "ours"' });
    // Nothing kept so far.
    expect(((await ana.call('GET', '/v1/skills')).body as SkillsResponse).mine).toEqual([]);
    // Refused, with the reason.
    for (const [body, code] of [
      [{ from: 'repository', address: 'a/none' }, 'skill_source_missing'],
      [{ from: 'repository', address: 'https://elsewhere.example/a/skills' }, 'skill_address'],
      [{ from: 'zip', data: 'bm90IGEgemlw' }, 'skill_not_zip'],
      [{ from: 'files', files: [{ path: 'a.md', content: 'x' }] }, 'skill_no_file'],
      [{ from: 'text', name: 'x', description: '', body: 'x' }, 'skill_no_description'],
      [
        {
          from: 'files',
          files: [
            { path: 'SKILL.md', content: md('x') },
            { path: '../../x', content: 'x' },
          ],
        },
        'skill_path',
      ],
    ] as const) {
      const r = await read(body);
      expect([r.status, codeOf(r)], code).toEqual([422, code]);
    }
    expect(codeOf(await ana.call('GET', '/v1/skills/search?q=down'))).toBe('skill_directory');
  });

  it('keeps, changes, turns on and forgets a skill of one person only (C4, C7, C8)', async () => {
    const ben = await person('ben');
    const eve = await person('eve');
    const files = [
      { path: 'SKILL.md', content: md('tone') },
      { path: 'more.md', content: 'more' },
    ];
    const added = await ben.call('POST', '/v1/skills', { files, source: 'a/skills/tone' });
    expect(added.status).toBe(201);
    const key = added.body.id as string;
    expect(codeOf(await ben.call('POST', '/v1/skills', { files }))).toBe('skill_name_taken');
    expect(
      codeOf(
        await ben.call('POST', '/v1/skills', {
          files: [{ path: 'SKILL.md', content: md('no-secrets') }],
        }),
      ),
    ).toBe('skill_name_pono');
    // Another account sees, reads, changes, uses and removes nothing.
    expect((await eve.call('GET', '/v1/skills')).body.mine).toEqual([]);
    for (const r of [
      await eve.call('GET', `/v1/skills/${key}`),
      await eve.call('PUT', `/v1/skills/${key}`, { files }),
      await eve.call('DELETE', `/v1/skills/${key}`),
      await eve.call('PUT', `/v1/projects/${eve.slug}/skills/${key}`, { on: true }),
      await eve.call('PUT', `/v1/projects/${ben.slug}/skills/pono.seo`, { on: true }),
    ])
      expect(r.status).toBe(404);

    const set = async () =>
      (await projectSkillSet(deps, ben.account.id, ben.project, methodSkills)).map((s) => s.name);
    expect(await set()).not.toContain('tone');
    expect(
      (await ben.call('PUT', `/v1/projects/${ben.slug}/skills/${key}`, { on: true })).status,
    ).toBe(204);
    const given = await projectSkillSet(deps, ben.account.id, ben.project, methodSkills);
    expect(given.find((s) => s.name === 'tone')).toMatchObject({
      files,
      description: 'About tone.',
    });
    const changed = [{ path: 'SKILL.md', content: md('tone', 'Newer.') }];
    expect((await ben.call('PUT', `/v1/skills/${key}`, { files: changed })).status).toBe(200);
    expect(((await ben.call('GET', `/v1/skills/${key}`)).body as SkillFilesResponse).files).toEqual(
      changed,
    );
    expect((await ben.call('DELETE', `/v1/skills/${key}`)).status).toBe(204);
    expect(await set()).not.toContain('tone');
    const left = await withSystem(db, (c) =>
      c.query('select 1 from project_skills where skill = $1', [key]),
    );
    expect(left.rows).toHaveLength(0);
  });

  it('keeps pictures whole and refuses a false one, in words (055 C3, C5, C9)', async () => {
    const fay = await person('fay');
    const picture = {
      path: 'look/a.png',
      content: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 7]).toString('base64'),
      encoding: 'base64' as const,
    };
    const files = [{ path: 'SKILL.md', content: md('look') }, picture];
    const { id: key } = (await fay.call('POST', '/v1/skills', { files })).body;
    expect((await fay.call('GET', `/v1/skills/${key}`)).body.files).toEqual(files);
    expect((await fay.call('GET', '/v1/skills')).body.mine).toMatchObject([{ key, files: 2 }]);
    const put = (more: unknown[]) =>
      fay.call('PUT', `/v1/skills/${key}`, { files: [files[0], ...more] });
    const twice = [
      { path: 'a.md', content: 'x' },
      { path: 'A.md', content: 'y' },
    ];
    expect(codeOf(await put([{ ...picture, content: 'bm90IGEgcGljdHVyZQD/' }]))).toBe(
      'skill_image',
    );
    expect(codeOf(await put(twice))).toBe('skill_twice');
    expect(codeOf(await put([{ path: '../a.md', content: 'x' }]))).toBe('skill_path');
    expect(codeOf(await fay.call('PUT', `/v1/skills/${key}`, { files: twice }))).toBe(
      'skill_twice',
    );
    // Refused: nothing moved.
    expect((await fay.call('GET', `/v1/skills/${key}`)).body.files).toEqual(files);
    await fay.call('PUT', `/v1/projects/${fay.slug}/skills/${key}`, { on: true });
    const given = await projectSkillSet(deps, fay.account.id, fay.project, methodSkills);
    expect(given.find((s) => s.name === 'look')?.files).toEqual(files);
  });

  it('proposes by the method, keeps the choice, never cuts safety (C2, C3, C4)', async () => {
    const cy = await person('cy');
    const state = async () => {
      const { skills } = (await cy.call('GET', `/v1/projects/${cy.slug}/skills`))
        .body as ProjectSkillsResponse;
      return new Map(skills.map((s) => [s.key, [s.on, s.why]]));
    };
    const turn = (name: string, on: unknown) =>
      cy.call('PUT', `/v1/projects/${cy.slug}/skills/pono.${name}`, { on });
    expect((await state()).get('pono.impeccable')).toEqual([true, 'method']);
    expect((await state()).get('pono.no-secrets')).toEqual([true, 'always']);
    await turn('impeccable', false);
    await turn('seo', true);
    expect((await state()).get('pono.impeccable')).toEqual([false, null]);
    expect((await state()).get('pono.seo')).toEqual([true, 'person']);
    expect(codeOf(await turn('no-secrets', false))).toBe('skill_always');
    await expect(
      turnSkill(deps, { id: cy.account.id, login: 'cy' }, cy.slug, 'pono.safe-migrations', false),
    ).rejects.toMatchObject({ code: 'skill_always' });
    expect((await turn('nope', true)).status).toBe(404);
    expect((await turn('seo', 'yes')).status).toBe(422);
    // The method changes: it proposes what the person has not spoken of.
    methodSkills = ['impeccable', 'emails'];
    const names = (await projectSkillSet(deps, cy.account.id, cy.project, methodSkills)).map(
      (s) => s.name,
    );
    expect(names.sort()).toEqual(['emails', 'no-secrets', 'safe-migrations', 'seo']);
    methodSkills = ['impeccable'];
  });

  it('lists the skills of Pono and reads them whole (C1)', async () => {
    const dan = await person('dan');
    const { pono } = (await dan.call('GET', '/v1/skills')).body as SkillsResponse;
    expect(pono.length).toBeGreaterThanOrEqual(14);
    const { files } = (await dan.call('GET', '/v1/skills/pono.impeccable'))
      .body as SkillFilesResponse;
    expect(files[0]!.path).toBe('SKILL.md');
    expect(files.length).toBeGreaterThan(5);
    expect((await dan.call('GET', '/v1/skills/pono.nope')).status).toBe(404);
    expect((await app.request(`${PUBLIC}/v1/skills`)).status).toBe(401);
  });
});
