import type { CodingAgent } from '@pono/contracts';
import type { HostStatus, ModelRefusal } from './domain.ts';

/** Where a project's sandbox runs: Pono's own account at the host. */
export interface SandboxHost {
  /** The agent's home and PATH inside a sandbox, for the environment Pono builds by hand. */
  readonly base: { home: string; path: string };
  create(input: {
    name: string;
    metadata: Record<string, string>;
    idleMinutes: number;
  }): Promise<{ externalId: string; status: HostStatus; region: string }>;
  /** `null` when the host no longer knows the sandbox. */
  status(externalId: string): Promise<HostStatus | null>;
  wake(externalId: string): Promise<void>;
  sleep(externalId: string): Promise<void>;
  destroy(externalId: string): Promise<void>;
  /** Only these host names can be reached from inside; everything else is blocked. */
  setNetwork(externalId: string, allow: readonly string[]): Promise<void>;
  run(
    externalId: string,
    command: string,
    timeoutMs?: number,
  ): Promise<{ exitCode: number; stdout: string; stderr: string }>;
  /** Starts a long-running command in the background (the bridge). */
  start(externalId: string, command: string, name: string): Promise<void>;
  /** A public HTTPS address for a port of the sandbox (the bridge, protected by its key). */
  publishPort(externalId: string, port: number): Promise<{ url: string }>;
  /** A signed link to a port of the sandbox, valid `ttlSeconds`. */
  previewLink(
    externalId: string,
    port: number,
    ttlSeconds: number,
  ): Promise<{ url: string; expiresAt: Date }>;
}

/** A file the agent needs in the sandbox (its own configuration), never a secret. */
export interface AgentFile {
  path: string;
  content: string;
}

/** How the person signs in to an agent inside the sandbox, with its own program (spec 063). */
export interface AgentSignIn {
  /** The program, relative to the sandbox user's home; a pattern may name its folder. */
  readonly program: string;
  readonly start: readonly string[];
  readonly status: readonly string[];
  readonly end: readonly string[];
  /** Where the link the person opens may lead. */
  readonly linkHosts: readonly string[];
  /** Host names the sandbox must reach for the sign-in and the model. */
  readonly network: readonly string[];
  /** Reads the status command's answer; only these two facts leave the sandbox. */
  readStatus(stdout: string): { signedIn: boolean; endsAt: Date | null };
  /** Without the relay, what the agent itself says of a spent limit or a refused sign-in. */
  readRefusal(error: unknown): ModelRefusal | null;
  /** The subscription's windows an update carries, when it does. */
  readUsage(
    update: unknown,
  ): { window: string; usedPercent: number | null; resetsAt: Date | null }[];
  /** The agent's variables once signed in: no pass, no relay. */
  environment(): Record<string, string>;
}

/** An agent that needs nothing from the person: the sandbox's host includes its model (spec 064). */
export interface IncludedAgent {
  /** Host names the sandbox must reach for the model. */
  readonly network: readonly string[];
  /** Run in the sandbox before each session; says `included-ready`, and never a secret. */
  readonly prepare: string;
  /** Whether the end of a turn means the allowance is used up. */
  isSpent(error: unknown): boolean;
  environment(): Record<string, string>;
}

/** What each person may spend with the included agent, and the host's meter that enforces it. */
export interface IncludedAllowance {
  /** For one person, once, over all their projects. */
  readonly perPersonMicros: number;
  /** `null` when the sandbox is gone. */
  meter(externalId: string): Promise<{ period: string; consumed: number } | null>;
  monthTotal(externalId: string, period: string): Promise<number>;
  setCap(externalId: string, micros: number): Promise<void>;
}

/**
 * One agent as the sandbox runs it: what to install, how to start its ACP adapter, the variables
 * and files that point it at Pono's relay with a pass, and how the relay reaches the model
 * provider with the person's real token.
 */
export interface AgentRuntime {
  readonly agent: CodingAgent;
  /** Pinned npm packages installed when the environment is built. */
  readonly packages: readonly string[];
  /** The ACP adapter's command, in `~/pono/node_modules/.bin`. */
  readonly adapter: string;
  /** What the command is started with, when it is not only an adapter. */
  readonly adapterArgs?: readonly string[];
  /** Paths under the relay that are model calls; anything else is refused. */
  readonly modelPaths: readonly string[];
  /** Absent: this agent is still linked by a pasted secret. */
  readonly signIn?: AgentSignIn;
  /** Present: works without any account, within a limited trial. */
  readonly included?: IncludedAgent;
  /** The ACP session mode that lets the agent edit without asking (`null`: keep the default). */
  readonly mode: string | null;
  /** The agent's own variables: the pass instead of a token, the relay instead of the provider. */
  environment(pass: string, relayUrl: string): Record<string, string>;
  /** Where the agent finds its skills natively, relative to its home (spec 018). */
  readonly skillsDir?: string;
  /** Configuration files the agent reads (paths relative to its home). */
  files(relayUrl: string): AgentFile[];
  /** Sends one model call to the provider with the real connection; the answer streams back. */
  forward(input: {
    pathAndQuery: string;
    method: string;
    headers: Headers;
    body: ArrayBuffer | null;
    connection: string;
  }): Promise<Response>;
  /** The subscription's windows as the provider reported them on an answer. */
  readQuota(
    headers: Headers,
  ): { window: string; usedPercent: number | null; resetsAt: Date | null }[];
  /** Whether an answer means the quota is spent or the connection refused. */
  refusal(status: number, headers: Headers): ModelRefusal | null;
}

