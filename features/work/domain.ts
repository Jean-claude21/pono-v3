import { z } from 'zod';

/** The sandbox as the person sees it. `none`: not created yet (it comes with the first work). */
export const SANDBOX_STATES = [
  'none',
  'preparing',
  'running',
  'paused',
  'stopped',
  'failed',
] as const;
export type SandboxState = (typeof SANDBOX_STATES)[number];

/** The host's own words, reduced to what Pono acts on. */
export type HostStatus = 'provisioning' | 'running' | 'waking' | 'sleeping' | 'stopped' | 'failed';

/** Pauses by itself after this long without activity (D-002: automatic pause). */
export const IDLE_MINUTES = 15;

/** The port a project's application listens on in the sandbox, and how long a preview link lives. */
export const PREVIEW_PORT = 3000;
export const PREVIEW_TTL_SECONDS = 3600;

/**
 * Package registries the agent may read. Nothing else but Pono's relay: no code host (Pono moves
 * code by bundles, proof P4) and no model provider (calls go through the relay, proof E3).
 */
export const PACKAGE_REGISTRIES = ['registry.npmjs.org'] as const;

/** The sandbox's network allow list: Pono's relay host and the package registries. */
export function networkAllowList(
  relayUrl: string,
  registries: readonly string[] = PACKAGE_REGISTRIES,
): string[] {
  const relay = new URL(relayUrl).hostname.toLowerCase();
  return [...new Set([relay, ...registries.map((host) => host.trim().toLowerCase())])].filter(
    Boolean,
  );
}

/** What the sandbox state becomes when the host reports a status. */
export function stateFromHost(status: HostStatus): Exclude<SandboxState, 'none' | 'preparing'> {
  switch (status) {
    case 'running':
    case 'waking':
    case 'provisioning':
      return 'running';
    case 'sleeping':
      return 'paused';
    case 'stopped':
      return 'paused';
    case 'failed':
      return 'failed';
  }
}

/** Only these paths reach the model provider through the relay; anything else is refused. */
export const MODEL_PATHS = ['/v1/messages', '/v1/messages/count_tokens'] as const;

export function isModelPath(pathname: string): boolean {
  return (MODEL_PATHS as readonly string[]).includes(pathname);
}

/** A model pass: what the agent holds instead of the person's token. */
export const PASS_PREFIX = 'pono-pass-';
export const PassShape = z.string().regex(/^pono-pass-[A-Za-z0-9_-]{43}$/);

/** Variables every agent gets; the server's own environment never reaches the sandbox. */
export function agentEnvironment(
  base: { home: string; path: string },
  agentVariables: Record<string, string>,
): Record<string, string> {
  return { HOME: base.home, PATH: base.path, LANG: 'C.UTF-8', ...agentVariables };
}

/** The host name of a project's sandbox: readable, unique, at most 64 characters. */
export function sandboxName(slug: string, projectId: string): string {
  return `pono-${slug.slice(0, 48)}-${projectId.replace(/-/g, '').slice(0, 6)}`;
}

/** The commands that build the environment: work folders and the pinned agent adapters. */
export function prepareCommand(packages: readonly string[]): string {
  const install = packages.length
    ? `npm install --no-audit --no-fund --silent --save-exact ${packages.join(' ')}`
    : 'true';
  return [
    'mkdir -p ~/pono ~/work',
    'cd ~/pono',
    '[ -f package.json ] || npm init -y >/dev/null',
    install,
    'echo pono-ready',
  ].join(' && ');
}
