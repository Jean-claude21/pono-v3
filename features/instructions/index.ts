import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';

export {
  goOnReading,
  instructionAnswered,
  instructionSeen,
  instructionsNote,
  keepInstruction,
  openInstructions,
  pauseInstruction,
  readInstructions,
  removeInstruction,
  runInstructions,
  sayInstruction,
} from './application.ts';
export type { InstructionsDeps, ProjectNow } from './ports.ts';
export { instructionsRoutes } from './server.ts';
export const INSTRUCTIONS_MIGRATIONS: MigrationSource = {
  scope: 'instructions',
  dir: join(import.meta.dirname, 'migrations'),
};
