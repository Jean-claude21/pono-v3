import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export {
  chooseDatabase,
  chooseTool,
  chosenTools,
  databaseAccess,
  forgetProjectTools,
  leaveTool,
  listTools,
  problemOf,
  offeredMeasures,
  projectAudience,
  projectHosting,
  projectTools,
  projectTracker,
  type ChosenTool,
  type DatabaseAccess,
  type ProjectAudience,
  type ProjectHosting,
  type ToolsDeps,
} from './application.ts';
export { databaseMove, takeDatabases, type DatabaseMove } from './move.ts';
export { agentTools, callAgentTool, setAgentReads } from './agent.ts';
export { checkAddress, type Category, type Place } from './domain.ts';
export type {
  AgentScope,
  AgentTool,
  DeployState,
  MeasurePeriod,
  MeasureReading,
  Opened,
  Opening,
  SiteHost,
  SiteRepository,
  ToolAccess,
  ToolHost,
  ToolProblem,
} from './ports.ts';
export { toolsRoutes, type ToolsRoutesOptions } from './server.ts';
export const TOOLS_MIGRATIONS: MigrationSource = {
  scope: 'tools',
  dir: join(import.meta.dirname, 'migrations'),
};
