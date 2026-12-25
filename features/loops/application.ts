import {
  MEASURE_PERIODS,
  NewLoop,
  type LoopsResponse,
  type MeasuresResponse,
} from '@pono/contracts';
import { AppError, recordJournal, withAccount, withSystem, type Database } from '@pono/platform';
import { findProject } from '@pono/projects';
import {
  covers,
  findMeasure,
  lastReading,
  MAX_LOOPS,
  maySpeak,
  nextReading,
  phraseOf,
  readingOf,
  requestOf,
  resultOf,
  templatesOf,
  valueFits,
  type Named,
  type Result,
  type Sentence,
} from './domain.ts';
import type { LoopsDeps, Person } from './ports.ts';

interface LoopRow extends Sentence {
  created_at: Date;
  id: string;
  project_id: string;
  account_id: string;
  named: Named;
  lang: 'fr' | 'en';
  written_in: 'console' | 'assistant';
  paused: boolean;
  read_at: Date | null;
  now_value: number | null;
  before_value: number | null;
  result: Result | null;
  armed: boolean;
  fired_at: Date | null;
  waiting_since: Date | null;
  seen_at: Date | null;
  spec_id: string | null;
  spec_number: string | null;
  spec_state: string | null;
  spec_updated: Date | null;
}

const COLUMNS = `l.*, s.number as spec_number, s.state as spec_state, s.updated_at as spec_updated`;
const FROM = 'loops l left join specs s on s.id = l.spec_id';
const ENDED = ['on_staging', 'abandoned'];

const nowOf = (deps: Pick<LoopsDeps, 'now'>) => deps.now?.() ?? new Date();

type Read = MeasuresResponse;
export type Readable = Read['measures'][number] & { id: string };

export const readable = (read: Read): Readable[] =>
  read.live ? read.measures.map((m) => ({ ...m, id: `${m.source}:${m.key}` })) : [];

/** The figures of a measure now; those kept from before a failed reading are not today's. */
export function figuresOf(read: Read, id: string) {
  const measure = readable(read).find((m) => m.id === id);
  const silent =
    measure?.source === 'audience'
      ? read.problem !== null || !read.sending || read.empty
      : measure?.source === 'app' && read.app.problem !== null;
  const since = measure && measure.source !== 'pono' ? read.since[measure.source] : null;
  return {
    measure: measure ?? null,
    now: silent ? null : (measure?.now ?? null),
    before: silent ? null : (measure?.before ?? null),
    since: since ? new Date(since) : null,
  };
}

/** Whether the figure a person names can be read here: yes, what is missing, or no and the nearest. */
export type Answer =
  | { kind: 'yes'; measure: Readable }
  | { kind: 'offline' }
  /** A tool to link and choose gives it. */
  | { kind: 'tool'; name: { fr: string; en: string }; tools: readonly string[] }
  /** Nothing measures it: the application may tell it. */
  | { kind: 'no'; near: Readable[] };

export async function feasible(
  deps: Pick<LoopsDeps, 'figures' | 'offered'>,
  person: Person,
  slug: string,
  said: string,
): Promise<Answer> {
  const read = await deps.figures(person, slug, MEASURE_PERIODS[0]);
  return answerOf(deps, read, said);
}

function answerOf(deps: Pick<LoopsDeps, 'offered'>, read: Read, said: string): Answer {
  if (!read.live) return { kind: 'offline' };
  const here = readable(read);
  const { found, near } = findMeasure(here, said);
  if (found) return { kind: 'yes', measure: found };
  const offers = read.tool ? [] : deps.offered;
  const offer = findMeasure(
    offers.map(({ measure, tools }) => ({ ...measure, id: `audience:${measure.key}`, tools })),
    said,
  ).found;
  if (offer) return { kind: 'tool', name: offer.name, tools: offer.tools };
  return { kind: 'no', near: near.length ? near : here };
}

async function journal(
  deps: LoopsDeps,
  accountId: string,
  actor: string,
  kind: string,
  slug: string,
) {
  await withSystem(deps.db, (c) =>
    recordJournal(c, { accountId, actor, kind, subject: slug, data: {} }),
  );
}

