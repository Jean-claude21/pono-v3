import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export * from './domain.ts';
export type { IdentityProvider } from './ports.ts';
export {
  acceptTerms,
  hashToken,
  keepGrant,
  providerAccessToken,
  listAccounts,
  resolveSession,
  signIn,
  signOut,
} from './application.ts';
export {
  accountsRoutes,
  requireSession,
  sameOrigin,
  SESSION_COOKIE,
  type AccountEnv,
  type AccountsRoutesOptions,
} from './server.ts';
export const ACCOUNTS_MIGRATIONS: MigrationSource = {
  scope: 'accounts',
  dir: join(import.meta.dirname, 'migrations'),
};
