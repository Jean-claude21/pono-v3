import { z } from 'zod';

export const ROLES = ['reader', 'contributor'] as const;
export const Role = z.enum(ROLES);
export type Role = z.infer<typeof Role>;

/** An invitation is worth this long, once. */
export const INVITE_DAYS = 7;
export const MAX_MEMBERS = 20;
export const MAX_INVITES = 10;

export const RoleInput = z.object({ role: Role });

/** What a contributor writes. Anything else sent (an agent, a launch) is refused, not ignored. */
export const ProposalInput = z.strictObject({
  title: z.string().trim().min(3).max(120).optional(),
  request: z.string().trim().min(3).max(8000),
  criteria: z.array(z.string().trim().min(3).max(300)).max(20).default([]),
});

/** Help is opened for a while, never for good. */
export const HelpInput = z.strictObject({
  reason: z.string().trim().min(3).max(2000),
  days: z.union([z.literal(1), z.literal(3), z.literal(7)]),
});
export const AnswerInput = z.strictObject({ answer: z.string().trim().min(1).max(4000) });
/** Each request writes to people: a few a day are enough. */
export const MAX_HELP_A_DAY = 5;

/** The token of a link: 32 random bytes, never anything else. */
export const TOKEN = /^[A-Za-z0-9_-]{43}$/;
export const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
