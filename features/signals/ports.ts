import type { Database, Vault } from '@pono/platform';
import type { Flaw } from './domain-packages.ts';

export interface Person {
  id: string;
  login: string;
}
export interface RepairRequest {
  title: string;
  request: string;
  criteria: string[];
}

export interface SignalsDeps {
  db: Database;
  /** The pass of a live site is a sealed value: checked without reading the database. */
  vault: Vault;
  publicUrl: string;
  memory: SignalsMemory;
  /** How far Pono goes by itself on what breaks (spec 035's levels, one of their own). */
  level(projectId: string): Promise<'signal' | 'propose' | 'build'>;
  /** A spec Pono proposes: it waits for the person, or for a work window with « build ». */
  propose(person: Person, slug: string, input: RepairRequest): Promise<{ id: string }>;
  /** A spec the person asks for: it starts at once. */
  ask(
    person: Person,
    slug: string,
    input: RepairRequest,
    source: 'console' | 'assistant',
  ): Promise<{ id: string }>;
  /** The files of the shared branch; null when they cannot be read. */
  paths(projectId: string): Promise<string[] | null>;
  /** The person's own error tracker for this project (spec 028b); null when none. */
  tracker?: (projectId: string) => Promise<{ name: string; page: string } | null>;
  /** The names of the checks that fail on a branch. */
  failedChecks(repository: string, branch: string): Promise<string[] | null>;
  /** The status of a public page; throws when nothing answers. */
  visit(address: string): Promise<number>;
  /** The packages of live applications (spec 075); absent, none is read. */
  packages?: {
    /** The lock file of the shared branch; null when there is none, throws when it cannot be read. */
    lock(projectId: string): Promise<string | null>;
    /** Whether a package comes from the public registry: the others are never named outside. */
    serves(resolved: string): boolean;
    flaws(versions: Record<string, string[]>): Promise<Flaw[]>;
    latest(name: string): Promise<string | null>;
  };
  /** A signal waits for the person. */
  onWaiting?: (event: { accountId: string; signalId: string }) => Promise<unknown>;
  /** Something the open pages show has changed. */
  onMoved?: (projectId: string) => void;
  /** Asks for `look` at that hour. */
  wakeAt?: (at: Date) => void;
  onFailure?: (code: string, error: unknown) => void;
  pause?: (ms: number) => Promise<void>;
  now?: () => Date;
}

export interface WatchedSite {
  projectId: string;
  accountId: string;
  address: string;
  /** The last time Pono opened it, and whether it is known to be down. */
  lookedAt: Date | null;
  down: boolean;
}

/** What is kept out of the database so that it sleeps: lost at a restart, never needed for long. */
export interface SignalsMemory {
  sites: Map<string, WatchedSite>;
  /** Faults already written, and how often they came since: `project fingerprint`. */
  seen: Map<string, { projectId: string; fingerprint: string; more: number }>;
  minutes: Map<string, { from: number; count: number }>;
  /** The day each project's packages were last read. */
  packages: Map<string, string>;
  prunedAt: number;
}

export const createSignalsMemory = (): SignalsMemory => ({
  sites: new Map(),
  seen: new Map(),
  minutes: new Map(),
  packages: new Map(),
  prunedAt: 0,
});
