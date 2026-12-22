import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export {
  listSkills,
  projectSkills,
  projectSkillSet,
  turnSkill,
  type LibraryDeps,
  type SkillForAgent,
} from './application.ts';
export type { SkillDirectory, SkillSource } from './ports.ts';
export { libraryRoutes, type LibraryRoutesOptions } from './server.ts';
export const LIBRARY_MIGRATIONS: MigrationSource = {
  scope: 'library',
  dir: join(import.meta.dirname, 'migrations'),
};
