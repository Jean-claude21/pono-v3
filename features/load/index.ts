import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export {
  closeLoads,
  loadFinding,
  readLoad,
  setLoad,
  startLoad,
  testReleased,
  type LoadDeps,
} from './application.ts';
export { loadRoutes } from './server.ts';
export const LOAD_MIGRATIONS: MigrationSource = {
  scope: 'load',
  dir: join(import.meta.dirname, 'migrations'),
};
