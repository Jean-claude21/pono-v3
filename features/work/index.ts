import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export * from './domain.ts';
export type {
  AgentFile,
  AgentRuntime,
  BridgeConnector,
  BridgeEntry,
  BridgeLink,
  SandboxHost,
} from './ports.ts';
export {
  authorizePass,
  issuePass,
  openSandbox,
  passHash,
  pauseSandbox,
  previewSandbox,
  sandboxOf,
  stopSandbox,
  type PassGrant,
  type Sandbox,
  type WorkDeps,
} from './application.ts';
export {
  cancelWork,
  forgetSessions,
  listWorks,
  resumeWorks,
  startWork,
  workItems,
  workOf,
  type Work,
  type WorkItem,
} from './works.ts';
export { webSocketBridge } from './bridge-client.ts';
export { relayRoutes, workRoutes, type WorkRoutesOptions } from './server.ts';
export const WORK_MIGRATIONS: MigrationSource = {
  scope: 'work',
  dir: join(import.meta.dirname, 'migrations'),
};
