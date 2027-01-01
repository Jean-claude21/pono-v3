/** What the agent is told about the spec it builds. */
export interface SpecBrief {
  id: string;
  number: string;
  title: string;
  request: string;
  criteria: readonly string[];
  tasks: readonly string[];
  /** Where its journeys last broke, with what the browser said (spec 076). */
  broken?: readonly string[];
}

import type { CodingAgent, StepFinding, StepLevel } from '@pono/contracts';
import type { AgentLimit } from './domain.ts';

/** What the person allows Pono to do by itself on a project (spec 035). */
export interface SpecsAutonomy {
  rules(
    projectId: string,
    at: Date,
  ): Promise<{
    level: 'signal' | 'propose' | 'build' | 'test';
    /** The same for what breaks online (spec 028). */
    production?: 'signal' | 'propose' | 'build';
    /** Whether the other connected agent may take over at a usage limit. */
    fallback: boolean;
    /** `at` inside an autonomous work window, else the start of the next; null without any. */
    startsAt: Date | null;
    /** The week's budget is used up. */
    spent: boolean;
    /** Whether a date of the plan starts its spec (056); absent: it does. */
    listens?: { plan: boolean };
    /** The agent that starts, when it is connected (056). */
    first?: CodingAgent | null;
  }>;
}

/** What a session of the checks reads (spec 050). */
export interface StepReads extends ChangedFiles {
  /** What the package manager answered about known weaknesses, as it came; null when it could not. */
  dependencies: string | null;
  /** The project around the change; null when it could not be read. */
  project: ProjectReads | null;
}

/** A project as a reader needs it: every path, its written rules, the changed files whole. */
export interface ProjectReads {
  paths: string[];
  rules: string | null;
  texts: Record<string, string | null>;
}

/** The checks between the build and the person's decision (spec 050, wired in main.ts). */
export interface SpecsSteps {
  levels(projectId: string): Promise<Record<string, StepLevel>>;
  /** Those that run in a session of their own, in order, after the captures. */
  sessions: readonly { id: string; dependencies: boolean; project: boolean }[];
  prompt(step: string, spec: SpecBrief & { words: readonly string[] }, reads: StepReads): string;
  /** The findings Pono reads by itself, before the session answers; null when it could not. */
  known(reads: Pick<StepReads, 'dependencies'>): StepFinding[] | null;
  /** The session's answer; null when it cannot be read. */
  read(text: string): StepFinding[] | null;
  /** One list, the worst first. */
  together(known: StepFinding[], said: StepFinding[]): StepFinding[];
  /** Whether these red checks of a pull request go back to the agent. */
  redGoesBack(projectId: string, failed: readonly string[]): Promise<boolean>;
  correction(failures: {
    checks: readonly string[] | null;
    /** `unclear`: the verifier could not see it (spec 070). */
    criteria: readonly { text: string; reason: string; unclear?: boolean }[];
    /** Where the journeys broke, with what the browser said (spec 076). */
    broken: readonly string[];
    findings: readonly StepFinding[];
    /** What the person said on this spec, oldest first. */
    words: readonly string[];
  }): string;
}

