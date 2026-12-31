import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';

export {
  editLoop,
  feasible,
  figuresOf,
  keptLoops,
  loopSeen,
  openLoops,
  pauseLoop,
  readable,
  readLoops,
  removeLoop,
  runLoops,
  writeLoop,
  type Answer,
  type Readable,
} from './application.ts';
export { covers, lastReading, nextReading, resultOf } from './domain.ts';
export type { LoopsDeps, Person } from './ports.ts';
export { loopsRoutes } from './server.ts';
export const LOOPS_MIGRATIONS: MigrationSource = {
  scope: 'loops',
  dir: join(import.meta.dirname, 'migrations'),
};
