import type { GoalsResponse } from '@pono/contracts';

export type Stage = 'look' | 'choose' | 'build' | 'check' | 'yes' | 'measure';
type Goal = GoalsResponse['goals'][number];

/** Where the loop is: the box lit in the drawing. */
export function stageOf(goal: Pick<Goal, 'waits' | 'attempts'>): Stage {
  const spec = goal.attempts.at(-1)?.spec?.state;
  switch (goal.waits) {
    case 'spec':
      return spec === 'in_progress' || spec === 'validated' ? 'build' : 'yes';
    case 'undo':
      return 'build';
    case 'online':
    case 'choice':
      return 'yes';
    case 'effect':
      return 'measure';
    case 'failure':
    case 'cut':
      return 'choose';
    default:
      return 'look';
  }
}
