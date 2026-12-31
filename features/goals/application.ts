import {
  GoalLimits,
  goalPhrase,
  MEASURE_PERIODS,
  NewGoal,
  reached,
  targetFits,
  amountOf,
  valueText,
  type GoalSentence,
  type GoalsResponse,
  type MeasuresResponse,
} from '@pono/contracts';
import { covers, figuresOf, lastReading, nextReading, readable } from '@pono/loops';
import {
  AppError,
  recordJournal,
  withAccount,
  withSystem,
  type Database,
  type Scoped,
} from '@pono/platform';
import { findProject } from '@pono/projects';
import {
  DAY,
  dayFits,
  dropped,
  stepOf,
  tryOf,
  type Attempt,
  type Named,
  type Outcome,
  type Step,
} from './domain.ts';
import type { GoalsDeps, Person } from './ports.ts';

interface GoalRow extends GoalSentence {
  id: string;
  project_id: string;
  account_id: string;
  named: Named;
  lang: 'fr' | 'en';
  written_in: 'console' | 'assistant';
  start_value: number | null;
  read_at: Date | null;
  now_value: number | null;
  failure: string | null;
  failed_at: Date | null;
  outcome: Outcome | null;
  ended_at: Date | null;
  seen_at: Date | null;
  created_at: Date;
}
interface AttemptRow {
  created_at: Date;
  id: string;
  goal_id: string;
  spec_id: string | null;
  number: number;
  title: string;
  before_value: number | null;
  after_value: number | null;
  after_at: Date | null;
  spec_number: string | null;
  spec_state: string | null;
}
type Tried = AttemptRow & Attempt;

const COLUMNS = `g.id, g.project_id, g.account_id, g.measure, g.named, g.target, g.days, g.tries,
  to_char(g.until, 'YYYY-MM-DD') as until, g.ask, g.level, g.lang, g.written_in, g.start_value, g.read_at,
  g.now_value, g.failure, g.failed_at, g.outcome, g.ended_at, g.seen_at, g.created_at`;

const nowOf = (deps: Pick<GoalsDeps, 'now'>) => deps.now?.() ?? new Date();

const attemptRows = async (c: Scoped, goalIds: readonly string[]): Promise<AttemptRow[]> => {
  const found = await c.query<AttemptRow>(
    `select t.*, s.number as spec_number, s.state as spec_state
     from goal_attempts t left join specs s on s.id = t.spec_id
     where t.goal_id = any ($1::uuid[]) order by t.goal_id, t.number`,
    [goalIds],
  );
  return found.rows;
};

/** Asked once the rows are read: a connection held while asking for another blocks a full pool. */
async function triedOf(
  deps: Pick<GoalsDeps, 'onlineSince'>,
  projectId: string,
  rows: readonly AttemptRow[],
): Promise<Map<string, Tried[]>> {
  const online = await deps.onlineSince(
    projectId,
    rows.flatMap((row) => row.spec_id ?? []),
  );
  const kept = new Map<string, Tried[]>();
  for (const row of rows)
    kept.set(row.goal_id, [
      ...(kept.get(row.goal_id) ?? []),
      {
        ...row,
        state: row.spec_state,
        onlineAt: (row.spec_id && online.get(row.spec_id)) || null,
        measured: row.after_at !== null,
      },
    ]);
  return kept;
}

/** What the goal does with these figures, read as the loops read them. */
function look(goal: GoalRow, read: MeasuresResponse, attempts: readonly Tried[], at: Date) {
  const figures = figuresOf(read, goal.measure);
  // « Down to » is only true once the whole period is measured, and a first try needs its start.
  const covered = covers({ test: 'below', days: goal.days }, figures.since, at);
  const step = stepOf(goal, figures.now, covered, attempts, at);
  if (step.kind === 'wait' && step.for === 'early' && figures.since)
    step.until = new Date(+figures.since + goal.days * DAY);
  return { figures, step };
}