function checked(input: unknown, read: Read) {
  const parsed = NewLoop.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_loop', 400);
  const loop = parsed.data;
  if (!read.live) throw new AppError('loop_offline', 409);
  const measure = readable(read).find((m) => m.id === loop.measure);
  if (!measure) throw new AppError('loop_measure', 409);
  if (!valueFits(loop.test, loop.value, measure.unit)) throw new AppError('loop_value', 400);
  const named: Named = {
    name: measure.name,
    unit: measure.unit,
    better: measure.better,
    ...(measure.currency ? { currency: measure.currency } : {}),
  };
  return { loop, named };
}

/** Keeps a phrase for a project, as said by the person; the first reading is the next daily one. */
export async function writeLoop(
  deps: LoopsDeps,
  person: Person,
  slug: string,
  input: unknown,
  writtenIn: 'console' | 'assistant',
): Promise<{ id: string; phrase: { fr: string; en: string } }> {
  const project = await findProject(deps.db, person.id, slug);
  const { loop, named } = checked(input, await deps.figures(person, slug, MEASURE_PERIODS[0]));
  const id = await withAccount(deps.db, person.id, async (c) => {
    await c.query('select 1 from projects where id = $1 for update', [project.id]);
    const kept = await c.query<{ id: string; same: boolean }>(
      `select id, (measure = $2 and test = $3 and value = $4 and days = $5 and ask = $6 and level = $7) as same
       from loops where project_id = $1`,
      [project.id, loop.measure, loop.test, loop.value, loop.days, loop.ask, loop.level],
    );
    // Said twice, kept once.
    const same = kept.rows.find((row) => row.same);
    if (same) return same.id;
    if (kept.rows.length >= MAX_LOOPS) throw new AppError('loops_full', 409);
    const made = await c.query<{ id: string }>(
      `insert into loops (project_id, account_id, measure, named, test, value, days, ask, level, lang, written_in, created_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) returning id`,
      [
        project.id,
        person.id,
        loop.measure,
        JSON.stringify(named),
        loop.test,
        loop.value,
        loop.days,
        loop.ask,
        loop.level,
        loop.locale,
        writtenIn,
        nowOf(deps),
      ],
    );
    return made.rows[0]!.id;
  });
  await journal(deps, person.id, person.login, 'loop.written', slug);
  deps.wakeAt?.(nextReading(nowOf(deps)));
  deps.onMoved?.(project.id);
  return { id, phrase: phraseOf(loop, named) };
}

async function changed(
  deps: LoopsDeps,
  person: Pick<Person, 'id'>,
  slug: string,
  id: string,
  sql: string,
  values: unknown[] = [],
): Promise<void> {
  const project = await findProject(deps.db, person.id, slug);
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError('not_found', 404);
  const done = await withAccount(deps.db, person.id, (c) =>
    c.query(`${sql} where project_id = $1 and id = $2`, [project.id, id, ...values]),
  );
  if (!done.rowCount) throw new AppError('not_found', 404);
  deps.onMoved?.(project.id);
}

/** Another phrase in its place: it starts afresh. */
export async function editLoop(
  deps: LoopsDeps,
  person: Person,
  slug: string,
  id: string,
  input: unknown,
): Promise<void> {
  const { loop, named } = checked(input, await deps.figures(person, slug, MEASURE_PERIODS[0]));
  await changed(
    deps,
    person,
    slug,
    id,
    `update loops set measure = $3, named = $4, test = $5, value = $6, days = $7, ask = $8, level = $9,
       lang = $10, created_at = $11, armed = true, read_at = null, now_value = null, before_value = null,
       result = null, fired_at = null, waiting_since = null, seen_at = null, spec_id = null`,
    [
      loop.measure,
      JSON.stringify(named),
      loop.test,
      loop.value,
      loop.days,
      loop.ask,
      loop.level,
      loop.locale,
      nowOf(deps),
    ],
  );
}

export async function pauseLoop(
  deps: LoopsDeps,
  person: Pick<Person, 'id'>,
  slug: string,
  id: string,
  paused: boolean,
): Promise<void> {
  await changed(deps, person, slug, id, 'update loops set paused = $3', [paused]);
  if (!paused) deps.wakeAt?.(nextReading(nowOf(deps)));
}

export async function loopSeen(
  deps: LoopsDeps,
  person: Pick<Person, 'id'>,
  slug: string,
  id: string,
): Promise<void> {
  await changed(deps, person, slug, id, 'update loops set seen_at = coalesce(seen_at, $3)', [
    nowOf(deps),
  ]);
}

