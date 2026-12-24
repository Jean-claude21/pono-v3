import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';

export {
  editLoop,
  feasible,
  loopSeen,
  openLoops,
  pauseLoop,
  readLoops,
  removeLoop,
  runLoops,
  writeLoop,
  type Answer,
} from './application.ts';
export type { LoopsDeps } from './ports.ts';
export { loopsRoutes } from './server.ts';
export const LOOPS_MIGRATIONS: MigrationSource = {
  scope: 'loops',
  dir: join(import.meta.dirname, 'migrations'),
};
