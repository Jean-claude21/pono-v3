import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export { STEPS } from './catalog.ts';
export {
  readSteps,
  redGoesBack,
  setSteps,
  startingTests,
  startSteps,
  stepLevels,
  type StepsDeps,
} from './application.ts';
export {
  correctionPrompt,
  findingsOf,
  readFindings,
  readWeak,
  stepPrompt,
  weakFindings,
  type StepFile,
  type StepMaterial,
  type StepNeed,
} from './domain.ts';
export { stepsRoutes } from './server.ts';
export const STEPS_MIGRATIONS: MigrationSource = {
  scope: 'steps',
  dir: join(import.meta.dirname, 'migrations'),
};
