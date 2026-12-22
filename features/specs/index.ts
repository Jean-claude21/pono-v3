import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export * from './domain.ts';
export type { SpecBrief, SpecsWork, SpecWork } from './ports.ts';
export {
  decideSpec,
  listSpecs,
  moveFirst,
  proposeSpec,
  pullRequestClosed,
  pump,
  resumeLimited,
  resumeQueues,
  specOf,
  checksFailed,
  ciPrompt,
  verdictGiven,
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
