import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export {
  ACCOUNT_COLUMNS,
  confirmsLogin,
  COPIED,
  copyName,
  JOURNAL_MONTHS,
  LINK_MINUTES,
  SECRET_COLUMN,
  SKIPPED,
  type CopiedTable,
} from './domain.ts';
export {
  accountData,
  dataByLink,
  dataLink,
  deleteAccount,
  pruneJournal,
  resetPruneClock,
  type PrivacyDeps,
} from './application.ts';
export { privacyRoutes } from './server.ts';
export const PRIVACY_MIGRATIONS: MigrationSource = {
  scope: 'privacy',
  dir: join(import.meta.dirname, 'migrations'),
};
