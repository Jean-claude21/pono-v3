import { GoalChoice } from '@pono/contracts';
import { AppError, recordJournal, withAccount } from '@pono/platform';
import { findProject } from '@pono/projects';
import { CHOICE } from './application.ts';
import { undoOf } from './domain.ts';
import type { GoalsDeps, Person } from './ports.ts';
import { attemptRows, COLUMNS, triedOf, type GoalRow } from './rows.ts';

/**
 * The person's word on a change that made something worse (spec 074): kept, it goes on being measured;
 * taken back, the version before is served again when it can be, and a spec takes it out of the code.
 */
export async function chooseTry(
  deps: GoalsDeps,
  person: Person,
  slug: string,
  goalId: string,
  input: unknown,
  source: 'console' | 'assistant',
): Promise<{ wentBack: boolean }> {
  const parsed = GoalChoice.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_goal', 400);
  const project = await findProject(deps.db, person.id, slug);
  if (!/^[0-9a-f-]{36}$/i.test(goalId)) throw new AppError('not_found', 404);
  const { goal, rows } = await withAccount(deps.db, person.id, async (c) => {
    const found = await c.query<GoalRow>(
      `select ${COLUMNS} from goals g where g.project_id = $1 and g.id = $2`,
      [project.id, goalId],
    );
    return { goal: found.rows[0], rows: await attemptRows(c, [goalId]) };
  });
  if (!goal) throw new AppError('not_found', 404);
  const last = (await triedOf(deps, project.id, [goal], rows)).get(goal.id)?.at(-1);
  if (!last?.asks) throw new AppError('goal_choice', 409);

  const undo = parsed.data.choice === 'undo';
  // Said twice at once, it is done once.
  const mine = await withAccount(deps.db, person.id, async (c) => {
    const kept = await c.query(
      `update goal_attempts set choice = $2, known = $3 where id = $1 and choice is null`,
      [
        last.id,
        undo ? 'undone' : 'kept',
        JSON.stringify({
          ...last.known,
          ...(last.guard ? { [last.guard.measure]: last.guard.value } : {}),
        }),
      ],
    );
    return Boolean(kept.rowCount);
  });
  if (!mine) throw new AppError('goal_choice', 409);

  let wentBack = false;
  if (undo) {
    try {
      if (!deps.withdraw || !last.spec_id) throw new AppError('goal_choice', 409);
      const spec = await deps.withdraw(
        person,
        slug,
        undoOf({ title: last.title, number: last.spec_number }, goal.lang),
        source,
      );
      await withAccount(deps.db, person.id, (c) =>
        c.query('update goal_attempts set undo_spec_id = $2 where id = $1', [last.id, spec.id]),
      );
    } catch (error) {
      // Nothing was taken back: the choice is still theirs.
      await withAccount(deps.db, person.id, (c) =>
        c.query('update goal_attempts set choice = null where id = $1', [last.id]),
      );
      throw error;
    }
    wentBack = (await deps.back?.(person, slug, last.spec_id, source)) ?? false;
  }
  await withAccount(deps.db, person.id, async (c) => {
    if (wentBack)
      await c.query('update goal_attempts set went_back = true where id = $1', [last.id]);
    await c.query(
      'update goals set failure = null, failed_at = null where id = $1 and failure = $2',
      [goal.id, CHOICE],
    );
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: undo ? 'goal.undone' : 'goal.kept',
      subject: slug,
      data: { number: last.number },
    });
  });
  deps.onMoved?.(project.id);
  return { wentBack };
}
