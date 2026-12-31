import type { NewLoop } from '@pono/contracts';
import type { Database } from '@pono/platform';
import type { Around, Lang } from './domain.ts';

export interface Person {
  id: string;
  login: string;
}

/** Where a project is, for its sentences. */
export interface ProjectNow extends Around {
  live: boolean;
  /** The measures read today; the others are only planned. */
  read: readonly string[];
  /** The tools this project uses, by kind, and the servers the person linked, by their label. */
  chosen: readonly string[];
  linked: readonly { id: string; kind: string | null; name: string }[];
}

export interface InstructionsDeps {
  db: Database;
  around(person: Person, slug: string): Promise<ProjectNow>;
  /**
   * One short session of the person's agent, which answers `answered` later. With `reads`, it has the
   * reading gestures of that linked server; without, no tool. Refused with a code when it cannot run.
   */
  ask(
    person: Person,
    slug: string,
    input: { ref: string; prompt: string; reads?: string },
  ): Promise<void>;
  loops: {
    write(
      person: Person,
      slug: string,
      loop: NewLoop,
      writtenIn: 'console' | 'assistant',
    ): Promise<{ id: string }>;
    pause(person: Person, slug: string, id: string, paused: boolean): Promise<void>;
    remove(person: Person, slug: string, id: string): Promise<void>;
  };
  /** The figures of the week in one sentence each. */
  summary(person: Person, slug: string, lang: Lang): Promise<string[]>;
  propose(
    person: Person,
    slug: string,
    input: { title: string; request: string; criteria: string[] },
    level: 'propose' | 'build',
  ): Promise<{ id: string }>;
  onWaiting?: (event: { accountId: string; instructionId: string }) => Promise<unknown>;
  onMoved?: (projectId: string) => void;
  wakeAt?: (at: Date) => void;
  onFailure?: (code: string, error: unknown) => void;
  now?: () => Date;
}
