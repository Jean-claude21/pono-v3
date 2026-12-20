import { AppError, withAccount, withSystem, type Database } from '@pono/platform';
import {
  drawLetters,
  goingDown,
  judgePrompt,
  readJudgement,
  type Letters,
  type Reference,
  type Scores,
} from './domain.ts';

export interface Person {
  id: string;
  login: string;
}

/** A page photographed by the verifier: its label (path and device) and the image in base64. */
export interface BenchCapture {
  label: string;
  data: string;
  mimeType: string;
}

export interface BenchDeps {
  db: Database;
  references: Reference[];
  /** The skills' fingerprint now (spec 024). */
  fingerprint: string;
  /** True when a new fingerprint starts a pass by itself (`PONO_BENCH=auto`). */
  auto: boolean;
  /** The bench project of a reference, created with the application starter or resumed; its slug. */
  ensureProject: (person: Person, reference: Reference, slug: string) => Promise<string>;
  /** Launches the reference's request as a spec of its bench project. */
  launchSpec: (
    person: Person,
    slug: string,
    input: { title: string; request: string; criteria: string[] },
  ) => Promise<{ id: string }>;
  abandonSpec: (person: Person, specId: string) => Promise<void>;
  /** Starts the blind judge; null when it cannot run now. */
  judge: (
    person: Person,
    input: { slug: string; specId: string; prompt: string; captures: BenchCapture[] },
  ) => Promise<{ workId: string } | null>;
  onFailure?: (code: string, error: unknown) => void;
  random?: () => number;
  now?: () => Date;
}

/** A pass not finished after this long is closed: what is left is « expired ». */
const EXPIRES_MS = 3 * 60 * 60 * 1000;

export const benchSlug = (reference: Reference) => `bench-${reference.id}`;

const codeOf = (error: unknown) =>
  (error as { code?: string } | null)?.code ?? (error instanceof Error ? 'error' : 'unknown');

/**
 * Starts a pass of the bench (spec 024): one entry per reference; each bench project is created or
 * resumed and the reference's request launched as a spec, in the background. A pass still running
 * refuses another; one older than three hours is closed first.
 */
export async function startBench(deps: BenchDeps, person: Person): Promise<{ runId: string }> {
  if (!deps.references.length) throw new AppError('bench_no_reference', 409);
  const now = deps.now?.() ?? new Date();
  const runId = await withSystem(deps.db, async (c) => {
    const running = await c.query<{ id: string; created_at: Date }>(
      `select id, created_at from bench_runs where state = 'running' for update`,
    );
    for (const run of running.rows) {
      if (now.getTime() - run.created_at.getTime() < EXPIRES_MS) {
        throw new AppError('bench_running', 409);
      }
      await c.query(
        `update bench_entries set state = 'failed', failure = 'expired'
         where run_id = $1 and state in ('building', 'judging')`,
        [run.id],
      );
      await c.query(`update bench_runs set state = 'done', ended_at = now() where id = $1`, [
        run.id,
      ]);
    }
    const inserted = await c.query<{ id: string }>(
      'insert into bench_runs (account_id, fingerprint) values ($1, $2) returning id',
      [person.id, deps.fingerprint],
    );
    return inserted.rows[0]!.id;
  });
  const entries = await withSystem(deps.db, async (c) => {
    const ids: { id: string; reference: Reference }[] = [];
    for (const reference of deps.references) {
      const inserted = await c.query<{ id: string }>(
        `insert into bench_entries (run_id, account_id, reference, project_slug)
         values ($1, $2, $3, $4) returning id`,
        [runId, person.id, reference.id, benchSlug(reference)],
      );
      ids.push({ id: inserted.rows[0]!.id, reference });
    }
    return ids;
  });
  for (const entry of entries) void build(deps, person, entry.id, entry.reference);
  return { runId };
}

