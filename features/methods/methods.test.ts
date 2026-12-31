import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import { createDatabase, PLATFORM_MIGRATIONS, runMigrations, type Database } from '@pono/platform';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import { correctionsOf } from '@pono/contracts';
import {
  baseMethods,
  effectiveMethod,
  findMethod,
  inFrench,
  levelOf,
  listMethods,
  METHODS_MIGRATIONS,
  readMethod,
  saveMethod,
  specGaps,
} from './index.ts';

describe('methods as data (015)', () => {
  it('ships six base methods, each without a problem (C2)', () => {
    const methods = baseMethods();
    expect(methods.map((m) => m.method.id)).toEqual([
      'showcase',
      'booking',
      'shop',
      'accounts',
      'internal',
      'other',
    ]);
    for (const { method, text } of methods) {
      expect(readMethod(text).problems).toEqual([]);
      expect(method.questions.length).toBeGreaterThan(0);
      expect(method.questions.length).toBeLessThanOrEqual(5);
      expect(method.phases.length).toBeGreaterThan(0);
    }
  });

  it('says each problem in one sentence (C1)', () => {
    expect(readMethod('version: 1\nid: x\n label: y').problems[0]).toMatch(
      /^The YAML cannot be read \(line \d+\): /,
    );
    const six = readMethod(
      `version: 1\nid: mine\nlabel: Mine\nquestions: [a, b, c, d, e, f]\n`,
    ).problems;
    expect(six).toEqual(['field questions: five questions at most']);
    const shape = readMethod('version: 1\nid: My Method\nphases:\n  - exit: x\n').problems;
    expect(shape.join(' ')).toContain('field id: lowercase letters, digits and single dashes');
    expect(shape.join(' ')).toContain('field label');
    expect(shape.join(' ')).toContain('phase 1, field title');
    expect(
      readMethod('version: 1\nid: a\nlabel: A\nphases:\n  - title: Same\n  - title: same\n')
        .problems,
    ).toEqual(['The phase « same » is written twice.']);
    // Sections added by later specs are kept, not refused.
    expect(readMethod('version: 1\nid: a\nlabel: A\nreview: { every: 3 }\n').problems).toEqual([]);
    // A review section with only `next` keeps the default points (019).
    const signal = readMethod('version: 1\nid: a\nlabel: A\nreview: { next: signal }\n');
    expect(signal.method?.review).toMatchObject({ next: 'signal' });
    expect(signal.method?.review?.points).toHaveLength(4);
    expect(readMethod('version: 1\nid: a\nlabel: A\nreview: { next: code }\n').problems).toEqual([
      'field review, field next: propose or signal',
    ]);
  });

  it('has every phase of the base methods in French (072)', () => {
    const texts = baseMethods().flatMap(({ method }) =>
      (['trial', 'launch', 'full'] as const).flatMap((id) => {
        const { for: aim, leavesOut, phases } = levelOf(method, id);
        return [aim, leavesOut, ...phases.flatMap((p) => [p.title, p.exit, ...p.specs])];
      }),
    );
    const same = new Set(['Promotions', 'Invitations', 'Administration', 'Import', 'Exports']);
    for (const text of texts)
      if (text && !same.has(text)) expect(inFrench(text), text).not.toBe(text);
  });

  it('holds no question or phase in code: the engine only reads data (C3)', () => {
    const root = join(import.meta.dirname, '..');
    const code: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        if (name === 'node_modules' || name === 'base') continue;
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (name.endsWith('.ts') && !name.endsWith('.test.ts'))
          code.push(readFileSync(path, 'utf8'));
      }
    };
    walk(root);
    const all = code.join('\n');
    for (const { method } of baseMethods()) {
      for (const q of method.questions) expect(all).not.toContain(q);
      for (const p of method.phases) expect(all).not.toContain(p.exit ?? '§');
    }
  });
});

