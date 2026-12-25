import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export * from './domain.ts';
export type {
  ChangedFiles,
  SpecBrief,
  SpecsAutonomy,
  SpecsSteps,
  SpecsWork,
  StepReads,
  SpecWork,
} from './ports.ts';
export {
  decideSpec,
  filesOf,
  listSpecs,
  moveFirst,
  proposeSpec,
  pullRequestClosed,
  remarkReceived,
  requestsAnswered,
  pump,
  replanSpecs,
  resumeLimited,
  resumeQueues,
  setIndependent,
  specOf,
  startOn,
  checksFailed,
  checksPassed,
  ciPrompt,
  stepAnswered,
  verdictGiven,
  wakeSpecs,
  reviewGiven,
  nextRequest,
  type ReviewAnswer,
  type SpecReview,
  workEnded,
  type DecisionRecord,
  type Source,
  type Spec,
  type SpecsDeps,
} from './application.ts';
export { specsRoutes, specView, type SpecsRoutesOptions } from './server.ts';
export const SPECS_MIGRATIONS: MigrationSource = {
  scope: 'specs',
  dir: join(import.meta.dirname, 'migrations'),
};