async function build(
  deps: BenchDeps,
  person: Person,
  entryId: string,
  reference: Reference,
): Promise<void> {
  try {
    const slug = await deps.ensureProject(person, reference, benchSlug(reference));
    const spec = await deps.launchSpec(person, slug, {
      title: `Bench · ${reference.name}`,
      request: [
        reference.request,
        '',
        `The pages to look at in the preview before you finish: ${reference.pages.join(', ')}.`,
      ].join('\n'),
      criteria: reference.criteria,
    });
    await withSystem(deps.db, (c) =>
      c.query('update bench_entries set spec_id = $2, project_slug = $3 where id = $1', [
        entryId,
        spec.id,
        slug,
      ]),
    );
  } catch (error) {
    deps.onFailure?.('bench_build', error);
    await fail(deps, entryId, codeOf(error));
  }
}

async function fail(deps: BenchDeps, entryId: string, failure: string): Promise<void> {
  const runId = await withSystem(deps.db, async (c) => {
    const updated = await c.query<{ run_id: string }>(
      `update bench_entries set state = 'failed', failure = $2 where id = $1 returning run_id`,
      [entryId, failure.slice(0, 80)],
    );
    return updated.rows[0]?.run_id;
  });
  if (runId) await closeIfDone(deps, runId);
}

async function closeIfDone(deps: BenchDeps, runId: string): Promise<void> {
  await withSystem(deps.db, (c) =>
    c.query(
      `update bench_runs set state = 'done', ended_at = now()
       where id = $1 and state = 'running'
         and not exists (select 1 from bench_entries where run_id = $1 and state in ('building', 'judging'))`,
      [runId],
    ),
  );
}

interface EntryRow {
  id: string;
  run_id: string;
  account_id: string;
  login: string;
  reference: string;
  project_slug: string;
  spec_id: string;
  letters: Letters | null;
}

async function entryOfSpec(
  deps: BenchDeps,
  specId: string,
  state: 'building' | 'judging',
): Promise<EntryRow | null> {
  return withSystem(deps.db, async (c) => {
    const found = await c.query<EntryRow>(
      `select e.id, e.run_id, e.account_id, a.login, e.reference, e.project_slug, e.spec_id, e.letters
       from bench_entries e join accounts a on a.id = e.account_id
       where e.spec_id = $1 and e.state = $2`,
      [specId, state],
    );
    return found.rows[0] ?? null;
  });
}

async function capturesOf(db: Database, entryId: string): Promise<BenchCapture[]> {
  return withSystem(db, async (c) => {
    const found = await c.query<{ label: string; mime: string; data: Buffer }>(
      'select label, mime, data from bench_captures where entry_id = $1 order by position',
      [entryId],
    );
    return found.rows.map((r) => ({
      label: r.label,
      mimeType: r.mime,
      data: r.data.toString('base64'),
    }));
  });
}

/**
 * The verifier of a bench spec answered (spec 024): its captures are kept, then the blind judge
 * sees them beside the last judged pass of the same reference, under letters drawn at random.
 * Another spec's verification is none of the bench's business.
 */
