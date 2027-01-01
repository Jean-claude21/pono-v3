import {
  valueText,
  type GoalSentence,
  type LoopSentence,
  type Measure,
  type MeasuresResponse,
} from '@pono/contracts';
import { covers, figuresOf, resultOf } from '@pono/loops';
import type { Scoped } from '@pono/platform';
import {
  accuses,
  DAY,
  LONG,
  stepOf,
  volumeOf,
  type Attempt,
  type Least,
  type Named,
  type Outcome,
  type Verdict,
  type Volume,
} from './domain.ts';
import type { GoalsDeps, Guard } from './ports.ts';

type Both = Record<'fr' | 'en', string>;

export interface GoalRow extends GoalSentence {
  id: string;
  project_id: string;
  account_id: string;
  named: Named;
  lang: 'fr' | 'en';
  written_in: 'console' | 'assistant' | 'pono';
  start_value: number | null;
  read_at: Date | null;
  now_value: number | null;
  failure: string | null;
  failed_at: Date | null;
  outcome: Outcome | null;
  ended_at: Date | null;
  seen_at: Date | null;
  created_at: Date;
  guards: Guard[];
  least: (Least & { name: Both }) | null;
  count_spec_id: string | null;
  count_number: string | null;
  count_state: string | null;
}

export interface Broken {
  measure: string;
  says: Both;
  before: Both;
  now: Both;
  value: number;
  at: string;
}

export interface AttemptRow {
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
  long: boolean;
  verdict: Verdict | null;
  guard: Broken | null;
  known: Record<string, number>;
  choice: 'kept' | 'undone' | null;
  undo_spec_id: string | null;
  undo_number: string | null;
  undo_state: string | null;
  went_back: boolean;
}
export type Tried = AttemptRow & Attempt & { asks: boolean };

export const COLUMNS = `g.id, g.project_id, g.account_id, g.measure, g.named, g.target, g.days, g.tries,
  to_char(g.until, 'YYYY-MM-DD') as until, g.ask, g.level, g.lang, g.written_in, g.start_value, g.read_at,
  g.now_value, g.failure, g.failed_at, g.outcome, g.ended_at, g.seen_at, g.created_at, g.guards, g.least,
  g.count_spec_id, (select s.number from specs s where s.id = g.count_spec_id) as count_number,
  (select s.state from specs s where s.id = g.count_spec_id) as count_state`;

export const nowOf = (deps: Pick<GoalsDeps, 'now'>) => deps.now?.() ?? new Date();

/** A goal that knows what must not get worse, or what it takes to conclude, asks when a change harms. */
export const watched = (goal: Pick<GoalRow, 'guards' | 'least'>) =>
  goal.guards.length > 0 || goal.least !== null;

export const attemptRows = async (c: Scoped, goalIds: readonly string[]): Promise<AttemptRow[]> => {
  const found = await c.query<AttemptRow>(
    `select t.*, s.number as spec_number, s.state as spec_state,
       u.number as undo_number, u.state as undo_state
     from goal_attempts t left join specs s on s.id = t.spec_id left join specs u on u.id = t.undo_spec_id
     where t.goal_id = any ($1::uuid[]) order by t.goal_id, t.number`,
    [goalIds],
  );
  return found.rows;
};