export async function removeLoop(
  deps: LoopsDeps,
  person: Person,
  slug: string,
  id: string,
): Promise<void> {
  await changed(deps, person, slug, id, 'delete from loops');
  await journal(deps, person.id, person.login, 'loop.removed', slug);
}

/** The loops of a project, and all it takes to write one more. */
export async function readLoops(
  deps: LoopsDeps,
  person: Person,
  slug: string,
): Promise<LoopsResponse> {
  const project = await findProject(deps.db, person.id, slug);
  const [first, ...rest] = await Promise.all(
    MEASURE_PERIODS.map(async (days) => ({ days, read: await deps.figures(person, slug, days) })),
  );
  const { loops, others } = await withAccount(deps.db, person.id, async (c) => ({
    loops: (
      await c.query<LoopRow>(
        `select ${COLUMNS} from ${FROM} where l.project_id = $1 order by l.created_at, l.id`,
        [project.id],
      )
    ).rows,
    others: (
      await c.query<{ slug: string; name: string }>(
        `select slug, name from projects where account_id = $1 and id <> $2 and state = 'ready' order by name`,
        [person.id, project.id],
      )
    ).rows,
  }));
  const here = readable(first!.read);
  return {
    measures: here.map(({ id, key, name, unit, currency, better, source }) => ({
      id,
      key,
      name,
      unit,
      ...(currency ? { currency } : {}),
      better,
      source,
      days: [first!, ...rest].map(({ days, read }) => {
        const { now, before } = figuresOf(read, id);
        return { days, now, before };
      }),
    })),
    missing: first!.read.tool
      ? []
      : deps.offered.map(({ measure, tools }) => ({ name: measure.name, tools: [...tools] })),
    templates: templatesOf(here).filter(
      (one) => !loops.some((l) => l.measure === one.measure && l.test === one.test),
    ),
    others,
    loops: loops.map((row) => ({
      id: row.id,
      measure: row.measure,
      test: row.test,
      value: row.value,
      days: row.days,
      ask: row.ask,
      level: row.level,
      phrase: phraseOf(row, row.named),
      writtenIn: row.written_in,
      paused: row.paused,
      last:
        row.read_at && row.result
          ? {
              at: row.read_at.toISOString(),
              text: readingOf(row.named, row.now_value, row.before_value),
              result: row.result,
            }
          : null,
      firedAt: row.fired_at?.toISOString() ?? null,
      waits: waits(row),
      spec: row.spec_id
        ? { id: row.spec_id, number: row.spec_number!, state: row.spec_state! }
        : null,
    })),
    nextReadAt: nextReading(nowOf(deps)).toISOString(),
  };
}

const waits = (row: Pick<LoopRow, 'waiting_since' | 'seen_at'>) =>
  row.waiting_since !== null && row.seen_at === null;

/** What « tell me » told and the person has not seen yet, for « À décider ». */
export async function openLoops(deps: Pick<LoopsDeps, 'db'>, accountId: string) {
  return withAccount(deps.db, accountId, async (c) => {
    const found = await c.query<LoopRow & { slug: string; project: string; waiting_since: Date }>(
      `select l.*, p.slug, p.name as project from loops l join projects p on p.id = l.project_id
       where l.account_id = $1 and l.waiting_since is not null and l.seen_at is null and not l.paused`,
      [accountId],
    );
    return found.rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.project,
      since: row.waiting_since,
      subject: `${row.named.name[row.lang]} · ${readingOf(row.named, row.now_value, row.before_value)[row.lang]}`,
    }));
  });
}

/* ---- the daily reading ---- */

type Due = LoopRow & { slug: string; login: string };

/**
 * Reads what the loops watch, once a day at the full hour, one project after the other. Returns the next
 * reading, or null without any active loop. Run again the same day, it finds nothing to do.
 */