export async function benchVerified(
  deps: BenchDeps,
  verified: { specId: string; captures: BenchCapture[] },
): Promise<void> {
  const entry = await entryOfSpec(deps, verified.specId, 'building');
  if (!entry) return;
  const reference = deps.references.find((r) => r.id === entry.reference);
  if (!reference) return fail(deps, entry.id, 'reference_unknown');
  if (!verified.captures.length) return fail(deps, entry.id, 'no_captures');
  await withSystem(deps.db, async (c) => {
    for (const [position, shot] of verified.captures.entries()) {
      await c.query(
        `insert into bench_captures (entry_id, account_id, position, label, mime, data)
         values ($1, $2, $3, $4, $5, $6) on conflict do nothing`,
        [
          entry.id,
          entry.account_id,
          position,
          shot.label.slice(0, 120),
          shot.mimeType,
          Buffer.from(shot.data, 'base64'),
        ],
      );
    }
  });
  const previousId = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ id: string }>(
      `select e.id from bench_entries e
       where e.account_id = $1 and e.reference = $2 and e.state = 'judged' and e.run_id <> $3
         and exists (select 1 from bench_captures k where k.entry_id = e.id)
       order by e.judged_at desc limit 1`,
      [entry.account_id, entry.reference, entry.run_id],
    );
    return found.rows[0]?.id ?? null;
  });
  const previous = previousId ? await capturesOf(deps.db, previousId) : [];
  const letters = previous.length ? drawLetters(deps.random) : null;
  const shown = (letter: 'A' | 'B', shots: BenchCapture[]) =>
    shots.map((shot) => ({ ...shot, label: `${letter} · ${shot.label}` }));
  const captures = !letters
    ? shown('A', verified.captures)
    : [
        ...shown('A', letters.A === 'new' ? verified.captures : previous),
        ...shown('B', letters.B === 'new' ? verified.captures : previous),
      ];
  const person = { id: entry.account_id, login: entry.login };
  const started = await deps
    .judge(person, {
      slug: entry.project_slug,
      specId: entry.spec_id,
      prompt: judgePrompt(reference, letters ? ['A', 'B'] : ['A']),
      captures,
    })
    .catch((error: unknown) => {
      deps.onFailure?.('bench_judge', error);
      return null;
    });
  if (!started) {
    await fail(deps, entry.id, 'judge_unavailable');
    await deps.abandonSpec(person, entry.spec_id).catch(() => undefined);
    return;
  }
  await withSystem(deps.db, (c) =>
    c.query(`update bench_entries set state = 'judging', letters = $2 where id = $1`, [
      entry.id,
      letters ? JSON.stringify(letters) : null,
    ]),
  );
}

/**
 * The blind judge answered (spec 024): the letters are given back, the scores kept, « going down »
 * computed, the older captures of the reference removed, and the bench spec abandoned.
 */
export async function benchJudged(
  deps: BenchDeps,
  judged: { specId: string; text: string | null },
): Promise<void> {
  const entry = await entryOfSpec(deps, judged.specId, 'judging');
  if (!entry) return;
  const person = { id: entry.account_id, login: entry.login };
  const judgement = judged.text ? readJudgement(judged.text, entry.letters) : null;
  await withSystem(deps.db, async (c) => {
    if (!judgement) {
      await c.query(
        `update bench_entries set state = $2, failure = $3, judged_at = now() where id = $1`,
        [
          entry.id,
          judged.text ? 'unreadable' : 'failed',
          judged.text ? 'unreadable' : 'judge_failed',
        ],
      );
      return;
    }
    await c.query(
      `update bench_entries set state = 'judged', scores = $2, previous_scores = $3, better = $4,
         going_down = $5, judged_at = now() where id = $1`,
      [
        entry.id,
        JSON.stringify(judgement.current),
        judgement.previous ? JSON.stringify(judgement.previous) : null,
        judgement.better,
        goingDown(judgement),
      ],
    );
    // Only the last judged pass of a reference keeps its captures (C5).
    await c.query(
      `delete from bench_captures where entry_id in (
         select id from bench_entries where account_id = $1 and reference = $2 and id <> $3)`,
      [entry.account_id, entry.reference, entry.id],
    );
  });
  await deps.abandonSpec(person, entry.spec_id).catch((error: unknown) => {
    deps.onFailure?.('bench_abandon', error);
  });
  await closeIfDone(deps, entry.run_id);
}

export interface BenchEntryView {
  id: string;
  reference: string;
  name: string;
  project: string;
  state: 'building' | 'judging' | 'judged' | 'unreadable' | 'failed';
  failure: string | null;
  scores: Scores | null;
  previous: Scores | null;
  better: 'new' | 'previous' | 'same' | null;
  goingDown: boolean | null;
  captures: { position: number; label: string }[];
}

export interface BenchRunView {
  id: string;
  fingerprint: string;
  state: 'running' | 'done';
  createdAt: Date;
  endedAt: Date | null;
  entries: BenchEntryView[];
}

