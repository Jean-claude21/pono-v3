import type { StepLevel } from '@pono/contracts';

/** A failure a person can act on; `code` is translated by the console. */
export class HostError extends Error {
  constructor(
    readonly code:
      | 'repository_exists'
      | 'repository_not_found'
      | 'repository_not_allowed'
      | 'repository_empty'
      | 'host_failed',
    message: string,
  ) {
    super(message);
    this.name = 'HostError';
  }
}

/** Where the person's code lives. Every call acts as the person, with their own token. */
export interface RepositoryHost {
  /** Creates a private, empty repository in the person's account. `repository_exists` if taken. */
  create(
    token: string,
    input: { name: string; description: string },
  ): Promise<{ fullName: string; url: string }>;
  /** Writes the starting files as the first commits of `main`; safe to run again. */
  seed(token: string, fullName: string, files: { path: string; content: string }[]): Promise<void>;
  /**
   * Writes the project's generic checks on `main` (unchanged when already there); `unavailable` when the
   * code host refuses pipeline files to Pono (spec 013d).
   */
  pipeline(
    token: string,
    fullName: string,
    branch?: string,
    /** How far the tests go (spec 050); they block without it. */
    tests?: StepLevel,
  ): Promise<'installed' | 'unavailable'>;
  /** The repositories the person administers (spec 022), newest first. */
  importable(
    token: string,
  ): Promise<{ fullName: string; description: string; private: boolean; url: string }[]>;
  /**
   * Takes an existing repository (spec 022): `repository_not_found`, `repository_not_allowed`
   * (no administration right) or `repository_empty`; creates `main` from the default branch when
   * missing, and changes nothing else.
   */
  adopt(
    token: string,
    fullName: string,
  ): Promise<{ fullName: string; url: string; description: string; mainCreated: boolean }>;
  /** Whether a branch already runs its own CI (spec 022: then Pono's checks are not added). */
  ownChecks(token: string, fullName: string, branch: string): Promise<boolean>;
  /** Every file path on a branch. */
  paths(token: string, fullName: string, branch: string): Promise<string[]>;
  /** Adds files to a branch in one commit. */
  addFiles(
    token: string,
    fullName: string,
    branch: string,
    files: { path: string; content: string }[],
    message: string,
  ): Promise<void>;
  /** Deletes a repository (spec 022b); already gone counts as done. */
  remove(token: string, fullName: string): Promise<void>;
  /** Creates `branch` from `main` when missing. */
  branch(token: string, fullName: string, branch: string): Promise<void>;
  /** Requires a pull request on these branches; `unavailable` when the account's plan forbids it. */
  protect(
    token: string,
    fullName: string,
    branches: readonly string[],
  ): Promise<'protected' | 'unavailable'>;
}

/**
 * Where the project's databases live: Pono's own account at the host, or the person's own when the
 * project was created with it (spec 038d); `projectId` tells which.
 */
export interface DatabaseHost {
  create(
    name: string,
    projectId: string,
  ): Promise<{ id: string; connectionUri: string; region: string }>;
  delete(id: string): Promise<void>;
}