/** Asked once the rows are read: a connection held while asking for another blocks a full pool. */
export async function triedOf(
  deps: Pick<GoalsDeps, 'onlineSince'>,
  projectId: string,
  goals: readonly Pick<GoalRow, 'id' | 'guards' | 'least'>[],
  rows: readonly AttemptRow[],
): Promise<Map<string, Tried[]>> {
  const online = await deps.onlineSince(
    projectId,
    rows.flatMap((row) => [row.spec_id, row.undo_spec_id].filter((id) => id !== null)),
  );
  const asking = new Set(goals.filter(watched).map((goal) => goal.id));
  const kept = new Map<string, Tried[]>();
  for (const row of rows) {
    // Out of the code, and out of what people see.
    const out =
      row.undo_state === null ||
      row.undo_state === 'abandoned' ||
      (row.undo_state === 'on_staging' &&
        (row.went_back || (row.undo_spec_id !== null && online.has(row.undo_spec_id))));
    kept.set(row.goal_id, [
      ...(kept.get(row.goal_id) ?? []),
      {
        ...row,
        state: row.spec_state,
        onlineAt: (row.spec_id && online.get(row.spec_id)) || null,
        measured: row.after_at !== null,
        asks:
          asking.has(row.goal_id) &&
          row.choice === null &&
          (row.guard !== null || row.verdict === 'worse'),
        undone: row.choice === 'undone' ? (out ? 'done' : 'moving') : null,
      },
    ]);
  }
  return kept;
}

export type Reads = ReadonlyMap<number, MeasuresResponse>;

/** Where each guard stands today. */
export function guardsOf(goal: Pick<GoalRow, 'guards' | 'days'>, reads: Reads, at: Date) {
  const read = reads.get(goal.days)!;
  return goal.guards.map((guard) => {
    const { measure, now, before, since } = figuresOf(read, guard.measure);
    const sentence = { ...guard, days: goal.days } as Pick<LoopSentence, 'test' | 'value' | 'days'>;
    const result = measure
      ? resultOf(sentence, measure.unit, now, before, covers(sentence, since, at))
      : 'unknown';
    const named: Named = measure ?? {
      name: guard.says,
      unit: 'count' as Measure['unit'],
      better: 'down',
    };
    return {
      ...guard,
      now,
      before,
      said: { now: valueText(named, now), before: valueText(named, before) },
      state:
        result === 'met'
          ? ('broken' as const)
          : now === null
            ? ('unknown' as const)
            : ('ok' as const),
    };
  });
}
export type GuardNow = ReturnType<typeof guardsOf>[number];

/** The guards broken today, for a change that is not online yet: they were broken without it. */
export const knownOf = (guards: readonly GuardNow[]): Record<string, number> =>
  Object.fromEntries(
    guards.flatMap((g) => (g.state === 'broken' && g.now !== null ? [[g.measure, g.now]] : [])),
  );

/** The first guard that got worse since the change is online. */
export const harmed = (
  guards: readonly GuardNow[],
  known: Record<string, number>,
): GuardNow | null =>
  guards.find(
    (g) => g.state === 'broken' && g.now !== null && accuses(g.test, known[g.measure], g.now),
  ) ?? null;

/** What the goal does with these figures, read as the loops read them. */
export function look(goal: GoalRow, reads: Reads, attempts: readonly Tried[], at: Date) {
  const read = reads.get(goal.days)!;
  const figures = { ...figuresOf(read, goal.measure) };
  const longRead = reads.get(LONG);
  const long = longRead ? figuresOf(longRead, goal.measure) : figures;
  const { least } = goal;
  const volumes = least ? figuresOf(read, least.measure) : null;
  const seen = volumes?.now ?? null;
  // One visit that signed up is not « 100 % before »: too few to compare with (076).
  if (least && (volumes?.before ?? 0) < least.value) figures.before = null;
  const volume: Volume = volumeOf(
    goal,
    seen,
    least && longRead ? figuresOf(longRead, least.measure).now : null,
  );
  // « Down to » is only true once the whole period is measured, and a first try needs its start.
  const covered = covers({ test: 'below', days: goal.days }, figures.since, at);
  const step = stepOf(
    goal,
    figures.now,
    covered,
    attempts,
    at,
    volume,
    volume === 'long' && goal.named.unit === 'share' ? long.now : figures.now,
  );
  if (step.kind === 'wait' && step.for === 'early' && figures.since)
    step.until = new Date(+figures.since + goal.days * DAY);
  return { figures, long, seen, volume, step };
}