/** A live link to the bridge in a sandbox. */
export interface BridgeLink {
  send(message: unknown): void;
  close(): void;
}

/** Opens links to bridges; tests pass an in-memory one. */
export interface BridgeConnector {
  /** Resolves once open. `onEntry` gets every line from `since` on; `onClose` an unexpected drop. */
  connect(input: {
    url: string;
    key: string;
    since: number;
    onEntry: (entry: BridgeEntry) => void;
    onClose: () => void;
  }): Promise<BridgeLink>;
  /** The bridge's state, or `null` when it does not answer. */
  health(
    url: string,
  ): Promise<{ seq: number; agent: string | null; version: string | null } | null>;
}

/** One numbered line the bridge kept. */
export interface BridgeEntry {
  seq: number;
  at: number;
  type: string;
  msg?: unknown;
  text?: string;
  code?: number | null;
  /** A commit seen by the bridge (spec 010). */
  sha?: string;
  /** A step Pono added (spec 010). */
  key?: string;
}

/** Where the project's code lives (spec 008). Pono holds the only credentials, never the sandbox. */
export interface CodeHost {
  /** A token for one repository (contents and pull requests), valid one hour at most. */
  repositoryToken(fullName: string): Promise<{ token: string; expiresAt: Date }>;
  revoke(token: string): Promise<void>;
  /** The repository's address for git, without any credential in it. */
  gitUrl(fullName: string): string;
  /** The header git sends to authenticate with a token (kept out of addresses and logs). */
  gitAuthHeader(token: string): string;
  /** Opens the pull request, or finds the open one for this branch. */
  pullRequest(
    token: string,
    fullName: string,
    input: { head: string; base: string; title: string; body: string },
  ): Promise<{ number: number; url: string; created: boolean }>;
  /** Whether a webhook delivery really comes from the code host. */
  verifyWebhook(body: string, headers: Headers): boolean;
  /** A verified delivery saying a pull request was merged or closed, else `null`. */
  closedPullRequest(
    body: string,
    headers: Headers,
  ): { fullName: string; branch: string; merged: boolean } | null;
  /** A verified delivery saying a branch's checks ended, green or red (spec 028), else `null`. */
  endedChecks?(
    body: string,
    headers: Headers,
  ): { fullName: string; branch: string; red: boolean } | null;
  /** A verified delivery saying a branch's checks ended red (spec 018), else `null`. */
  failedChecks(
    body: string,
    headers: Headers,
  ): { fullName: string; branch: string; prNumber: number | null } | null;
  /** The state of the pull request's checks, as the host reports them (spec 010). */
  checks(
    token: string,
    fullName: string,
    number: number,
  ): Promise<{
    state: 'none' | 'pending' | 'success' | 'failure' | 'not_started';
    url: string | null;
    /** The names of the checks that ended red (spec 018). */
    failed?: string[];
  }>;
  /** The files a pull request changes, with their lines (spec 053). */
  files(
    token: string,
    fullName: string,
    number: number,
  ): Promise<{
    files: {
      path: string;
      state: 'added' | 'changed' | 'removed' | 'renamed';
      added: number;
      removed: number;
      patch: string | null;
    }[];
    more: boolean;
  }>;
  /** Merges the pull request into its base; refused by the host when its rules say so. */
  merge(
    token: string,
    fullName: string,
    number: number,
  ): Promise<{ merged: true } | { merged: false; reason: string }>;
}

/** Database branches of a project's staging database (one per code branch, spec 008, E5). */
export interface DatabaseBranches {
  /** What the agent is told about reaching its branch's database from the sandbox. */
  readonly agentHint: string;
  /** Creates the branch with its own endpoint and its own password; returns its address. */
  create(
    databaseId: string,
    name: string,
  ): Promise<{ id: string; host: string; connectionUri: string }>;
  remove(databaseId: string, branchId: string): Promise<void>;
}

/** Photographs a page (spec 010): the application of the work, as a compressed image. */
/** A step of a journey as the camera plays it: `goto` already holds the full address. */
export type CameraStep =
  | { goto: string }
  | { fill: string; with: string }
  | { click: string }
  | { check: string }
  | { see: string }
  | { press: string }
  | { type: string }
  | { shot: string };

/** What a page says of itself and no image shows (spec 076), as the browser read it. */
export interface PageHead {
  lang: string;
  title: string;
  description: string;
  robots: string;
  alternates: string[];
}

export interface Camera {
  /** A capture of the page, at `width` pixels wide (desktop by default). */
  capture(
    url: string,
    options?: { width?: number; language?: 'fr' | 'en' },
  ): Promise<{ bytes: Buffer; mime: string; head?: PageHead | null } | null>;
  /**
   * Plays the steps in one browser page (spec 024c): a capture after each click, each `shot` and
   * at the end, `max` at most. A step that fails stops the journey with a capture of the page and
   * its index. Never throws.
   */
  journey?(
    steps: readonly CameraStep[],
    options: { max: number; language?: 'fr' | 'en'; phone?: boolean },
  ): Promise<{
    shots: { step: number; bytes: Buffer; mime: string; head?: PageHead | null }[];
    failed: { step: number; reason: string } | null;
  }>;
}
