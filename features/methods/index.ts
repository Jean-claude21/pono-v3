import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export {
  checkMethod,
  FRAMING_STEPS,
  LEVEL_QUESTION,
  levelOf,
  specGaps,
  type LevelPlan,
  type MethodCheck,
} from './domain.ts';
export {
  baseMethods,
  effectiveMethod,
  inFrench,
  methodText,
  readMethod,
  type KnownMethod,
} from './read.ts';
export { findMethod, listMethods, saveMethod, type SaveResult } from './application.ts';
export const METHODS_MIGRATIONS: MigrationSource = {
  scope: 'methods',
  dir: join(import.meta.dirname, 'migrations'),
};
