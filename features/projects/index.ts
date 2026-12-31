import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export * from './domain.ts';
export { HostError, type DatabaseHost, type RepositoryHost } from './ports.ts';
export {
  createProject,
  databaseAddress,
  deleteProject,
  findProject,
  frameOfProject,
  forgetProject,
  importableRepositories,
  importProject,
  listProjects,
  namesProject,
  resources,
  resumeProject,
  writeFrame,
  type Project,
  type ProjectResource,
  type ProjectsDeps,
} from './application.ts';
export { projectsRoutes, type ProjectsRoutesOptions } from './server.ts';
export const PROJECTS_MIGRATIONS: MigrationSource = {
  scope: 'projects',
  dir: join(import.meta.dirname, 'migrations'),
};
