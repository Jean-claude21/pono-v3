import { db } from '@/platform/db.ts';
import type { Figure } from '@/platform/figures.ts';
import { countProblems, forgetOld } from './store.ts';

export const problems: Figure = {
  key: 'problems',
  name: { fr: 'Problèmes signalés', en: 'Problems reported' },
  unit: 'count',
  better: 'down',
  read: async (period) => {
    await forgetOld(db());
    return countProblems(db(), period);
  },
};
