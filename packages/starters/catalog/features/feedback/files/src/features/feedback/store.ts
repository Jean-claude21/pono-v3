import type { Queryable } from '@/platform/db.ts';
import type { Period } from '@/platform/figures.ts';
import type { Said } from './domain.ts';

/** Kept twelve months: what is older goes when something new comes, or when Pono reads the figure. */
export async function keepFeedback(on: Queryable, { kind, words, page }: Said): Promise<void> {
  await on.query('insert into feedback (kind, words, page) values ($1, $2, $3)', [
    kind,
    words,
    page,
  ]);
  await forgetOld(on);
}

export async function forgetOld(on: Queryable): Promise<void> {
  await on.query("delete from feedback where created_at < now() - interval '12 months'");
}

export async function countProblems(on: Queryable, { from, to }: Period): Promise<number> {
  const rows = await on.query<{ n: number }>(
    "select count(*)::int as n from feedback where kind = 'problem' and created_at >= $1 and created_at < $2",
    [from, to],
  );
  return rows[0]!.n;
}
