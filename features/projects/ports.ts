/** A failure a person can act on; `code` is translated by the console. */
export class HostError extends Error {
  constructor(
    readonly code: 'repository_exists' | 'host_failed',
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
  pipeline(token: string, fullName: string): Promise<'installed' | 'unavailable'>;
  /** Creates `branch` from `main` when missing. */
  branch(token: string, fullName: string, branch: string): Promise<void>;
  /** Requires a pull request on these branches; `unavailable` when the account's plan forbids it. */
  protect(
    token: string,
    fullName: string,
    branches: readonly string[],
  ): Promise<'protected' | 'unavailable'>;
}

/** Where the project's databases live: Pono's own account at the host, not the person's. */
export interface DatabaseHost {
  create(name: string): Promise<{ id: string; connectionUri: string; region: string }>;
  delete(id: string): Promise<void>;
}
