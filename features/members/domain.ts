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

/** The token of a link: 32 random bytes, never anything else. */
export const TOKEN = /^[A-Za-z0-9_-]{43}$/;
export const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