/** Keeps a goal as said by the person; what it lacks to be one is said before. */
export async function writeGoal(
  deps: GoalsDeps,
  person: Person,
  slug: string,
  input: unknown,
  writtenIn: 'console' | 'assistant',
): Promise<{ id: string; phrase: { fr: string; en: string } }> {
  const project = await findProject(deps.db, person.id, slug);
  const parsed = NewGoal.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_goal', 400);
  const goal = parsed.data;
  if (!dayFits(goal.until, nowOf(deps))) throw new AppError('goal_day', 400);
  const read = await deps.figures(person, slug, goal.days);
  if (!read.live) throw new AppError('goal_offline', 409);
  const measure = readable(read).find((m) => m.id === goal.measure);
  if (!measure) throw new AppError('goal_measure', 409);
  const named: Named = {
    name: measure.name,
    unit: measure.unit,
    better: measure.better,
    ...(measure.currency ? { currency: measure.currency } : {}),
  };
  if (!targetFits(named, goal.target)) throw new AppError('goal_target', 400);
  const { now } = figuresOf(read, goal.measure);
  if (now !== null && reached(named, goal.target, now)) throw new AppError('goal_reached', 409);
  const id = await withAccount(deps.db, person.id, async (c) => {
    const made = await c.query<{ id: string }>(
      `insert into goals (project_id, account_id, measure, named, target, days, tries, until, ask, level, lang,
         written_in, start_value, created_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       on conflict (project_id) where outcome is null do nothing returning id`,
      [
        project.id,
        person.id,
        goal.measure,
        JSON.stringify(named),
        goal.target,
        goal.days,
        goal.tries,
        goal.until,
        goal.ask,
        goal.level,
        goal.locale,
        writtenIn,
        now,
        nowOf(deps),
      ],
    );
    if (!made.rows[0]) throw new AppError('goal_running', 409);
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: 'goal.written',
      subject: slug,
      data: {},
    });
    return made.rows[0].id;
  });
  deps.wakeAt?.(nextReading(nowOf(deps)));
  deps.onMoved?.(project.id);
  return { id, phrase: goalPhrase(goal, named) };
}

async function changed(
  deps: Pick<GoalsDeps, 'db' | 'onMoved'>,
  person: Pick<Person, 'id'>,
  slug: string,
  id: string,
  set: string,
  where: string,
  values: unknown[] = [],
): Promise<void> {
  const project = await findProject(deps.db, person.id, slug);
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError('not_found', 404);
  const done = await withAccount(deps.db, person.id, (c) =>
    c.query(`${set} where project_id = $1 and id = $2 and ${where}`, [project.id, id, ...values]),
  );
  if (!done.rowCount) throw new AppError('not_found', 404);
  deps.onMoved?.(project.id);
}

/** The two ways it stops may be moved while it runs; the figure and the target are another goal. */
export async function moveLimits(
  deps: GoalsDeps,
  person: Person,
  slug: string,
  id: string,
  input: unknown,
): Promise<void> {
  const parsed = GoalLimits.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_goal', 400);
  if (!dayFits(parsed.data.until, nowOf(deps))) throw new AppError('goal_day', 400);
  await changed(
    deps,
    person,
    slug,
    id,
    'update goals set tries = $3, until = $4',
    'outcome is null',
    [parsed.data.tries, parsed.data.until],
  );
}

/** The person's own stop: nothing to tell them. The spec under way stays theirs to decide. */
export const stopGoal = (deps: GoalsDeps, person: Person, slug: string, id: string) =>
  changed(
    deps,
    person,
    slug,
    id,
    `update goals set outcome = 'stopped', ended_at = $3, seen_at = $3`,
    'outcome is null',
    [nowOf(deps)],
  );

export const goalSeen = (deps: GoalsDeps, person: Person, slug: string, id: string) =>
  changed(deps, person, slug, id, 'update goals set seen_at = $3', 'true', [nowOf(deps)]);

/** Only one that ended: a running one is stopped first. */
export const removeGoal = (deps: GoalsDeps, person: Person, slug: string, id: string) =>
  changed(deps, person, slug, id, 'delete from goals', 'outcome is not null');

const unseen = (row: Pick<GoalRow, 'outcome' | 'failed_at' | 'seen_at'>) =>
  row.seen_at === null && (row.outcome !== null || row.failed_at !== null);

