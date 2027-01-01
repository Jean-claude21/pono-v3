import {
  GoalLimits,
  goalPhrase,
  MEASURE_PERIODS,
  NewGoal,
  reached,
  targetFits,
  amountOf,
  valueText,
  type GoalsResponse,
} from '@pono/contracts';
import { figuresOf, nextReading, readable } from '@pono/loops';
import { AppError, recordJournal, withAccount, withSystem, type Database } from '@pono/platform';
import { findProject } from '@pono/projects';
import { dayFits, periodOf, type Named, type Step } from './domain.ts';
import { counting, uncounted } from './count.ts';
import type { GoalsDeps, Person } from './ports.ts';
import { attemptRows, COLUMNS, guardsOf, look, nowOf, triedOf, type GoalRow } from './rows.ts';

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
  const watch = (await deps.watch?.(person.id, project.id, goal.measure)) ?? null;
  const id = await withAccount(deps.db, person.id, async (c) => {
    const made = await c.query<{ id: string }>(
      `insert into goals (project_id, account_id, measure, named, target, days, tries, until, ask, level, lang,
         written_in, start_value, created_at, guards, least)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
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
        JSON.stringify(watch?.guards ?? []),
        watch?.least ? JSON.stringify(watch.least) : null,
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
  const attempts = await triedOf(deps, project.id, rows, tries);
  const countedBy = rows.flatMap((row) => (counting(row) ? [row.count_spec_id!] : []));
  const counted = countedBy.length
    ? await deps.onlineSince(project.id, countedBy)
    : new Map<string, Date>();
  const broken = rows[0]?.outcome === null && ((await deps.faulty?.(project.id)) ?? false);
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
      const { figures, seen, step } = look(row, reads, tried, at);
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
            // A count over 30 days does not stand on the same curve as one over 7.
            .filter((one) => one.measured && (!one.long || row.named.unit === 'share'))
            .map((one) => ({ number: one.number, value: one.after_value })),
          now: running ? figures.now : row.now_value,
          aim: row.named.unit === 'share' ? row.target / 100 : row.target,
        },
        outcome: row.outcome,
        endedAt: row.ended_at?.toISOString() ?? null,
        unseen: unseen(row),
        waits: running ? waitOf(row, step, broken) : null,
        waitsUntil:
          running && step.kind !== 'end' && 'until' in step
            ? (step.until?.toISOString() ?? null)
            : null,
        guards: guardsOf(row, reads, at).map((guard) => ({
          measure: guard.measure,
          says: guard.says,
          now: guard.said.now,
          state: guard.state,
        })),
        least: row.least && { name: row.least.name, value: row.least.value, seen },
        uncounted: running ? uncounted(deps, row, reads.get(row.days)!).map((one) => one.name) : [],
        counting: counting(row)
          ? {
              id: row.count_spec_id!,
              number: row.count_number!,
              state: row.count_state!,
              online: counted.has(row.count_spec_id!),
            }
          : null,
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
          days: periodOf(row, one),
          verdict: one.verdict,
          guard: one.guard && {
            says: one.guard.says,
            before: one.guard.before,
            now: one.guard.now,
          },
          choice: one.choice,
          asks: one.asks,
          undo:
            one.choice === 'undone'
              ? {
                  spec: one.undo_spec_id
                    ? { id: one.undo_spec_id, number: one.undo_number!, state: one.undo_state! }
                    : null,
                  wentBack: one.went_back,
                }
              : null,
        })),
        createdAt: row.created_at.toISOString(),
      };
    }),
    nextReadAt: nextReading(at).toISOString(),
  };
}

/** The person cut the figures in the factory: kept as a failure that is nobody's fault (056). */
export const CUT = 'cut';
/** A fault online goes before the goal: kept the same way, and it is nobody's failure (074). */
export const FAULT = 'fault';
/** A change made something worse and waits for the person's word. */
export const CHOICE = 'choice';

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
function waitOf(row: GoalRow, step: Step, broken: boolean) {
  if (step.kind === 'wait') return step.for;
  if (step.kind === 'lengthen') return 'effect';
  if (step.kind !== 'try') return 'next';
  if (broken) return 'fault';
  if (!row.failure || row.failure === FAULT || row.failure === CHOICE) return 'next';
  return row.failure === CUT ? 'cut' : 'failure';
}

const TOLD = {
  fr: {
    reached: 'but atteint',
    tries: 'essais épuisés',
    date: 'date passée',
    failure: 'la spec suivante n’a pas pu être proposée',
    choice: 'un changement à garder ou à retirer',
  },
  en: {
    reached: 'goal reached',
    tries: 'no try left',
    date: 'past its day',
    failure: 'the next spec could not be proposed',
    choice: 'a change to keep or take back',
  },
};

/** What ended, or cannot go on, and the person has not seen yet, for « À décider ». */
export async function openGoals(deps: Pick<GoalsDeps, 'db'>, accountId: string) {
  return withAccount(deps.db, accountId, async (c) => {
    const found = await c.query<GoalRow & { slug: string; project: string }>(
      `select ${COLUMNS}, p.slug, p.name as project from goals g join projects p on p.id = g.project_id
       where g.account_id = $1 and (g.seen_at is null or (g.outcome is null and g.failure = $2))
         and (g.outcome is not null or g.failed_at is not null)`,
      [accountId, CHOICE],
    );
    return found.rows.map((row) => {
      const why =
        row.outcome === null || row.outcome === 'stopped'
          ? row.failure === CHOICE
            ? CHOICE
            : 'failure'
          : row.outcome;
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
       where t.account_id = $1 and t.spec_id is not null and t.after_at is null and t.choice is distinct from 'undone' and g.outcome is null`,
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
