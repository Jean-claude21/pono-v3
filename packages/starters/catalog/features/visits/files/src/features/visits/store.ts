import type { Queryable } from '@/platform/db.ts';
import type { Period } from '@/platform/figures.ts';

export async function addVisit(on: Queryable, at = new Date()): Promise<void> {
  await on.query(
    `insert into visit_hours (hour, visits) values (date_trunc('hour', $1::timestamptz), 1)
     on conflict (hour) do update set visits = visit_hours.visits + 1`,
    [at],
  );
}

/** The visits of a period; null before the first one ever counted: nothing was counting then. */
export async function countVisits(on: Queryable, { from, to }: Period): Promise<number | null> {
  const rows = await on.query<{ visits: number; counting: boolean }>(
    `select coalesce(sum(visits) filter (where hour >= $1 and hour < $2), 0)::int as visits,
       coalesce(min(hour) < $2, false) as counting from visit_hours`,
    [from, to],
  );
  return rows[0]!.counting ? rows[0]!.visits : null;
}