/** What a spec needs from the works (implemented by the work feature, wired in main.ts). */
export interface SpecsWork {
  /** The branch of a new spec: `NNN-slug`, the next number after the repository's and Pono's. */
  nextBranch(projectId: string, request: string, taken: readonly string[]): Promise<string>;
  /** Agents this person can launch (connected and run by the server). */
  agents(accountId: string): Promise<CodingAgent[]>;
  /** The same agents, each with the date its usage limit lifts when it is at it (spec 037). */
  limits(accountId: string): Promise<AgentLimit[]>;
  /** Whether an agent is working on the project right now. */
  busy(projectId: string): Promise<boolean>;
  start(
    person: { id: string; login: string },
    slug: string,
    input: { prompt: string; agent: CodingAgent },
    spec: SpecBrief & { branch: string },
  ): Promise<{ id: string }>;
  /** A new work on the branch of an ended one (same pull request); the agent is told the spec again. */
  continue(
    person: { id: string; login: string },
    workId: string,
    prompt: string,
    spec: SpecBrief,
    /** Another agent than the ended work's (spec 037). */
    agent?: CodingAgent,
  ): Promise<{ id: string }>;
  merge(
    projectId: string,
    prNumber: number,
  ): Promise<{ merged: true } | { merged: false; reason: string }>;
  /**
   * The branch is done (merged or abandoned by Pono): its database goes now, without waiting for
   * the code host's event (spec 024d). Optional; a failure is ignored.
   */
  release?(projectId: string, branch: string): Promise<unknown>;
  /**
   * The spec reached staging (`merged`) or was abandoned: its page captures become staging's, or
   * go (spec 024e). Optional; a failure is ignored.
   */
  looks?(specId: string, merged: boolean): Promise<unknown>;
  /** The state of the pull request's checks at the code host (spec 010), read when someone looks. */
  checks(
    projectId: string,
    prNumber: number,
  ): Promise<{
    state: 'none' | 'pending' | 'success' | 'failure' | 'not_started';
    url: string | null;
  }>;
  /** What the pull request changes (spec 053). */
  files?(projectId: string, prNumber: number): Promise<ChangedFiles>;
  /**
   * The separate verifier (spec 018): judges the criteria from captures; null when it cannot run
   * now or the method turns it off.
   */
  verify?(
    person: { id: string; login: string },
    input: {
      slug: string;
      specId: string;
      criteria: readonly string[];
      /** What the person asked, to compare the captures with (spec 076). */
      asked?: string;
      /** False: only the builder's agent, even at its limit (spec 035). */
      fallback: boolean;
      /** What the code host's checks say of this version, for a criterion about a test (spec 076). */
      checks?: () => Promise<{ state: 'none' | 'pending' | 'success' | 'failure' | 'not_started' }>;
    },
  ): Promise<{ workId: string } | null>;
  /** One check in a session of its own (spec 050); null when it cannot run now. */
  step?(
    person: { id: string; login: string },
    input: {
      slug: string;
      specId: string;
      step: string;
      prNumber: number;
      dependencies: boolean;
      project: boolean;
      fallback: boolean;
      prompt: (reads: StepReads) => string;
    },
  ): Promise<{ workId: string; dependencies: string | null } | null>;
  /** How many times failed checks go back to the agent, as the branch's method says. */
  corrections?(projectId: string, branch: string): Promise<number>;
  /**
   * The review of a spec once on staging (spec 019): a separate session reads the spec, its
   * verdict and the project's files on staging. Null when it cannot run now.
   */
  review?(
    person: { id: string; login: string },
    input: {
      slug: string;
      specId: string;
      spec: { number: string; title: string; request: string; criteria: readonly string[] };
      verdict: string | null;
      /** What the person said when deciding on this spec, oldest first (spec 037). */
      words: string[];
      /** The project's other specs not on staging yet: none is proposed twice (spec 038). */
      open: string[];
      /** Those the person dropped: never proposed again (spec 076). */
      dropped: string[];
      fallback: boolean;
      /** False: the person wants the review only (spec 035); the method may say so too. */
      propose: boolean;
    },
  ): Promise<{ workId: string } | null>;
  /** The works of a spec, most recent first. */
  works(specId: string): Promise<SpecWork[]>;
}

/** The files a pull request changes, with their lines; `more`: there are others the host did not list. */
export interface ChangedFiles {
  files: {
    path: string;
    state: 'added' | 'changed' | 'removed' | 'renamed';
    added: number;
    removed: number;
    /** Null when the host gives none (an image, a very long file). */
    patch: string | null;
  }[];
  more: boolean;
}

export interface SpecWork {
  id: string;
  /** What the agent was asked: the spec's request, a « change », a red CI or a relaunch (037). */
  prompt: string;
  agent: CodingAgent;
  state: string;
  /** Why it did not end well. */
  failure?: string | null;
  /** When the agent's usage limit lifts, for a work it stopped (spec 017). */
  resetsAt?: Date | null;
  summary: string | null;
  delivery: {
    state: string;
    prNumber?: number;
    prUrl?: string;
    /** Why Pono refused to push the agent's work (a secret, a CI file, the size). */
    refusals?: { rule: string; path?: string; kind?: string; bytes?: number }[];
    /** The criteria the agent wrote in its spec.md (spec 062). */
    criteria?: string[];
  } | null;
  createdAt: Date;
  endedAt: Date | null;
}