export async function runLoops(deps: LoopsDeps): Promise<Date | null> {
  const now = nowOf(deps);
  const { due, active } = await withSystem(deps.db, async (c) => {
    const rows = await c.query<Due>(
      `select ${COLUMNS}, p.slug, a.login from ${FROM}
         join projects p on p.id = l.project_id join accounts a on a.id = l.account_id
       where not l.paused order by l.project_id, l.created_at`,
    );
    const tick = lastReading(now);
    return {
      active: rows.rows.length,
      due: rows.rows.filter((row) => +(row.read_at ?? row.created_at) < +tick),
    };
  });
  const projects = new Map<string, Due[]>();
  for (const row of due)
    projects.set(row.project_id, [...(projects.get(row.project_id) ?? []), row]);
  for (const loops of projects.values())
    await readProject(deps, loops, now).catch((error) => deps.onFailure?.('loops_read', error));
  return active ? nextReading(now) : null;
}

async function readProject(deps: LoopsDeps, loops: readonly Due[], now: Date): Promise<void> {
  const { account_id, login, slug, project_id } = loops[0]!;
  const person = { id: account_id, login };
  for (const loop of loops) {
    // Kept for an hour by whoever reads them: several loops cost one reading.
    const read = await deps.figures(person, slug, loop.days);
    const figures = figuresOf(read, loop.measure);
    const result = resultOf(
      loop,
      loop.named.unit,
      figures.now,
      figures.before,
      covers(loop, figures.since, now),
    );
    const answered = answeredAt(loop);
    const open = loop.fired_at !== null && answered === null;
    const speaks = result === 'met' && !open && maySpeak(loop, answered, now);
    const kept = await withSystem(deps.db, (c) =>
      c.query(
        `update loops set read_at = $2, now_value = $3, before_value = $4, result = $5,
           armed = case when $5 = 'quiet' then true when $6 then false else armed end,
           fired_at = case when $6 then $2 else fired_at end,
           spec_id = case when $6 then null else spec_id end,
           waiting_since = case when $6 then null else waiting_since end,
           seen_at = case when $6 then null else seen_at end
         where id = $1 and not paused and created_at = $7`,
        [loop.id, now, figures.now, figures.before, result, speaks, loop.created_at],
      ),
    );
    // Changed, paused or removed by the person meanwhile: their word goes first.
    if (kept.rowCount && speaks) await speak(deps, person, slug, loop, figures, now);
  }
  deps.onMoved?.(project_id);
}

/** When what it said last was answered: seen by the person, or its spec ended. */
function answeredAt(row: Due): Date | null {
  if (row.seen_at) return row.seen_at;
  if (row.waiting_since) return null;
  if (!row.spec_id) return row.fired_at;
  return ENDED.includes(row.spec_state!) ? row.spec_updated : null;
}

async function speak(
  deps: LoopsDeps,
  person: Person,
  slug: string,
  loop: Due,
  figures: { now: number | null; before: number | null },
  now: Date,
): Promise<void> {
  await journal(deps, person.id, 'pono', 'loop.fired', slug);
  // Cut in the factory (056): the loop still tells the person.
  if (loop.level !== 'signal' && (await deps.hears?.(loop.project_id)) !== false)
    try {
      const request = requestOf(loop, loop.named, figures, loop.lang);
      const spec = await deps.propose(person, slug, request, loop.level);
      await withSystem(deps.db, (c) =>
        c.query('update loops set spec_id = $2 where id = $1', [loop.id, spec.id]),
      );
      return;
    } catch (error) {
      // No agent linked, no repository to read: the person still hears of it.
      if (!(error instanceof AppError)) deps.onFailure?.('loop_propose', error);
    }
  await withSystem(deps.db, (c) =>
    c.query('update loops set waiting_since = $2 where id = $1', [loop.id, now]),
  );
  await deps
    .onWaiting?.({ accountId: person.id, loopId: loop.id })
    .catch((error: unknown) => deps.onFailure?.('loop_notice', error));
}

/** The loops of a project as they are kept: no figure is read (spec 044). */
export async function keptLoops(
  db: Database,
  accountId: string,
  projectId: string,
): Promise<{ id: string; measure: string; phrase: { fr: string; en: string }; paused: boolean }[]> {
  const found = await withAccount(db, accountId, (c) =>
    c.query<LoopRow>(
      `select ${COLUMNS} from ${FROM} where l.project_id = $1 order by l.created_at, l.id`,
      [projectId],
    ),
  );
  return found.rows.map((row) => ({
    id: row.id,
    measure: row.measure,
    phrase: phraseOf(row, row.named),
    paused: row.paused,
  }));
}
