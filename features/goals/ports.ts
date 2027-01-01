import type { LoopsDeps, Person } from '@pono/loops';
import type { Least, Named } from './domain.ts';

export type { Person };

type Both = Record<'fr' | 'en', string>;

/** What must not get worse while the goal is worked on: the test of a loop, on the goal's period. */
export interface Guard {
  measure: string;
  test: 'above' | 'below' | 'rises' | 'falls';
  value: number;
  says: Both;
}
export interface Watch {
  guards: Guard[];
  least: (Least & { name: Both }) | null;
}
/** How an application counts a figure: what an objective sheet says of it. */
export interface Counted {
  name: Both;
  how: Both;
}
/** The goal a person told before anything was built (spec 072). */
export interface Planned extends Watch {
  slug: string;
  measure: string;
  named: Named;
  target: number;
  days: 7 | 30;
  tries: number;
  lang: 'fr' | 'en';
}

/** The same figures, clock and doors as the loops (spec 042), and when a spec came online. */
export interface GoalsDeps extends Pick<
  LoopsDeps,
  'db' | 'figures' | 'offered' | 'propose' | 'hears' | 'onMoved' | 'wakeAt' | 'onFailure' | 'now'
> {
  /** When each spec came online for everyone; absent while it has not. */
  onlineSince(projectId: string, specIds: readonly string[]): Promise<Map<string, Date>>;
  /** A goal ended, or cannot go on: the person hears of it. */
  onWaiting?: (event: { accountId: string; goalId: string }) => Promise<unknown>;
  /** What to watch beside a figure in this project; null when nothing was told. */
  watch?(accountId: string, projectId: string, measure: string): Promise<Watch | null>;
  /** The goal told at the start of the project; null without one. */
  planned?(accountId: string, projectId: string): Promise<Planned | null>;
  /** Something is broken online now. */
  faulty?(projectId: string): Promise<boolean>;
  /** How the application counts this figure itself; null when no sheet says it. */
  counts?(measure: string): Counted | null;
  /** The person's own word (« take it back », « count it »): a spec that starts at once. */
  launch?(
    person: Person,
    slug: string,
    spec: { title: string; request: string; criteria: string[] },
    source: 'console' | 'assistant',
  ): Promise<{ id: string }>;
  /** Serves the version before again, when only this spec separates them. */
  back?(
    person: Person,
    slug: string,
    specId: string,
    source: 'console' | 'assistant',
  ): Promise<boolean>;
}
