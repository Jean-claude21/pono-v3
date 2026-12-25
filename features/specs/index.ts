import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export * from './domain.ts';
export type { ChangedFiles, SpecBrief, SpecsAutonomy, SpecsWork, SpecWork } from './ports.ts';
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
  ciPrompt,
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
