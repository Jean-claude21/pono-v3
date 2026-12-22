import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export {
  chooseDatabase,
  databaseAccess,
  forgetProjectTools,
  listTools,
  projectTools,
  type DatabaseAccess,
  type ToolsDeps,
} from './application.ts';
export { agentTools, callAgentTool, setAgentReads } from './agent.ts';
export { checkAddress, type Category, type Place } from './domain.ts';
export type { AgentScope, AgentTool, ToolAccess, ToolHost, ToolProblem } from './ports.ts';
export { toolsRoutes, type ToolsRoutesOptions } from './server.ts';
export const TOOLS_MIGRATIONS: MigrationSource = {
  scope: 'tools',
  dir: join(import.meta.dirname, 'migrations'),
};
