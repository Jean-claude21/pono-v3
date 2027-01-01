import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export * from './domain.ts';
export {
  agentStatuses,
  connectAgent,
  disconnectAgent,
  learnEnds,
  openConnection,
  recordQuota,
  type AgentStatus,
} from './application.ts';
export { keysRoutes, type KeysRoutesOptions } from './server.ts';
export const KEYS_MIGRATIONS: MigrationSource = {
  scope: 'keys',
  dir: join(import.meta.dirname, 'migrations'),
};
