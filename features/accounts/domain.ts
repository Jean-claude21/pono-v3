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

/** The role follows the configured list at each sign-in: listed logins are admins, others members. */
export function roleFor(login: string, adminLogins: readonly string[]): Role {
  const wanted = login.toLowerCase();
  return adminLogins.some((admin) => admin.toLowerCase() === wanted) ? 'admin' : 'member';
}

export function sessionExpiry(now: Date): Date {
  return new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);
}
