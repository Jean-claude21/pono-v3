import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';

export {
  goalSeen,
  goalsHeard,
  keptGoal,
  moveLimits,
  openGoals,
  readEffects,
  readMeasuring,
  readGoals,
  removeGoal,
  stopGoal,
  writeGoal,
} from './application.ts';
export { chooseTry } from './choice.ts';
export { countForGoal } from './count.ts';
export { runGoals } from './run.ts';
export { startGoal } from './start.ts';
export type { GoalsDeps, Guard, Planned, Watch } from './ports.ts';
export { goalsRoutes } from './server.ts';
export const GOALS_MIGRATIONS: MigrationSource = {
  scope: 'goals',
  dir: join(import.meta.dirname, 'migrations'),
};
