import { lastReading, nextReading } from '@pono/loops';
import { AppError, recordJournal, withSystem, type Scoped } from '@pono/platform';
import { CHOICE, CUT, FAULT } from './application.ts';
import { DAY, dropped, LONG, periodOf, tryOf, verdictOf, type Outcome } from './domain.ts';
import type { GoalsDeps, Person } from './ports.ts';
import {
  attemptRows,
  COLUMNS,
  guardsOf,
  harmed,
  knownOf,
  look,
  nowOf,
  triedOf,
  watched,
  type GoalRow,
  type Tried,
} from './rows.ts';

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
  // The long period is only read by a goal that knows how much it takes to conclude.
  const periods = goal.least ? [...new Set([goal.days, LONG])] : [goal.days];
  const reads = new Map(
    await Promise.all(
      periods.map(
        async (days) => [days, await deps.figures(person, goal.slug, days as 7 | 30)] as const,
      ),
    ),
  );
  const rows = await withSystem(deps.db, (c) => attemptRows(c, [goal.id]));
  const tried = (await triedOf(deps, goal.project_id, [goal], rows)).get(goal.id) ?? [];
  let seen = look(goal, reads, tried, at);
  const last = tried.at(-1);
  const guards = guardsOf(goal, reads, at);
  const running = last && !dropped(last) && !last.undone ? last : null;
  // Broken since the change is online, and not before it: the person decides, whatever the goal does.
  const harm =
    running?.onlineAt && !running.asks && !running.measured ? harmed(guards, running.known) : null;
  const measuring = !harm && seen.step.kind === 'measure' ? running : null;
  // The person may have stopped it or moved its limits meanwhile: their word goes first.
  const mine = await withSystem(deps.db, async (c) => {
    const kept = await c.query(
      `update goals set read_at = $2, now_value = $3, start_value = coalesce(start_value, $3)
       where id = $1 and outcome is null and tries = $4 and until = $5`,
      [goal.id, at, seen.figures.now, goal.tries, goal.until],
    );
    if (!kept.rowCount) return false;
    // Until the spec is online, each reading is the « before » of its effect; the one that ends it is not.
    if (running && seen.step.kind !== 'end' && !running.onlineAt)
      await c.query(
        'update goal_attempts set before_value = coalesce($2, before_value), known = $3 where id = $1',
        [running.id, seen.figures.now, JSON.stringify(knownOf(guards))],
      );
    if (running && harm)
      await c.query('update goal_attempts set guard = $2, choice = null where id = $1', [
        running.id,
        JSON.stringify({
          measure: harm.measure,
          says: harm.says,
          before: harm.said.before,
          now: harm.said.now,
          value: harm.now,
          at: at.toISOString(),
        }),
      ]);
    if (running && !harm && seen.step.kind === 'lengthen')
      await c.query('update goal_attempts set long = true where id = $1', [running.id]);
    // A target reached the very day the effect can be read: it is read all the same.
    const due =
      measuring ??
      (!harm && running && seen.step.kind === 'end' && measurable(goal, running, at)
        ? running
        : null);
    if (due) await keepEffect(c, goal, due, seen, at);
    return true;
  });
  if (!mine) return false;
  if (harm) Object.assign(last!, { guard: harm, choice: null, asks: true });
  if (harm || measuring) seen = look(goal, reads, tried, at);
  const { figures, step } = seen;
  if (step.kind === 'end') {
    await end(deps, goal, step.outcome, at);
    return true;
  }
  if (step.kind === 'wait' && step.for === 'choice') await waitsForChoice(deps, goal, at);
  if (step.kind === 'try') {
    // Cut in the factory (056): it goes on reading, and proposes nothing. Their choice: no notice.
    const held =
      (await deps.hears?.(goal.project_id)) === false
        ? CUT
        : (await deps.faulty?.(goal.project_id))
          ? FAULT
          : null;
    if (held)
      await withSystem(deps.db, (c) =>
        c.query(
          'update goals set failure = $2, failed_at = null where id = $1 and outcome is null',
          [goal.id, held],
        ),
      );
    else await propose(deps, person, goal, figures, knownOf(guards), tried, at);
  }
  deps.onMoved?.(goal.project_id);
  return false;
}

const measurable = (goal: GoalRow, last: Tried, at: Date) =>
  !last.measured &&
  !last.asks &&
  last.onlineAt !== null &&
  +at - +last.onlineAt >= periodOf(goal, last) * DAY;

/** The effect of a change, and what can be said of it. */
async function keepEffect(
  c: Scoped,
  goal: Due,
  last: Tried,
  { figures, long, volume }: ReturnType<typeof look>,
  at: Date,
): Promise<void> {
  // Over 30 days, the « before » is the 30 days before: a count over a week is another figure.
  const after = last.long ? long.now : figures.now;
  if (after === null) return;
  const before = last.long ? (long.before ?? null) : last.before_value;
  // Ended on its first period with too few visits, a change is not judged on them.
  const enough = last.long ? volume !== 'few' : volume === 'enough';
  const verdict = verdictOf(goal.named, before, after, enough ? 'enough' : 'few');
  await c.query(
    `update goal_attempts set before_value = $2, after_value = $3, after_at = $4, verdict = $5,
       choice = case when $5 = 'worse' then null else choice end where id = $1`,
    [last.id, before, after, at, verdict],
  );
  Object.assign(last, {
    before_value: before,
    after_value: after,
    after_at: at,
    measured: true,
    verdict,
    asks: watched(goal) && verdict === 'worse',
  });
}

/** Told once: a change made something worse, and only the person says what becomes of it. */
async function waitsForChoice(deps: GoalsDeps, goal: Due, at: Date): Promise<void> {
  const first = await withSystem(deps.db, (c) =>
    c.query(
      `update goals set failure = $2, failed_at = $3, seen_at = null
       where id = $1 and outcome is null and failure is distinct from $2`,
      [goal.id, CHOICE, at],
    ),
  );
  if (first.rowCount) await tell(deps, goal);
}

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
  known: Record<string, number>,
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
      undone: one.choice === 'undone',
      verdict: one.verdict,
      guard: one.guard?.says ?? null,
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
        `insert into goal_attempts (goal_id, account_id, spec_id, number, title, before_value, created_at, known)
         values ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          goal.id,
          goal.account_id,
          spec.id,
          tried.length + 1,
          input.title,
          figures.now,
          at,
          JSON.stringify(known),
        ],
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
