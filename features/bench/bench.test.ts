import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import {
  createDatabase,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  type Database,
} from '@pono/platform';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import {
  autoBench,
  BENCH_MIGRATIONS,
  benchJudged,
  benchRoutes,
  benchVerified,
  checkReference,
  drawLetters,
  fingerprint,
  goingDown,
  judgePrompt,
  readJudgement,
  readReferences,
  startBench,
  type BenchCapture,
  type BenchDeps,
} from './index.ts';

const references = readReferences();
const answer = (a: number, b?: number, better = 'same') =>
  JSON.stringify({
    A: { design: a, clarity: a, fidelity: a, phone: a, why: 'Clair.' },
    ...(b === undefined
      ? {}
      : { B: { design: b, clarity: b, fidelity: b, phone: b, why: 'Moins net.' }, better }),
  });

describe('the references (C1)', () => {
  it('are data checked by their schema: the three shipped pass', () => {
    expect(references.map((r) => r.id)).toEqual(['vitrine', 'comptes', 'tableau']);
    for (const r of references) expect(r.pages[0]).toBe('/');
  });

  it('refuse a wrong reference in one sentence per problem', () => {
    const checked = checkReference({ id: 'Bad Id', name: 'x', request: 'short', pages: ['home'] });
    expect(checked.ok).toBe(false);
    if (checked.ok) return;
    expect(checked.problems.join(' ')).toMatch(/id:.*name:.*/s);
    const dir = mkdtempSync(join(tmpdir(), 'bench-'));
    writeFileSync(join(dir, '1-bad.yaml'), 'id: Bad Id\n');
    expect(() => readReferences(dir)).toThrow(/bench reference 1-bad.yaml: id:/);
  });
});

describe('the skills fingerprint (C2)', () => {
  const files = [
    { path: 'a/SKILL.md', content: 'one' },
    { path: 'b/SKILL.md', content: 'two' },
  ];
  it('is stable whatever the order and changes when a skill changes', () => {
    expect(fingerprint(files)).toBe(fingerprint([...files].reverse()));
    expect(fingerprint(files)).toMatch(/^[0-9a-f]{64}$/);
    expect(fingerprint([files[0]!, { ...files[1]!, content: 'two!' }])).not.toBe(
      fingerprint(files),
    );
  });
});

describe('the blind judge (C4)', () => {
  it('draws the letters at random, both ways', () => {
    expect(drawLetters(() => 0.1)).toEqual({ A: 'new', B: 'previous' });
    expect(drawLetters(() => 0.9)).toEqual({ A: 'previous', B: 'new' });
  });

  it('is never told which version is new and works without tools', () => {
    const prompt = judgePrompt(references[0]!, ['A', 'B']);
    expect(prompt).toContain(references[0]!.request);
    expect(prompt).not.toMatch(/\bnew\b|previous|older|newer/i);
    expect(prompt).toMatch(/Do not run commands/);
  });

  it('gives the letters back, and an unreadable answer is null', () => {
    const read = readJudgement(`Voici :\n${answer(8, 6, 'B')}`, { A: 'previous', B: 'new' })!;
    expect(read.current.total).toBe(6);
    expect(read.previous!.total).toBe(8);
    expect(read.better).toBe('new');
    expect(readJudgement('no json here', null)).toBeNull();
    expect(readJudgement('{"A": {"design": "x"}}', null)).toBeNull();
    expect(readJudgement(answer(7), { A: 'new', B: 'previous' })).toBeNull();
    expect(readJudgement(answer(12), null)!.current.design).toBe(10);
  });

  it('says « going down » on a lost point or when the previous one is preferred (C5)', () => {
    const at = (current: number, previous: number, better: 'new' | 'previous' | 'same') =>
      goingDown(readJudgement(answer(current, previous, 'A'), { A: 'new', B: 'previous' })!) ||
      goingDown({
        ...readJudgement(answer(current, previous), { A: 'new', B: 'previous' })!,
        better,
      });
    expect(at(7, 8, 'same')).toBe(true);
    expect(at(7.5, 8, 'same')).toBe(false);
    expect(at(8, 7, 'previous')).toBe(true);
    expect(goingDown(readJudgement(answer(3), null)!)).toBe(false);
  });
});

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const shot = (label: string, byte: number): BenchCapture => ({
  label,
  mimeType: 'image/webp',
  data: Buffer.from([byte, byte, byte]).toString('base64'),
});

