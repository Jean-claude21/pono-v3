import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export {
  askForFix,
  askToPrepare,
  failedReleases,
  followReleases,
  forgetReleases,
  liveSince,
  onlineSince,
  specsOnline,
  liveSites,
  releaseMeasures,
  moved as releaseMoved,
  noticeReceived,
  projectReleases,
  publish,
  resumeReleases,
  siteAddresses,
  siteExists,
  specAccepted,
  takeDown,
  type ReleasesDeps,
} from './application.ts';
export {
  checkDomain,
  connectDomain,
  lookAtDomains,
  removeDomain,
  resumeDomains,
} from './domains.ts';
export { projectSites, releasesSettled, servedSites, type OnlineSite } from './sites.ts';
export {
  goBack,
  goBackOn,
  goLive,
  liveChecks,
  liveReleases,
  restoreDatabase,
} from './production.ts';
export { callReleaseTool, releaseTool } from './agent.ts';
export type { AskSpec, Hostings, ReleasesCode, ReleasesDatabases } from './ports.ts';
export { hostingNoticeRoutes, releasesRoutes, type ReleasesRoutesOptions } from './server.ts';
export const RELEASES_MIGRATIONS: MigrationSource = {
  scope: 'releases',
  dir: join(import.meta.dirname, 'migrations'),
};
