import { db, type Queryable } from '@/platform/db.ts';
import type { Figure, Period } from '@/platform/figures.ts';

/** The accounts opened over a period; one deleted since is not counted any more. */
export async function countSignUps(on: Queryable, { from, to }: Period): Promise<number> {
  const rows = await on.query<{ n: number }>(
    'select count(*)::int as n from accounts where created_at >= $1 and created_at < $2',
    [from, to],
  );
  return rows[0]!.n;
}

export const signUps: Figure = {
  key: 'sign_ups',
  name: { fr: 'Inscriptions', en: 'Sign-ups' },
  unit: 'count',
  better: 'up',
  read: (period) => countSignUps(db(), period),
};