describe.skipIf(!adminUrl)('a bench pass on a real database (C3–C7)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  let boss: { cookie: string; id: string; login: string };
  let ana: { cookie: string; id: string; login: string };
  const launched: { slug: string; title: string; id: string }[] = [];
  const judged: { prompt: string; labels: string[]; specId: string }[] = [];
  const abandoned: string[] = [];
  let judgeAvailable = true;
  const deps = {} as BenchDeps;

  async function person(login: string, admin = false) {
    const { token, account } = await signIn(
      db,
      { provider: 'fake', subject: login, login, name: null, email: null },
      { adminLogins: admin ? [login] : [] },
    );
    await db.query("update accounts set terms_version = '2026-12-17' where id = $1", [account.id]);
    return { cookie: `pono_session=${token}`, id: account.id, login };
  }

  const entries = async () =>
    (
      await db.query<{
        id: string;
        reference: string;
        state: string;
        spec_id: string | null;
        failure: string | null;
        going_down: boolean | null;
        better: string | null;
        run_id: string;
      }>(
        "select id, reference, state, spec_id, failure, going_down, better, run_id from bench_entries order by created_at, array_position(array['vitrine','comptes','tableau'], reference)",
      )
    ).rows;

  async function built(runId: string) {
    await vi.waitFor(
      async () => {
        const rows = (await entries()).filter((e) => e.run_id === runId);
        expect(rows.every((e) => e.spec_id || e.state === 'failed')).toBe(true);
      },
      { timeout: 5000 },
    );
    return (await entries()).filter((e) => e.run_id === runId);
  }

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [PLATFORM_MIGRATIONS, ACCOUNTS_MIGRATIONS, BENCH_MIGRATIONS]);
    boss = await person('boss', true);
    ana = await person('ana');
    Object.assign(deps, {
      db,
      references,
      fingerprint: 'f1',
      auto: true,
      random: () => 0.9,
      ensureProject: async (_person, reference, slug) => {
        if (reference.id === 'tableau' && deps.fingerprint === 'f1')
          throw Object.assign(new Error('x'), { code: 'repository_failed' });
        return slug;
      },
      launchSpec: async (_person, slug, input) => {
        const id = randomUUID();
        launched.push({ slug, title: input.title, id });
        return { id };
      },
      abandonSpec: async (_person, specId) => void abandoned.push(specId),
      judge: async (_person, input) => {
        if (!judgeAvailable) return null;
        judged.push({
          prompt: input.prompt,
          labels: input.captures.map((c) => c.label),
          specId: input.specId,
        });
        return { workId: randomUUID() };
      },
    } satisfies BenchDeps);
    app = new Hono();
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    app.route('/', benchRoutes({ db, deps }));
  });

  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('starts with new skills only when auto, and creates or resumes each bench project (C2, C3)', async () => {
    expect(await autoBench({ ...deps, auto: false })).toBe('off');
    expect(await autoBench(deps)).toBe('started');
    const rows = await built((await entries())[0]!.run_id);
    expect(rows.map((e) => e.reference)).toEqual(['vitrine', 'comptes', 'tableau']);
    expect(launched.map((l) => l.slug)).toEqual(['bench-vitrine', 'bench-comptes']);
    expect(launched[0]!.title).toBe('Bench · Atelier Terre');
    expect(rows[2]).toMatchObject({ state: 'failed', failure: 'repository_failed' });
    // A pass still running refuses another; the same skills never start a second one.
    await expect(startBench(deps, boss)).rejects.toMatchObject({ code: 'bench_running' });
    expect(await autoBench(deps)).toBe('same');
  });

  it('judges blind on the verifier captures, then abandons the bench spec (C4, C5, C6)', async () => {
    const [vitrine, comptes] = launched;
    // Another spec's verification is none of the bench's business.
    await benchVerified(deps, { specId: randomUUID(), captures: [shot('/ · phone', 1)] });
    expect(judged).toHaveLength(0);
    await benchVerified(deps, {
      specId: vitrine!.id,
      captures: [shot('/ · desktop', 1), shot('/contact · phone', 2)],
    });
    expect(judged[0]!.labels).toEqual(['A · / · desktop', 'A · /contact · phone']);
    expect(judged[0]!.prompt).not.toMatch(/\bB\b"?:/);
    await benchJudged(deps, { specId: vitrine!.id, text: answer(7) });
    // The comptes entry: the verifier saw nothing.
    await benchVerified(deps, { specId: comptes!.id, captures: [] });
    const rows = await entries();
    expect(rows[0]).toMatchObject({ state: 'judged', going_down: false });
    expect(rows[1]).toMatchObject({ state: 'failed', failure: 'no_captures' });
    expect(abandoned).toEqual([vitrine!.id]);
    const run = await db.query('select state, ended_at from bench_runs');
    expect(run.rows[0]).toMatchObject({ state: 'done' });
  });

  it('compares the next pass with the last judged one, says « going down », keeps only the last captures (C4, C5)', async () => {
    deps.fingerprint = 'f2';
    const { runId } = await startBench(deps, boss);
    await built(runId);
    const vitrine = launched.find((l) => l.slug === 'bench-vitrine' && l !== launched[0])!;
    await benchVerified(deps, { specId: vitrine.id, captures: [shot('/ · desktop', 9)] });
    // random 0.9: A is the previous version, B the new one.
    expect(judged[1]!.labels).toEqual([
      'A · / · desktop',
      'A · /contact · phone',
      'B · / · desktop',
    ]);
    await benchJudged(deps, { specId: vitrine.id, text: answer(8, 6, 'A') });
    const row = (await entries()).find((e) => e.run_id === runId && e.reference === 'vitrine')!;
    expect(row).toMatchObject({ state: 'judged', going_down: true, better: 'previous' });
    const kept = await db.query<{ entry_id: string }>(
      'select distinct entry_id from bench_captures',
    );
    expect(kept.rows.map((r) => r.entry_id)).toEqual([row.id]);
    // An unreadable answer is said as such; a judge that cannot start is a failure with its reason.
    const comptes = launched.find((l) => l.slug === 'bench-comptes' && l !== launched[1])!;
    await benchVerified(deps, { specId: comptes.id, captures: [shot('/ · phone', 3)] });
    await benchJudged(deps, { specId: comptes.id, text: 'Je préfère ne pas noter.' });
    judgeAvailable = false;
    const tableau = launched.find((l) => l.slug === 'bench-tableau')!;
    await benchVerified(deps, { specId: tableau.id, captures: [shot('/ · phone', 4)] });
    const states = (await entries())
      .filter((e) => e.run_id === runId)
      .map((e) => [e.reference, e.state, e.failure]);
    expect(states).toEqual([
      ['vitrine', 'judged', null],
      ['comptes', 'unreadable', 'unreadable'],
      ['tableau', 'failed', 'judge_unavailable'],
    ]);
    expect(abandoned).toContain(tableau.id);
  });

  it('shows the bench to the administrator only, captures included (C7)', async () => {
    const member = await app.request('/v1/admin/bench', { headers: { cookie: ana.cookie } });
    expect(member.status).toBe(403);
    const anon = await app.request('/v1/admin/bench');
    expect(anon.status).toBe(401);
    const view = await app.request('/v1/admin/bench', { headers: { cookie: boss.cookie } });
    expect(view.status).toBe(200);
    const body = (await view.json()) as {
      fingerprint: string;
      references: unknown[];
      runs: {
        fingerprint: string;
        entries: { reference: string; goingDown: boolean; captures: { position: number }[] }[];
      }[];
    };
    expect(body.fingerprint).toBe('f2');
    expect(body.references).toHaveLength(3);
    expect(body.runs.map((r) => r.fingerprint)).toEqual(['f2', 'f1']);
    const vitrine = body.runs[0]!.entries.find((e) => e.reference === 'vitrine')! as {
      id?: string;
      goingDown: boolean;
      captures: { position: number }[];
    };
    expect(vitrine.goingDown).toBe(true);
    expect(vitrine.captures).toEqual([{ position: 0, label: '/ · desktop' }]);
    const image = await app.request(`/v1/admin/bench/captures/${vitrine.id}/0`, {
      headers: { cookie: boss.cookie },
    });
    expect(image.headers.get('content-type')).toBe('image/webp');
    expect([...new Uint8Array(await image.arrayBuffer())]).toEqual([9, 9, 9]);
    const theirs = await app.request(`/v1/admin/bench/captures/${vitrine.id}/0`, {
      headers: { cookie: ana.cookie },
    });
    expect(theirs.status).toBe(403);
  });
});