/** The goals of a project, the running one first, and all it takes to write one. */
export async function readGoals(
  deps: GoalsDeps,
  person: Person,
  slug: string,
): Promise<GoalsResponse> {
  const project = await findProject(deps.db, person.id, slug);
  const at = nowOf(deps);
  const reads = new Map(
    await Promise.all(
      MEASURE_PERIODS.map(async (days) => [days, await deps.figures(person, slug, days)] as const),
    ),
  );
  const { rows, tries } = await withAccount(deps.db, person.id, async (c) => {
    const found = await c.query<GoalRow>(
      `select ${COLUMNS} from goals g where g.project_id = $1
       order by (g.outcome is null) desc, g.created_at desc limit 20`,
      [project.id],
    );
    const ids = found.rows.map((row) => row.id);
    return { rows: found.rows, tries: await attemptRows(c, ids) };
  });
  const attempts = await triedOf(deps, project.id, tries);
  const first = reads.get(MEASURE_PERIODS[0])!;
  return {
    measures: readable(first).map(({ id, key, name, unit, currency, better, source }) => ({
      id,
      key,
      name,
      unit,
      ...(currency ? { currency } : {}),
      better,
      source,
      days: MEASURE_PERIODS.map((days) => {
        const { now, before } = figuresOf(reads.get(days)!, id);
        return { days, now, before };
      }),
    })),
    missing: first.tool
      ? []
      : deps.offered.map(({ measure, tools }) => ({ name: measure.name, tools: [...tools] })),
    goals: rows.map((row) => {
      const tried = attempts.get(row.id) ?? [];
      const { figures, step } = look(row, reads.get(row.days)!, tried, at);
      const running = row.outcome === null;
      return {
        id: row.id,
        measure: row.measure,
        target: row.target,
        days: row.days,
        tries: row.tries,
        until: row.until,
        ask: row.ask,
        level: row.level,
        phrase: goalPhrase(row, row.named),
        writtenIn: row.written_in,
        unit: row.named.unit,
        start: valueText(row.named, row.start_value),
        now: valueText(row.named, running ? figures.now : row.now_value),
        aim: {
          fr: amountOf(row.target, row.named, 'fr'),
          en: amountOf(row.target, row.named, 'en'),
        },
        curve: {
          start: row.start_value,
          tries: tried
            .filter((one) => one.measured)
            .map((one) => ({ number: one.number, value: one.after_value })),
          now: running ? figures.now : row.now_value,
          aim: row.named.unit === 'share' ? row.target / 100 : row.target,
        },
        outcome: row.outcome,
        endedAt: row.ended_at?.toISOString() ?? null,
        unseen: unseen(row),
        waits: running ? waitOf(row, step) : null,
        waitsUntil: running && step.kind === 'wait' ? (step.until?.toISOString() ?? null) : null,
        attempts: tried.map((one) => ({
          number: one.number,
          title: one.title,
          spec: one.spec_id
            ? { id: one.spec_id, number: one.spec_number!, state: one.spec_state! }
            : null,
          at: one.created_at.toISOString(),
          onlineAt: one.onlineAt?.toISOString() ?? null,
          before: valueText(row.named, one.before_value),
          after: valueText(row.named, one.after_value),
          measured: one.measured,
        })),
        createdAt: row.created_at.toISOString(),
      };
    }),
    nextReadAt: nextReading(at).toISOString(),
  };
}

/** The person cut the figures in the factory: kept as a failure that is nobody's fault (056). */
const CUT = 'cut';

/** The person changed what the factory listens to: a goal stopped by it waits for its next reading. */
export async function goalsHeard(deps: Pick<GoalsDeps, 'db' | 'hears'>, projectId: string) {
  if ((await deps.hears?.(projectId)) === false) return;
  await withSystem(deps.db, (c) =>
    c.query('update goals set failure = null where project_id = $1 and failure = $2', [
      projectId,
      CUT,
    ]),
  );
}

/** Said to the person: what it does at the next reading is « next ». */
const waitOf = (row: GoalRow, step: Step) =>
  step.kind === 'wait'
    ? step.for
    : step.kind === 'try' && row.failure
      ? row.failure === CUT
        ? 'cut'
        : 'failure'
      : 'next';

const TOLD = {
  fr: {
    reached: 'but atteint',
    tries: 'essais épuisés',
    date: 'date passée',
    failure: 'la spec suivante n’a pas pu être proposée',
  },
  en: {
    reached: 'goal reached',
    tries: 'no try left',
    date: 'past its day',
    failure: 'the next spec could not be proposed',
  },
};

/** What ended, or cannot go on, and the person has not seen yet, for « À décider ». */
export async function openGoals(deps: Pick<GoalsDeps, 'db'>, accountId: string) {
  return withAccount(deps.db, accountId, async (c) => {
    const found = await c.query<GoalRow & { slug: string; project: string }>(
      `select ${COLUMNS}, p.slug, p.name as project from goals g join projects p on p.id = g.project_id
       where g.account_id = $1 and g.seen_at is null and (g.outcome is not null or g.failed_at is not null)`,
      [accountId],
    );
    return found.rows.map((row) => {
      const why = row.outcome === null || row.outcome === 'stopped' ? 'failure' : row.outcome;
      return {
        id: row.id,
        slug: row.slug,
        name: row.project,
        since: (row.ended_at ?? row.failed_at)!,
        subject: `${row.named.name[row.lang]} ${valueText(row.named, row.now_value)[row.lang]} / ${amountOf(row.target, row.named, row.lang)} · ${TOLD[row.lang][why]}`,
      };
    });
  });
}

