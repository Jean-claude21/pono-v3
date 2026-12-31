import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export {
  letter,
  mailOf,
  releaseKey,
  signalKey,
  instructionKey,
  loopKey,
  askKey,
  goalKey,
  ringKey,
  secretKey,
  specKey,
  type Waiting,
  type WaitingKind,
} from './domain.ts';
export {
  mailSetting,
  notifyWaiting,
  setMail,
  waitingFor,
  type InboxDeps,
  type Mailer,
} from './application.ts';
export { readSummary, sendSummaries, setSummary, summaryOf } from './summary.ts';
export { summaryWords, type Summary } from './domain-summary.ts';
export { boardOf, type BoardDeps, type BoardFacts } from './board.ts';
export { inboxRoutes } from './server.ts';
export const INBOX_MIGRATIONS: MigrationSource = {
  scope: 'inbox',
  dir: join(import.meta.dirname, 'migrations'),
};
