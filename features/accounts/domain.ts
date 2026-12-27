import { z } from 'zod';

export const ROLES = ['member', 'admin'] as const;
export type Role = (typeof ROLES)[number];

/**
 * The version of the terms and privacy pages a person accepts: the date of the pages. Change it
 * with their content; every account is then asked to accept the new version.
 */
export const TERMS_VERSION = '2026-12-17';

/** A session lasts 30 days; the person signs in again after. */
export const SESSION_DAYS = 30;

export interface Account {
  id: string;
  login: string;
  name: string | null;
  email: string | null;
  role: Role;
  termsVersion: string | null;
  termsAcceptedAt: Date | null;
}

/** What an identity provider vouches for after a successful sign-in. */
export const Identity = z.object({
  provider: z.string().min(1),
  subject: z.string().min(1),
  login: z.string().min(1),
  name: z.string().nullable(),
  email: z.string().nullable(),
});
export type Identity = z.infer<typeof Identity>;

/** True until the person has accepted the current terms. */
export function needsTerms(account: Pick<Account, 'termsVersion'>): boolean {
  return account.termsVersion !== TERMS_VERSION;
}

/** Who may enter: everyone when no login is listed; otherwise the listed ones and the admins. */
export function mayEnter(
  login: string,
  allowed: readonly string[],
  adminLogins: readonly string[],
): boolean {
  const wanted = login.toLowerCase();
  return (
    allowed.length === 0 || [...allowed, ...adminLogins].some((l) => l.toLowerCase() === wanted)
  );
}

/** The role follows the configured list at each sign-in: listed logins are admins, others members. */
export function roleFor(login: string, adminLogins: readonly string[]): Role {
  const wanted = login.toLowerCase();
  return adminLogins.some((admin) => admin.toLowerCase() === wanted) ? 'admin' : 'member';
}

export function sessionExpiry(now: Date): Date {
  return new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);
}

/**
 * What a provider hands over besides the identity, when it lets Pono act for the person (GitHub:
 * a user authorization, to create repositories in their account, D-015). Kept sealed, never shown.
 */
export const Grant = z.object({
  accessToken: z.string().min(1),
  accessExpiresAt: z.coerce.date().nullable(),
  refreshToken: z.string().min(1).nullable(),
  refreshExpiresAt: z.coerce.date().nullable(),
});
export type Grant = z.infer<typeof Grant>;

/** A grant is used as is while it has more than five minutes left; then it is renewed first. */
export function grantIsFresh(grant: Pick<Grant, 'accessExpiresAt'>, now: Date): boolean {
  return (
    grant.accessExpiresAt === null || grant.accessExpiresAt.getTime() - now.getTime() > 5 * 60_000
  );
}

/** The vault context of a grant: bound to its account and provider. */
export function grantContext(accountId: string, provider: string): string {
  return `grant:${accountId}:${provider}`;
}
