import { z } from 'zod';

export const AGENTS = ['claude', 'codex'] as const;
export type Agent = (typeof AGENTS)[number];

export function isAgent(value: string): value is Agent {
  return (AGENTS as readonly string[]).includes(value);
}

/** The token `claude setup-token` prints: an OAuth token of the subscription, never an API key. */
const CLAUDE_TOKEN = /^sk-ant-oat\d{2}-[A-Za-z0-9_-]{20,}$/;

/** Codex's ChatGPT sign-in file: tokens of the subscription, and no API key. */
const CodexAuthFile = z
  .object({
    OPENAI_API_KEY: z.null().optional(),
    tokens: z
      .object({
        refresh_token: z.string().min(1),
        access_token: z.string().min(1),
      })
      .loose(),
  })
  .loose();

export type ConnectionProblem = 'not_a_subscription_token' | 'api_key_refused' | 'not_a_codex_file';

/**
 * Checks what the person pasted and returns the value to seal (trimmed; the Codex file
 * re-serialised), or the problem to show. Pono never accepts an API key: the work runs on the
 * person's subscription.
 */
export function checkConnection(
  agent: Agent,
  pasted: string,
): { ok: true; value: string } | { ok: false; problem: ConnectionProblem } {
  const text = pasted.trim();
  if (agent === 'claude') {
    if (/^sk-ant-api/.test(text)) return { ok: false, problem: 'api_key_refused' };
    return CLAUDE_TOKEN.test(text)
      ? { ok: true, value: text }
      : { ok: false, problem: 'not_a_subscription_token' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, problem: 'not_a_codex_file' };
  }
  const key = (parsed as { OPENAI_API_KEY?: unknown } | null)?.OPENAI_API_KEY;
  if (typeof key === 'string' && key.length > 0) return { ok: false, problem: 'api_key_refused' };
  const file = CodexAuthFile.safeParse(parsed);
  return file.success
    ? { ok: true, value: JSON.stringify(file.data) }
    : { ok: false, problem: 'not_a_codex_file' };
}

/** The vault context: a sealed value only opens for this account and this agent. */
export function sealContext(accountId: string, agent: Agent): string {
  return `agent-connection:${accountId}:${agent}`;
}

/** A quota the agent reported (ACP `usage_update`), normalised. */
export const QuotaReport = z.object({
  window: z.string().min(1).max(40),
  usedPercent: z.number().min(0).max(100).nullable(),
  resetsAt: z.coerce.date().nullable(),
});
export type QuotaReport = z.infer<typeof QuotaReport>;
