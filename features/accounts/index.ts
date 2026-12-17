import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export * from './domain.ts';
export type { IdentityProvider } from './ports.ts';
export {
  acceptTerms,
  hashToken,
  listAccounts,
  resolveSession,
  signIn,
  signOut,
} from './application.ts';
export { accountsRoutes, SESSION_COOKIE, type AccountsRoutesOptions } from './server.ts';
export const ACCOUNTS_MIGRATIONS: MigrationSource = {
  scope: 'accounts',
  dir: join(import.meta.dirname, 'migrations'),
};
