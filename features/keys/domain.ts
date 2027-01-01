import { z } from 'zod';
import { cardOf, LinkedAgent, type AgentSecret } from '@pono/contracts';

export const AGENTS = LinkedAgent.options;
export type Agent = LinkedAgent;

export function isAgent(value: string): value is Agent {
  return LinkedAgent.safeParse(value).success;
}

const at = (value: unknown, path: string): unknown =>
  path
    .split('.')
    .reduce<unknown>((v, key) => (v as Record<string, unknown> | null | undefined)?.[key], value);

/**
 * Checks what the person pasted, as the agent's card describes it (spec 069), and returns the value
 * to seal (trimmed; a file re-serialised), or the problem to show. Pono never accepts an API key:
 * the work runs on the person's subscription.
 */
export function checkSecret(
  secret: AgentSecret,
  pasted: string,
): { ok: true; value: string } | { ok: false; problem: string } {
  const text = pasted.trim();
  if (secret.kind === 'token') {
    if (secret.refused.test(text)) return { ok: false, problem: 'api_key_refused' };
    return secret.pattern.test(text)
      ? { ok: true, value: text }
      : { ok: false, problem: secret.problem };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, problem: secret.problem };
  }
  const key = at(parsed, secret.refusedField);
  if (typeof key === 'string' && key.length > 0) return { ok: false, problem: 'api_key_refused' };
  const whole =
    (key === undefined || key === null) &&
    secret.required.every((path) => {
      const value = at(parsed, path);
      return typeof value === 'string' && value.length > 0;
    });
  return whole
    ? { ok: true, value: JSON.stringify(parsed) }
    : { ok: false, problem: secret.problem };
}

/**
 * When a linked sign-in ends, read in the token it holds (spec 076); null when it does not say. The
 * date only informs the person: the provider alone decides what it accepts.
 */
export function secretEndsAt(secret: AgentSecret, value: string): Date | null {
  if (secret.kind !== 'file' || !secret.dated) return null;
  try {
    const token = at(JSON.parse(value), secret.dated);
    const claims = JSON.parse(
      Buffer.from(String(token).split('.')[1] ?? '', 'base64url').toString('utf8'),
    ) as { exp?: unknown };
    return typeof claims.exp === 'number' ? new Date(claims.exp * 1000) : null;
  } catch {
    return null;
  }
}

/** Whether what the person pastes for this agent says when it ends. */
export const isDated = (agent: Agent): boolean => {
  const { secret } = cardOf(agent).link!;
  return secret.kind === 'file' && secret.dated !== undefined;
};

export const connectionEndsAt = (agent: Agent, value: string) =>
  secretEndsAt(cardOf(agent).link!.secret, value);

/** Linked, and not past the end its own sign-in gives. */
export const isUsable = (status: { connectedAt: Date | null; endsAt: Date | null }) =>
  status.connectedAt !== null && (status.endsAt === null || status.endsAt > new Date());

export const checkConnection = (agent: Agent, pasted: string) =>
  checkSecret(cardOf(agent).link!.secret, pasted);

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
