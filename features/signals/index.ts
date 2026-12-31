import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';

export {
  askSetup,
  checksEnded,
  faultyNow,
  ignoreSignal,
  look,
  openSignals,
  readSignals,
  repairSignal,
  signalMeasures,
  signalsSettled,
  signalVariables,
  siteGone,
  siteLive,
  watchSites,
} from './application.ts';
export { nextHour } from './domain.ts';
export { LOCK_FILE } from './domain-packages.ts';
export { createSignalsMemory, type SignalsDeps } from './ports.ts';
export { signalNoticeRoutes, signalsRoutes } from './server.ts';
export const SIGNALS_MIGRATIONS: MigrationSource = {
  scope: 'signals',
  dir: join(import.meta.dirname, 'migrations'),
};
