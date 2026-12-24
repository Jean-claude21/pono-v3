import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export { MAX_INVITES, MAX_MEMBERS, type Role } from './domain.ts';
export {
  acceptInvite,
  cancelInvite,
  changeRole,
  invite,
  readInvite,
  readPeople,
  removeMember,
} from './people.ts';
export {
  leaveShared,
  sharedProject,
  sharedProjects,
  sharedPropose,
  sharedRoadmap,
  sharedSpec,
  type MembersDeps,
} from './shared.ts';
export { answerHelp, askHelp, closeHelp, openHelp, readHelp } from './help.ts';
export { membersRoutes } from './server.ts';
export const MEMBERS_MIGRATIONS: MigrationSource = {
  scope: 'members',
  dir: join(import.meta.dirname, 'migrations'),
};
