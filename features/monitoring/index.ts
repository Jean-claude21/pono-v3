import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export * from './domain.ts';
export type { DatabaseUsageSource, HealthCheck, InstancesSource, SpendSource } from './ports.ts';
export {
  health,
  incidents,
  minutesOf,
  overview,
  recordIncident,
  type HealthResult,
  type Incident,
  type MonitoringDeps,
  type Overview,
} from './application.ts';
export { monitoringRoutes } from './server.ts';
export const MONITORING_MIGRATIONS: MigrationSource = {
  scope: 'monitoring',
  dir: join(import.meta.dirname, 'migrations'),
};
