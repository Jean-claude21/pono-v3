import type { ProjectHosting, SiteRepository } from '@pono/tools';

export type { ProjectHosting } from '@pono/tools';

/** The project's code, as the releases need it. */
export interface ReleasesCode {
  /** The files of the branch that is released; null when it cannot be read. */
  paths(projectId: string): Promise<string[] | null>;
  source(repository: string): Omit<SiteRepository, 'branch'>;
  /** A key that reads this repository only; its id. */
  addReadKey(repository: string, title: string, publicKey: string): Promise<string>;
  /** What staging holds that this commit does not (main without one), and how its checks ended. */
  ahead(
    repository: string,
    served: string | null,
  ): Promise<{
    commit: string;
    commits: number;
    checks: 'none' | 'pending' | 'success' | 'failure';
    failed: string[];
    migrations: { path: string; sql: string | null }[];
    whole: boolean;
  }>;
  /** Brings this exact commit to main, once; refused with a `release_…` code. */
  promote(
    repository: string,
    input: { commit: string; title: string; body: string },
  ): Promise<{ commit: string }>;
  /** Already gone counts as done. */
  removeReadKey(repository: string, id: string): Promise<void>;
}

export interface Hostings {
  /** The hosting account the project chose; null when none. */
  of(projectId: string): Promise<ProjectHosting | null>;
}

/** Asks the project's agent for a change, as the person's own request (specs). */
export type AskSpec = (
  person: { id: string; login: string },
  slug: string,
  input: { title: string; request: string; criteria: string[] },
  source: 'console' | 'assistant',
) => Promise<{ id: string }>;

/** The production database: a copy before each release, and coming back to it (spec 026). */
export interface ReleasesDatabases {
  take(databaseId: string, name: string): Promise<{ id: string; at: Date }>;
  /** Puts the copy back, at the same address; what keeps the state it replaced. */
  restore(databaseId: string, snapshotId: string): Promise<{ kept: string | null }>;
  /** Removes what a restoration kept; already gone counts as done. */
  forget(databaseId: string, kept: string): Promise<void>;
  /** Removes Pono's copies. */
  clear(databaseId: string): Promise<void>;
}
