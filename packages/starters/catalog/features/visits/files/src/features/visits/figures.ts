import { db } from '@/platform/db.ts';
import type { Figure, Period } from '@/platform/figures.ts';
import { countVisits } from './store.ts';

export const visits: Figure = {
  key: 'visits',
  name: { fr: 'Visites', en: 'Visits' },
  unit: 'count',
  better: 'up',
  read: (period) => countVisits(db(), period),
};

/** Without a visit there is no rate; more gestures than visits is still at most « all of them ». */
export const rateOf = (count: number | null, visited: number | null): number | null =>
  count === null || !visited ? null : Math.min(1, count / visited);

/** A figure « per 100 visits »: what is counted, over the visits of the same period. */
export const perVisit = ({
  count,
  ...figure
}: Pick<Figure, 'key' | 'name' | 'better'> & {
  count(period: Period): Promise<number | null>;
}): Figure => ({
  ...figure,
  unit: 'share',
  read: async (period) => rateOf(await count(period), await countVisits(db(), period)),
});
