import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export * from './domain.ts';
export type {
  Camera,
  CodeHost,
  DatabaseBranches,
  AgentFile,
  AgentRuntime,
  AgentSignIn,
  IncludedAgent,
  IncludedAllowance,
  BridgeConnector,
  BridgeEntry,
  BridgeLink,
  SandboxHost,
} from './ports.ts';
export { includes, trialLeft } from './included.ts';
export {
  authorizePass,
  forgetProjectWork,
  issuePass,
  openSandbox,
  passHash,
  pauseSandbox,
  previewSandbox,
  sandboxInstances,
  sandboxOf,
  stopSandbox,
  type PassGrant,
  type Sandbox,
  type WorkDeps,
} from './application.ts';
export {
  cancelWork,
  continueWork,
  deliver,
  agentLimits,
  launchableAgents,
  mergePullRequest,
  releaseBranch,
  specLooksClosed,
  nextSpecBranch,
  previewSpec,
  projectAgents,
  projectBusy,
  projectFiles,
  stagingPaths,
  refreshAppSecrets,
  pullRequestChecks,
  pullRequestFiles,
  shareProgress,
  worksOfSpec,
  captureKeys,
  captureOf,
  proofOf,
  followWork,
  forgetSessions,
  listWorks,
  resumeWorks,
  checksFailed,
  correctionsAllowed,
  startAsk,
  startStep,
  startVerify,
  startJudge,
  startReview,
  startWork,
  workItems,
  workOf,
  type Capture,
  type Delivered,
  type Work,
  type WorkItem,
} from './works.ts';
export {
  endAgentSignIn,
  finishAgentSignIn,
  projectSignIns,
  startAgentSignIn,
  type ProjectSignIn,
} from './agent-access.ts';
export * from './git.ts';
export { webSocketBridge } from './bridge-client.ts';
export { codeHostRoutes, relayRoutes, workRoutes, type WorkRoutesOptions } from './server.ts';
export const WORK_MIGRATIONS: MigrationSource = {
  scope: 'work',
  dir: join(import.meta.dirname, 'migrations'),
};