/** The tries of running goals whose effect is still to be read, for the board (071). */
export async function readMeasuring(
  deps: Pick<GoalsDeps, 'db'>,
  accountId: string,
): Promise<string[]> {
  return withAccount(deps.db, accountId, async (c) => {
    const found = await c.query<{ spec_id: string }>(
      `select t.spec_id from goal_attempts t join goals g on g.id = t.goal_id
       where t.account_id = $1 and t.spec_id is not null and t.after_at is null and g.outcome is null`,
      [accountId],
    );
    return found.rows.map((row) => row.spec_id);
  });
}

/** The tries whose effect was read, for the board (spec 053): what the figure was, and what it became. */
export async function readEffects(deps: Pick<GoalsDeps, 'db'>, accountId: string) {
  return withAccount(deps.db, accountId, async (c) => {
    const found = await c.query<{
      spec_id: string;
      before_value: number | null;
      after_value: number | null;
      after_at: Date;
      named: Named;
      target: number;
      days: number;
    }>(
      `select t.spec_id, t.before_value, t.after_value, t.after_at, g.named, g.target, g.days
       from goal_attempts t join goals g on g.id = t.goal_id
       where t.account_id = $1 and t.spec_id is not null and t.after_at is not null`,
      [accountId],
    );
    return found.rows.map((row) => ({
      specId: row.spec_id,
      at: row.after_at,
      name: row.named.name,
      unit: row.named.unit,
      currency: row.named.currency,
      better: row.named.better,
      days: row.days,
      target: row.target,
      before: row.before_value,
      after: row.after_value,
      reached: row.after_value !== null && reached(row.named, row.target, row.after_value),
    }));
  });
}

/* ---- the daily reading ---- */

type Due = GoalRow & { slug: string; login: string };

/**
 * Looks at the running goals once a day, at the hour of the loops: the figures are read once for both.
 * Returns the next reading, or null without any running goal. Run again the same day, it does nothing.
 */
export async function runGoals(deps: GoalsDeps): Promise<Date | null> {
  const at = nowOf(deps);
  const running = await withSystem(
    deps.db,
    async (c) =>
      (
        await c.query<Due>(
          `select ${COLUMNS}, p.slug, a.login from goals g
             join projects p on p.id = g.project_id join accounts a on a.id = g.account_id
           where g.outcome is null order by g.created_at`,
        )
      ).rows,
  );
  const tick = lastReading(at);
  let left = running.length;
  for (const goal of running) {
    if (+(goal.read_at ?? goal.created_at) >= +tick) continue;
    try {
      if (await advance(deps, goal, at)) left -= 1;
    } catch (error) {
      deps.onFailure?.('goals_read', error);
    }
  }
  return left ? nextReading(at) : null;
}

/** One goal, one day. Says whether it ended. */
async function advance(deps: GoalsDeps, goal: Due, at: Date): Promise<boolean> {
  const person = { id: goal.account_id, login: goal.login };
  const read = await deps.figures(person, goal.slug, goal.days);
  const rows = await withSystem(deps.db, (c) => attemptRows(c, [goal.id]));
  const tried = (await triedOf(deps, goal.project_id, rows)).get(goal.id) ?? [];
  let { figures, step } = look(goal, read, tried, at);
  const last = tried.at(-1);
  // The person may have stopped it or moved its limits meanwhile: their word goes first.
  const mine = await withSystem(deps.db, async (c) => {
    const kept = await c.query(
      `update goals set read_at = $2, now_value = $3, start_value = coalesce(start_value, $3)
       where id = $1 and outcome is null and tries = $4 and until = $5`,
      [goal.id, at, figures.now, goal.tries, goal.until],
    );
    if (!kept.rowCount) return false;
    // Until the spec is online, each reading is the « before » of its effect; the one that ends it is not.
    if (last && step.kind !== 'end' && !last.onlineAt && !dropped(last) && figures.now !== null)
      await c.query('update goal_attempts set before_value = $2 where id = $1', [
        last.id,
        figures.now,
      ]);
    if (last && measurable(goal, last, at) && figures.now !== null)
      await c.query('update goal_attempts set after_value = $2, after_at = $3 where id = $1', [
        last.id,
        figures.now,
        at,
      ]);
    return true;
  });
  if (!mine) return false;
  if (step.kind === 'measure') {
    Object.assign(last!, { measured: true, after_value: figures.now, after_at: at });
    ({ figures, step } = look(goal, read, tried, at));
  }
  if (step.kind === 'end') {
    await end(deps, goal, step.outcome, at);
    return true;
  }
  if (step.kind === 'try') {
    // Cut in the factory (056): it goes on reading, and proposes nothing. Their choice: no notice.
    if ((await deps.hears?.(goal.project_id)) === false)
      await withSystem(deps.db, (c) =>
        c.query(
          'update goals set failure = $2, failed_at = null where id = $1 and outcome is null',
          [goal.id, CUT],
        ),
      );
    else await propose(deps, person, goal, figures, tried, at);
  }
  deps.onMoved?.(goal.project_id);
  return false;
}

