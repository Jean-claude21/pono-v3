import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export { DEFAULTS, startIn } from './domain.ts';
export {
  autonomyRules,
  plansCut,
  readAutonomy,
  setAutonomy,
  type AutonomyDeps,
} from './application.ts';
export { autonomyRoutes } from './server.ts';
export const AUTONOMY_MIGRATIONS: MigrationSource = {
  scope: 'autonomy',
  dir: join(import.meta.dirname, 'migrations'),
};
