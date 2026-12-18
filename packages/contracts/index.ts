import { z } from 'zod';

/** `GET /health`: the process is up. Never touches the database. */
export const HealthResponse = z.object({ status: z.literal('ok') });
export type HealthResponse = z.infer<typeof HealthResponse>;

/** `GET /health/db`: the database answers, or is not configured, or is down. */
export const DatabaseHealthResponse = z.object({
  status: z.enum(['ok', 'unconfigured', 'down']),
});
export type DatabaseHealthResponse = z.infer<typeof DatabaseHealthResponse>;

/** Every error body: a code the interface translates, never a raw message. */
export const ErrorResponse = z.object({ error: z.object({ code: z.string() }) });
export type ErrorResponse = z.infer<typeof ErrorResponse>;

/** `GET /v1/me`: the signed-in person, as the console and the chat see them. */
export const MeResponse = z.object({
  id: z.string(),
  login: z.string(),
  name: z.string().nullable(),
  role: z.enum(['member', 'admin']),
  /** False until the current terms are accepted: the console then shows the welcome screen. */
  termsAccepted: z.boolean(),
});
export type MeResponse = z.infer<typeof MeResponse>;

/** `GET /auth/providers`: where a person can sign in, for the sign-in screen. */
export const ProvidersResponse = z.object({ providers: z.array(z.string()) });
export type ProvidersResponse = z.infer<typeof ProvidersResponse>;

/** `GET /v1/admin/accounts`: every account, for administration. */
export const AdminAccountsResponse = z.object({
  accounts: z.array(
    z.object({
      id: z.string(),
      login: z.string(),
      name: z.string().nullable(),
      email: z.string().nullable(),
      role: z.enum(['member', 'admin']),
      createdAt: z.string(),
      termsAcceptedAt: z.string().nullable(),
    }),
  ),
});
export type AdminAccountsResponse = z.infer<typeof AdminAccountsResponse>;

/** `GET /v1/agents`: each agent the person can connect, its state and last quotas; never a token. */
export const AgentsResponse = z.object({
  agents: z.array(
    z.object({
      agent: z.enum(['claude', 'codex']),
      connectedAt: z.string().nullable(),
      quotas: z.array(
        z.object({
          window: z.string(),
          usedPercent: z.number().nullable(),
          resetsAt: z.string().nullable(),
          observedAt: z.string(),
        }),
      ),
    }),
  ),
});
export type AgentsResponse = z.infer<typeof AgentsResponse>;
