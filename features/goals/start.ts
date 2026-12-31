import { MAX_GOAL_TRIES } from '@pono/contracts';
import { nextReading } from '@pono/loops';
import { recordJournal, withSystem } from '@pono/platform';
import { DAY, MAX_DAYS } from './domain.ts';
import type { GoalsDeps } from './ports.ts';
import { nowOf } from './rows.ts';

/** Room for each change to be built, put online and measured, twice over. */
const roomFor = (tries: number, days: number) =>
  Math.min(MAX_DAYS - 1, Math.max(60, tries * days * 2));

/**
 * The goal told at the start of a project begins the first time it is online (spec 074): once, and
 * never in the place of one the person wrote, stopped or removed. The application has told no figure
 * yet: its start is read the next day.
 */
export async function startGoal(
  deps: GoalsDeps,
  { accountId, projectId }: { accountId: string; projectId: string },
): Promise<boolean> {
  const plan = await deps.planned?.(accountId, projectId);
  if (!plan) return false;
  const now = nowOf(deps);
  const tries = Math.min(plan.tries, MAX_GOAL_TRIES);
  const until = new Date(+now + roomFor(tries, plan.days) * DAY).toISOString().slice(0, 10);
  const started = await withSystem(deps.db, async (c) => {
    const first = await c.query(
      `insert into goal_starts (project_id, account_id) values ($1, $2)
       on conflict (project_id) do nothing`,
      [projectId, accountId],
    );
    if (!first.rowCount) return false;
    const made = await c.query(
      `insert into goals (project_id, account_id, measure, named, target, days, tries, until, level, lang,
         written_in, created_at, guards, least)
       select $1, $2, $3, $4, $5, $6, $7, $8, 'propose', $9, 'pono', $10, $11, $12
       where not exists (select 1 from goals where project_id = $1)
       on conflict (project_id) where outcome is null do nothing`,
      [
        projectId,
        accountId,
        plan.measure,
        JSON.stringify(plan.named),
        plan.target,
        plan.days,
        tries,
        until,
        plan.lang,
        now,
        JSON.stringify(plan.guards),
        plan.least ? JSON.stringify(plan.least) : null,
      ],
    );
    if (made.rowCount)
      await recordJournal(c, {
        accountId,
        actor: 'pono',
        kind: 'goal.written',
        subject: plan.slug,
        data: {},
      });
    return Boolean(made.rowCount);
  });
  if (!started) return false;
  deps.wakeAt?.(nextReading(now));
  deps.onMoved?.(projectId);
  return true;
}
