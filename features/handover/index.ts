import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export {
  copyLink,
  handoverSheet,
  leaveProject,
  readHandover,
  type HandoverDeps,
} from './application.ts';
export { sheetText, type Language } from './domain.ts';
export { handoverRoutes, type HandoverRoutesOptions } from './server.ts';
export const HANDOVER_MIGRATIONS: MigrationSource = {
  scope: 'handover',
  dir: join(import.meta.dirname, 'migrations'),
};