describe('what version 1 is for (061)', () => {
  const titles = (method: Parameters<typeof levelOf>[0], level: 'trial' | 'launch' | 'full') =>
    levelOf(method, level).phases.map((p) => p.title);

  it('every base method has three levels, each with its use and what it leaves out (C1, C2)', () => {
    for (const { method } of baseMethods()) {
      for (const level of ['trial', 'launch', 'full'] as const) {
        expect(levelOf(method, level).for, `${method.id} ${level}`).toBeTruthy();
        expect(levelOf(method, level).leavesOut, `${method.id} ${level}`).toBeTruthy();
      }
      const launch = titles(method, 'launch');
      expect(titles(method, 'trial')).toHaveLength(1);
      expect(launch).toEqual(method.phases.map((p) => p.title));
      expect(titles(method, 'full').slice(0, launch.length)).toEqual(launch);
      expect(titles(method, 'full').length).toBeGreaterThan(launch.length);
      // Going further adds the launch after the trial: no title is shared, no phase is lost.
      expect(launch).not.toContain(titles(method, 'trial')[0]);
    }
  });

  it('reads a method without levels, and says a wrong one in a sentence (C3)', () => {
    const head = 'version: 1\nid: a\nlabel: A\nphases: [{ title: One }, { title: Two }]\n';
    const { method, problems } = readMethod(head);
    expect(problems).toEqual([]);
    expect(titles(method!, 'trial')).toEqual(['One']);
    expect(titles(method!, 'launch')).toEqual(['One', 'Two']);
    expect(titles(method!, 'full')).toEqual(['One', 'Two']);
    expect(readMethod(`${head}levels: { big: { for: x, leaves_out: y } }\n`).problems).toEqual([
      'field levels: trial, launch or full',
    ]);
    expect(readMethod(`${head}levels: { trial: { for: x } }\n`).problems[0]).toContain(
      'field levels, field trial, field leaves_out',
    );
    expect(
      readMethod(`${head}levels: { full: { for: x, leaves_out: y, adds: [{ title: two }] } }\n`)
        .problems,
    ).toEqual(['The phase « two » is written twice in the level full.']);
  });
});

describe('spec rules of a method (017)', () => {
  it('every base method has a spec section with bounds and rules (C1, C2)', () => {
    for (const { method } of baseMethods()) {
      expect(method.spec?.criteria?.min).toBeGreaterThan(0);
      expect(method.spec?.tasks?.max).toBeGreaterThan(0);
      expect(method.spec?.rules.length).toBeGreaterThan(0);
    }
  });

  it('refuses bounds upside down and too many rules', () => {
    expect(
      readMethod('version: 1\nid: a\nlabel: A\nspec: { criteria: { min: 5, max: 2 } }\n').problems,
    ).toEqual(['field spec, field criteria: min is above max']);
    const many = Array.from({ length: 13 }, (_, i) => `    - rule ${i}`).join('\n');
    expect(
      readMethod(`version: 1\nid: a\nlabel: A\nspec:\n  rules:\n${many}\n`).problems.length,
    ).toBe(1);
  });

  it('says each gap in one sentence and never refuses (C3)', () => {
    const section = { criteria: { min: 2, max: 3 }, tasks: { min: 1, max: 2 }, rules: [] };
    expect(specGaps(section, { criteria: ['a'], tasks: ['x', 'y', 'z'] })).toEqual([
      'The method asks for 2 criteria at least; this spec has 1.',
      'The method asks for 2 tasks at most; this spec has 3.',
    ]);
    expect(specGaps(section, { criteria: ['a', 'b'], tasks: ['x'] })).toEqual([]);
    expect(specGaps(undefined, { criteria: [], tasks: [] })).toEqual([]);
  });
});

const adminUrl = process.env.PONO_TEST_DATABASE_URL;

