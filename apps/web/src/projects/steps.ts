import type { IconName } from '@pono/design';

export type StepKey = 'idea' | 'plan' | 'build' | 'test' | 'live';
export interface Step {
  is: 'did' | 'now' | 'todo';
  icon: IconName;
}

const ICON: Record<Step['is'], IconName> = { did: 'i-check', now: 'i-eye', todo: 'i-minus' };
const step = (is: Step['is'], icon = ICON[is]): Step => ({ is, icon });

/** Where a project stands on its five steps, from what is true and nothing else (spec 054). */
export function stepsOf(facts: {
  told: boolean;
  planned: boolean;
  /** Specs the agent works on now, and those which wait for the person. */
  doing: number;
  waiting: number;
  kept: number;
  /** Everything planned is kept. */
  finished: boolean;
  /** A test version answers, or one is online: the start alone may be all there is. */
  tested: boolean;
  online: boolean;
}): Record<StepKey, Step> {
  const { told, planned, doing, waiting, kept, finished, tested, online } = facts;
  return {
    idea: step(told || planned ? 'did' : 'todo'),
    plan: step(planned ? 'did' : 'now'),
    build: doing
      ? step('now', 'i-spark')
      : step(!planned ? 'todo' : waiting || !finished ? 'now' : 'did'),
    test: step(kept || tested || online ? 'did' : 'todo'),
    live: step(online ? 'did' : 'todo'),
  };
}
