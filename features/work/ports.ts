import type { HostStatus } from './domain.ts';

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
  /** A signed link to a port of the sandbox, valid `ttlSeconds`. */
  previewLink(
    externalId: string,
    port: number,
    ttlSeconds: number,
  ): Promise<{ url: string; expiresAt: Date }>;
}

/**
 * One agent as the sandbox runs it: what to install, the variables that point it at Pono's relay
 * with a pass, and how the relay reaches the model provider with the person's real token.
 */
export interface AgentRuntime {
  readonly agent: 'claude' | 'codex';
  /** Pinned npm packages installed when the environment is built. */
  readonly packages: readonly string[];
  /** The agent's own variables: the pass instead of a token, the relay instead of the provider. */
  environment(pass: string, relayUrl: string): Record<string, string>;
  /** Sends one model call to the provider with the real token; the answer streams back as is. */
  forward(input: {
    pathAndQuery: string;
    method: string;
    headers: Headers;
    body: ArrayBuffer | null;
    token: string;
  }): Promise<Response>;
}
