import type { Measure, MeasuresResponse } from '@pono/contracts';
import type { Database } from '@pono/platform';

export interface Person {
  id: string;
  login: string;
}

export interface LoopsDeps {
  db: Database;
  /** The figures of a project, read as the console reads them: once an hour at most. */
  figures(person: Person, slug: string, days: number): Promise<MeasuresResponse>;
  /** The measures an audience tool would give, each with the tools that give it. */
  offered: readonly { measure: Measure; tools: readonly string[] }[];
  /** A spec proposed by a loop: it waits for the « yes », or for a work window with « build ». */
  propose(
    person: Person,
    slug: string,
    input: { title: string; request: string; criteria: string[] },
    level: 'propose' | 'build',
  ): Promise<{ id: string }>;
  /** Whether a figure may propose work on this project (spec 056); absent: it may. */
  hears?: (projectId: string) => Promise<boolean>;
  /** A loop waits to be seen. */
  onWaiting?: (event: { accountId: string; loopId: string }) => Promise<unknown>;
  onMoved?: (projectId: string) => void;
  /** Asks for the daily reading at that hour. */
  wakeAt?: (at: Date) => void;
  onFailure?: (code: string, error: unknown) => void;
  now?: () => Date;
}
