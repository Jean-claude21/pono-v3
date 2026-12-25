import type { LoopsDeps, Person } from '@pono/loops';

export type { Person };

/** The same figures, clock and doors as the loops (spec 042), and when a spec came online. */
export interface GoalsDeps extends Pick<
  LoopsDeps,
  'db' | 'figures' | 'offered' | 'propose' | 'hears' | 'onMoved' | 'wakeAt' | 'onFailure' | 'now'
> {
  /** When each spec came online for everyone; absent while it has not. */
  onlineSince(projectId: string, specIds: readonly string[]): Promise<Map<string, Date>>;
  /** A goal ended, or cannot go on: the person hears of it. */
  onWaiting?: (event: { accountId: string; goalId: string }) => Promise<unknown>;
}