/** The bench as the administrator sees it: the references and the last five passes. */
export async function benchView(
  deps: BenchDeps,
  person: Person,
): Promise<{
  fingerprint: string;
  auto: boolean;
  references: { id: string; name: string; criteria: number }[];
  runs: BenchRunView[];
}> {
  const names = new Map(deps.references.map((r) => [r.id, r.name]));
  const order = (id: string) => deps.references.findIndex((r) => r.id === id);
  const runs = await withAccount(deps.db, person.id, async (c) => {
    const found = await c.query<{
      id: string;
      fingerprint: string;
      state: 'running' | 'done';
      created_at: Date;
      ended_at: Date | null;
    }>(
      `select id, fingerprint, state, created_at, ended_at from bench_runs
       where account_id = $1 order by created_at desc limit 5`,
      [person.id],
    );
    const ids = found.rows.map((r) => r.id);
    const entries = ids.length
      ? await c.query<{
          id: string;
          run_id: string;
          reference: string;
          project_slug: string;
          state: BenchEntryView['state'];
          failure: string | null;
          scores: Scores | null;
          previous_scores: Scores | null;
          better: BenchEntryView['better'];
          going_down: boolean | null;
          captures: { position: number; label: string }[];
        }>(
          `select e.id, e.run_id, e.reference, e.project_slug, e.state, e.failure, e.scores,
             e.previous_scores, e.better, e.going_down,
             coalesce((select json_agg(json_build_object('position', k.position, 'label', k.label) order by k.position)
               from bench_captures k where k.entry_id = e.id), '[]') as captures
           from bench_entries e where e.run_id = any($1) order by e.reference`,
          [ids],
        )
      : { rows: [] };
    return found.rows.map((run) => ({
      id: run.id,
      fingerprint: run.fingerprint,
      state: run.state,
      createdAt: run.created_at,
      endedAt: run.ended_at,
      entries: entries.rows
        .filter((e) => e.run_id === run.id)
        .sort((a, b) => order(a.reference) - order(b.reference))
        .map((e) => ({
          id: e.id,
          reference: e.reference,
          name: names.get(e.reference) ?? e.reference,
          project: e.project_slug,
          state: e.state,
          failure: e.failure,
          scores: e.scores,
          previous: e.previous_scores,
          better: e.better,
          goingDown: e.going_down,
          captures: e.captures,
        })),
    }));
  });
  return {
    fingerprint: deps.fingerprint,
    auto: deps.auto,
    references: deps.references.map((r) => ({
      id: r.id,
      name: r.name,
      criteria: r.criteria.length,
    })),
    runs,
  };
}

/** One kept capture of an entry, for the administrator. */
export async function benchCapture(
  deps: BenchDeps,
  person: Person,
  entryId: string,
  position: number,
): Promise<{ mime: string; data: Buffer }> {
  const found = await withAccount(deps.db, person.id, (c) =>
    c.query<{ mime: string; data: Buffer }>(
      'select mime, data from bench_captures where entry_id = $1 and position = $2',
      [entryId, position],
    ),
  );
  const row = found.rows[0];
  if (!row) throw new AppError('not_found', 404);
  return row;
}

/**
 * At start (spec 024): with `PONO_BENCH=auto`, a fingerprint no pass was made on starts a pass for
 * the first administrator. Never on a timer: only when the server starts with new skills.
 */
export async function autoBench(
  deps: BenchDeps,
): Promise<'off' | 'same' | 'no_admin' | 'running' | 'started'> {
  if (!deps.auto) return 'off';
  const known = await withSystem(deps.db, async (c) => {
    const found = await c.query('select 1 from bench_runs where fingerprint = $1 limit 1', [
      deps.fingerprint,
    ]);
    return (found.rowCount ?? 0) > 0;
  });
  if (known) return 'same';
  const admin = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ id: string; login: string }>(
      `select id, login from accounts where role = 'admin' order by created_at limit 1`,
    );
    return found.rows[0] ?? null;
  });
  if (!admin) return 'no_admin';
  try {
    await startBench(deps, admin);
    return 'started';
  } catch (error) {
    if (codeOf(error) === 'bench_running') return 'running';
    throw error;
  }
}
