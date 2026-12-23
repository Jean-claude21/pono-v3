import type { ProjectHosting, SiteRepository } from '@pono/tools';

export type { ProjectHosting } from '@pono/tools';

/** The project's code, as the releases need it. */
export interface ReleasesCode {
  /** The files of the branch that is released; null when it cannot be read. */
  paths(projectId: string): Promise<string[] | null>;
  source(repository: string): Omit<SiteRepository, 'branch'>;
  /** A key that reads this repository only; its id. */
  addReadKey(repository: string, title: string, publicKey: string): Promise<string>;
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