describe.skipIf(!adminUrl)("each person's methods on a real Postgres (C5)", () => {
  let test: TestDatabase;
  let db: Database;
  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [PLATFORM_MIGRATIONS, ACCOUNTS_MIGRATIONS, METHODS_MIGRATIONS]);
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });
  const person = async (login: string) =>
    (
      await signIn(
        db,
        { provider: 'fake', subject: login, login, name: null, email: null },
        { adminLogins: [] },
      )
    ).account;

  it('keeps a checked method, replaces it by id, refuses a base id, shows it to its owner only', async () => {
    const ada = await person('ada');
    const bob = await person('bob');
    const mine = {
      version: 1,
      id: 'ada-flow',
      label: 'Ada flow',
      when: 'My client sites.',
      questions: ['Which client?'],
      phases: [
        { title: 'Mockup first', exit: 'The client approved the mockup.', specs: ['Mockup'] },
      ],
      requirements: ['Every page has a mockup approved before code.'],
    };
    const first = await saveMethod(db, ada, mine);
    expect(first).toMatchObject({ replaced: false, saved: { mine: true } });
    expect(first.saved!.text).toContain('id: ada-flow');
    const again = await saveMethod(db, ada, { ...mine, label: 'Ada flow 2' });
    expect(again).toMatchObject({ replaced: true });
    expect((await findMethod(db, ada.id, 'ada-flow'))!.method.label).toBe('Ada flow 2');
    expect((await listMethods(db, ada.id)).map((m) => m.method.id)).toContain('ada-flow');
    expect(await findMethod(db, bob.id, 'ada-flow')).toBeNull();
    expect((await listMethods(db, bob.id)).length).toBe(6);

    expect((await saveMethod(db, ada, { ...mine, id: 'shop' })).problems).toEqual([
      'The id « shop » belongs to a base method of Pono: give your method another id.',
    ]);
    const broken = await saveMethod(db, ada, 'version: 1\nid: bad\n');
    expect(broken.problems!.join(' ')).toContain('field label');
    expect(await findMethod(db, ada.id, 'bad')).toBeNull();
    // YAML text is kept as written.
    const text = 'version: 1\nid: plain\nlabel: Plain\n# kept as written\n';
    expect((await saveMethod(db, ada, text)).saved!.text).toBe(text);
  });
});

describe('quality section of a method (018)', () => {
  it('every base method names its skills, pages, verifier and CI retries (C1)', () => {
    const known = readdirSync(new URL('../../packages/skills/catalog', import.meta.url));
    for (const { method } of baseMethods()) {
      // Design always, then what this kind of project needs (038e): only skills Pono has.
      expect(method.quality?.skills?.[0]).toBe('impeccable');
      expect(known).toEqual(expect.arrayContaining(method.quality!.skills!));
      expect(method.quality).toEqual({
        skills: expect.any(Array),
        pages: ['/'],
        verify: true,
        passes: 5,
        images: ['photos', 'library', 'generate'],
      });
    }
  });

  it('reads the image sources in order, all three by default, a wrong one in a sentence (018b, C1)', () => {
    const only = readMethod(
      'version: 1\nid: a\nlabel: A\nquality: { images: [library, photos] }\n',
    );
    expect(only.method?.quality?.images).toEqual(['library', 'photos']);
    const none = readMethod('version: 1\nid: a\nlabel: A\nquality: { images: [] }\n');
    expect(none.method?.quality?.images).toEqual([]);
    expect(
      effectiveMethod('version: 1\nid: mine\nlabel: Mine\nquality: { verify: true }\n').quality
        .images,
    ).toEqual(['photos', 'library', 'generate']);
    expect(
      readMethod('version: 1\nid: a\nlabel: A\nquality: { images: [drawings] }\n').problems.join(
        ' ',
      ),
    ).toContain('photos, library or generate');
  });

  it('says a wrong value in one sentence', () => {
    const problems = readMethod(
      'version: 1\nid: a\nlabel: A\nquality: { skills: [Bad Name], pages: [about], ci_retries: 9 }\n',
    ).problems.join(' | ');
    expect(problems).toContain('a skill name: lowercase letters, digits and dashes');
    expect(problems).toContain('a path of the application, starting with /');
    expect(problems).toContain('field quality, field ci_retries');
  });

  it('takes a missing section from the base method of the same id, then from « other »', () => {
    const own = 'version: 1\nid: shop\nlabel: Mine\nquality: { verify: false }\n';
    expect(effectiveMethod(own).quality).toMatchObject({ verify: false, pages: ['/'] });
    const noQuality = 'version: 1\nid: shop\nlabel: Mine\n';
    expect(effectiveMethod(noQuality).quality.skills).toContain('emails');
    expect(correctionsOf(effectiveMethod(null).quality)).toBe(5);
    // A method written before spec 070: its zero still holds, its other counts give way.
    const quality = { ...effectiveMethod(null).quality, passes: undefined };
    expect(correctionsOf({ ...quality, ci_retries: 0 })).toBe(0);
    expect(correctionsOf({ ...quality, ci_retries: 2 })).toBe(5);
    expect(correctionsOf({ ...quality, passes: 3, ci_retries: 0 })).toBe(3);
    expect(effectiveMethod('version: 1\nid: mine\nlabel: Mine\n').spec?.criteria?.min).toBe(2);
  });
});
