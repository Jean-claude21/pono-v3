import type { MeasuresResponse } from '@pono/contracts';
import { readable } from '@pono/loops';
import { AppError, recordJournal, withAccount } from '@pono/platform';
import { findProject } from '@pono/projects';
import { countOf } from './domain.ts';
import type { Counted, GoalsDeps, Person } from './ports.ts';
import { COLUMNS, type GoalRow } from './rows.ts';

/**
 * What the goal needs and the application does not count: its figure, its guards, its least volume
 * (spec 076). Empty until the application was read once: silence is not « it does not count ».
 */
export function uncounted(
  deps: Pick<GoalsDeps, 'counts'>,
  goal: Pick<GoalRow, 'measure' | 'guards' | 'least'>,
  read: MeasuresResponse,
): Counted[] {
  if (!deps.counts || !read.live || (read.app.ready && !read.app.readAt)) return [];
  const told = new Set(readable(read).map((m) => m.id));
  const needed = [
    ...(goal.least ? [goal.least.measure] : []),
    goal.measure,
    ...goal.guards.map((guard) => guard.measure),
  ];
  return [...new Set(needed)]
    .filter((id) => id.startsWith('app:') && !told.has(id))
    .flatMap((id) => deps.counts!(id) ?? []);
}

/** Nothing is asked again while the spec that counts is on its way. */
export const counting = (goal: Pick<GoalRow, 'count_spec_id' | 'count_state'>) =>
  goal.count_spec_id !== null && goal.count_state !== 'abandoned';

const asking = new Set<string>();

/** The person's « count it »: one spec adds all that is missing, and starts. */
export async function countForGoal(
  deps: GoalsDeps,
  person: Person,
  slug: string,
  goalId: string,
  source: 'console' | 'assistant',
): Promise<{ spec: string }> {
  const project = await findProject(deps.db, person.id, slug);
  if (!/^[0-9a-f-]{36}$/i.test(goalId)) throw new AppError('not_found', 404);
  if (asking.has(goalId)) throw new AppError('goal_counted', 409);
  asking.add(goalId);
  try {
    const goal = await withAccount(deps.db, person.id, async (c) => {
      const found = await c.query<GoalRow>(
        `select ${COLUMNS} from goals g where g.project_id = $1 and g.id = $2 and g.outcome is null`,
        [project.id, goalId],
      );
      return found.rows[0];
    });
    if (!goal) throw new AppError('not_found', 404);
    if (counting(goal)) return { spec: goal.count_spec_id! };
    const missing = uncounted(deps, goal, await deps.figures(person, slug, goal.days));
    if (!deps.launch || !missing.length) throw new AppError('goal_counted', 409);
    const spec = await deps.launch(person, slug, countOf(missing, goal.lang), source);
    await withAccount(deps.db, person.id, async (c) => {
      await c.query('update goals set count_spec_id = $2 where id = $1', [goal.id, spec.id]);
      await recordJournal(c, {
        accountId: person.id,
        actor: person.login,
        kind: 'goal.counting',
        subject: slug,
        data: { source },
      });
    });
    deps.onMoved?.(project.id);
    return { spec: spec.id };
  } finally {
    asking.delete(goalId);
  }
}
