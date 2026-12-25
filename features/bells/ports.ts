import type { Database } from '@pono/platform';

export interface Person {
  id: string;
  login: string;
}
export interface CardRequest {
  title: string;
  request: string;
  criteria: string[];
}

/** What happened at the code host, in Pono's words; what a robot did is never told. */
export type CodeArrival =
  | {
      kind: 'issue';
      action: 'opened' | 'labelled' | 'closed';
      fullName: string;
      number: number;
      title: string;
      body: string;
      url: string;
      /** Who opened it, or who put the label. */
      by: string;
      label: string | null;
    }
  | {
      kind: 'remark';
      fullName: string;
      /** The pull request. */
      number: number;
      /** A whole review, whose lines are read apart; null for a comment. */
      review: number | null;
      id: string;
      /** A review that asks for changes: all of it is for the agent; else only what starts with the word. */
      asks: boolean;
      body: string;
      url: string;
      by: string;
    };

export interface BellsDeps {
  db: Database;
  publicUrl: string;
  memory: BellsMemory;
  /** The same words for the same context, that nobody else can say. */
  pass(context: string): string;
  /** How far the person lets Pono go on this project (spec 035). */
  level(projectId: string): Promise<'signal' | 'propose' | 'build' | 'test'>;
  propose(
    person: Person,
    slug: string,
    input: CardRequest,
    from: 'issue' | 'bell',
    level: 'propose' | 'build' | null,
  ): Promise<{ id: string; number: string }>;
  /** Gives words to the agent of the spec whose pull request this is; null when it is over. */
  remark(event: {
    fullName: string;
    prNumber: number;
    text: string;
    by: string;
  }): Promise<{ specId: string } | null>;
  code?: {
    mayWrite(fullName: string, login: string): Promise<boolean>;
    lines(
      fullName: string,
      prNumber: number,
      review: number,
    ): Promise<{ path: string; line: number | null; body: string }[]>;
    /** Answers under an issue; throws when the person did not give that right. */
    answer(fullName: string, issue: number, text: string): Promise<void>;
  };
  onWaiting?: (event: { accountId: string; arrivalId: string }) => Promise<unknown>;
  onMoved?: (projectId: string) => void;
  wakeAt?: (at: Date) => void;
  onFailure?: (code: string, error: unknown) => void;
  now?: () => Date;
}

/** Kept out of the database so that it sleeps; lost at a restart. */
export interface BellsMemory {
  /** What already rang and was written: `bell hash`. */
  rung: Map<string, { projectId: string; bellId: string; fingerprint: string; more: number }>;
  /** Rings of the minute, and different ones of the hour, for each bell. */
  minutes: Map<string, { from: number; count: number }>;
  hours: Map<string, { from: number; count: number }>;
  /** Bells known to be paused or gone, until this moment. */
  quiet: Map<string, { until: number; gone: boolean }>;
  prunedAt: number;
}
export const createBellsMemory = (): BellsMemory => ({
  rung: new Map(),
  minutes: new Map(),
  hours: new Map(),
  quiet: new Map(),
  prunedAt: 0,
});
