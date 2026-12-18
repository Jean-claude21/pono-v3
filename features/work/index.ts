import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export * from './domain.ts';
export type { AgentRuntime, SandboxHost } from './ports.ts';
export {
  authorizePass,
  issuePass,
  openSandbox,
  passHash,
  pauseSandbox,
  previewSandbox,
  sandboxOf,
  stopSandbox,
  type Sandbox,
  type WorkDeps,
} from './application.ts';
export { relayRoutes, workRoutes, type WorkRoutesOptions } from './server.ts';
export const WORK_MIGRATIONS: MigrationSource = {
  scope: 'work',
  dir: join(import.meta.dirname, 'migrations'),
};
