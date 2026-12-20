import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export * from './domain.ts';
export { fingerprint, readReferences } from './read.ts';
export {
  autoBench,
  benchJudged,
  benchSlug,
  benchVerified,
  benchView,
  startBench,
  type BenchCapture,
  type BenchDeps,
} from './application.ts';
export { benchRoutes } from './server.ts';
export const BENCH_MIGRATIONS: MigrationSource = {
  scope: 'bench',
  dir: join(import.meta.dirname, 'migrations'),
};