const measurable = (goal: GoalRow, last: Tried, at: Date) =>
  !last.measured &&
  last.onlineAt !== null &&
  +at - +last.onlineAt >= goal.days * 86_400_000 &&
  !dropped(last);

async function end(deps: GoalsDeps, goal: Due, outcome: Outcome, at: Date): Promise<void> {
  const done = await withSystem(deps.db, async (c) => {
    const kept = await c.query(
      `update goals set outcome = $2, ended_at = $3, seen_at = null, failure = null, failed_at = null
       where id = $1 and outcome is null`,
      [goal.id, outcome, at],
    );
    if (kept.rowCount)
      await recordJournal(c, {
        accountId: goal.account_id,
        actor: 'pono',
        kind: 'goal.ended',
        subject: goal.slug,
        data: { outcome },
      });
    return kept.rowCount;
  });
  if (!done) return;
  deps.onMoved?.(goal.project_id);
  await tell(deps, goal);
}

async function propose(
  deps: GoalsDeps,
  person: Person,
  goal: Due,
  figures: { now: number | null; before: number | null },
  tried: readonly Tried[],
  at: Date,
): Promise<void> {
  const input = tryOf(
    goal,
    goal.named,
    figures,
    tried.map((one) => ({
      number: one.number,
      title: one.title,
      before: one.before_value,
      after: one.after_value,
      dropped: dropped(one),
    })),
  );
  try {
    const spec = await deps.propose(
      person,
      goal.slug,
      input,
      goal.level === 'build' ? 'build' : 'propose',
    );
    await withSystem(deps.db, async (c) => {
      await c.query(
        `insert into goal_attempts (goal_id, account_id, spec_id, number, title, before_value, created_at)
         values ($1, $2, $3, $4, $5, $6, $7)`,
        [goal.id, goal.account_id, spec.id, tried.length + 1, input.title, figures.now, at],
      );
      await c.query(
        'update goals set failure = null, failed_at = null, seen_at = null where id = $1',
        [goal.id],
      );
    });
  } catch (error) {
    if (!(error instanceof AppError)) deps.onFailure?.('goal_propose', error);
    const code = error instanceof AppError ? error.code : 'failed';
    // Told once: the next day tries again without a word.
    const first = await withSystem(deps.db, (c) =>
      c.query(
        `update goals set failure = $2, failed_at = $3, seen_at = null
         where id = $1 and outcome is null and failure is distinct from $2`,
        [goal.id, code, at],
      ),
    );
    if (first.rowCount) await tell(deps, goal);
  }
}

const tell = async (deps: GoalsDeps, goal: Due) =>
  deps
    .onWaiting?.({ accountId: goal.account_id, goalId: goal.id })
    .catch((error: unknown) => deps.onFailure?.('goal_notice', error));

/** The goal that runs, as it is kept: no figure is read (spec 044). */
export async function keptGoal(
  db: Database,
  accountId: string,
  projectId: string,
): Promise<{ id: string; measure: string; phrase: { fr: string; en: string } } | null> {
  const found = await withAccount(db, accountId, (c) =>
    c.query<GoalRow>(
      `select ${COLUMNS} from goals g where g.project_id = $1 and g.outcome is null`,
      [projectId],
    ),
  );
  const row = found.rows[0];
  return row ? { id: row.id, measure: row.measure, phrase: goalPhrase(row, row.named) } : null;
}
