import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';

export { askFigure, askSetup, readMeasures } from './application.ts';
export { daysOf } from './domain.ts';
export { figuresVariables } from './own.ts';
export type { MeasuresDeps, MeasureSource, OwnFigures } from './ports.ts';
export { measuresRoutes } from './server.ts';
export const MEASURES_MIGRATIONS: MigrationSource = {
  scope: 'measures',
  dir: join(import.meta.dirname, 'migrations'),
};
