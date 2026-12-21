import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export { connectorRoutes, type ConnectorRoutesOptions } from './server.ts';
export {
  callTool,
  INSTRUCTIONS,
  TOOLS,
  type ConnectorDeps,
  type PrivacyTools,
  type ToolResult,
} from './tools.ts';
export { personOf, revokeAssistant, connectedAssistants } from './oauth.ts';
export const CONNECTOR_MIGRATIONS: MigrationSource = {
  scope: 'connector',
  dir: join(import.meta.dirname, 'migrations'),
};
