/** What a spec needs from the works (implemented by the work feature, wired in main.ts). */
export interface SpecsWork {
  /** The branch of a new spec: `NNN-slug`, the next number after the repository's and Pono's. */
  nextBranch(projectId: string, request: string, taken: readonly string[]): Promise<string>;
  /** Agents this person can launch (connected and run by the server). */
  agents(accountId: string): Promise<('claude' | 'codex')[]>;
  /** Whether an agent is working on the project right now. */
  busy(projectId: string): Promise<boolean>;
  start(
    person: { id: string; login: string },
    slug: string,
    input: { prompt: string; agent: 'claude' | 'codex' },
    spec: {
      id: string;
      number: string;
      title: string;
      criteria: readonly string[];
      branch: string;
    },
  ): Promise<{ id: string }>;
  /** A new work on the branch of an ended one (same pull request). */
  continue(
    person: { id: string; login: string },
    workId: string,
    prompt: string,
  ): Promise<{ id: string }>;
  merge(
    projectId: string,
    prNumber: number,
  ): Promise<{ merged: true } | { merged: false; reason: string }>;
  /** The state of the pull request's checks at the code host (spec 010), read when someone looks. */
  checks(
    projectId: string,
    prNumber: number,
  ): Promise<{ state: 'none' | 'pending' | 'success' | 'failure'; url: string | null }>;
  /** The works of a spec, most recent first. */
  works(specId: string): Promise<SpecWork[]>;
}

export interface SpecWork {
  id: string;
  state: string;
  summary: string | null;
  delivery: { state: string; prNumber?: number; prUrl?: string } | null;
  createdAt: Date;
  endedAt: Date | null;
}
