import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';

export {
  arrivalSeen,
  bellsSettled,
  cardOf,
  codeArrived,
  feedbackAddress,
  listenTo,
  openArrivals,
  readWakeUps,
  removeBell,
  replaceAddress,
  pruneArrivals,
  tally,
  writeBell,
} from './application.ts';
export { createBellsMemory, type BellsDeps, type CodeArrival } from './ports.ts';
export { bellRoutes, wakeUpRoutes } from './server.ts';
export const BELLS_MIGRATIONS: MigrationSource = {
  scope: 'bells',
  dir: join(import.meta.dirname, 'migrations'),
};
