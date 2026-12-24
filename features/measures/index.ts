import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';

export { askSetup, readMeasures } from './application.ts';
export { daysOf } from './domain.ts';
export type { MeasuresDeps, MeasureSource } from './ports.ts';
export { measuresRoutes } from './server.ts';
export const MEASURES_MIGRATIONS: MigrationSource = {
  scope: 'measures',
  dir: join(import.meta.dirname, 'migrations'),
};
