import { PLATFORM_MIGRATIONS } from '@pono/platform';
import { ACCOUNTS_MIGRATIONS } from '@pono/accounts';
import { KEYS_MIGRATIONS } from '@pono/keys';
import { METHODS_MIGRATIONS } from '@pono/methods';
import { ROADMAP_MIGRATIONS } from '@pono/roadmap';
import { INBOX_MIGRATIONS } from '@pono/inbox';
import { MEMBERS_MIGRATIONS } from '@pono/members';
import { HANDOVER_MIGRATIONS } from '@pono/handover';
import { PRIVACY_MIGRATIONS } from '@pono/privacy';
import { IMAGES_MIGRATIONS } from '@pono/images';
import { AUTONOMY_MIGRATIONS } from '@pono/autonomy';
import { SECRETS_MIGRATIONS } from '@pono/secrets';
import { TOOLS_MIGRATIONS } from '@pono/tools';
import { LIBRARY_MIGRATIONS } from '@pono/library';
import { RELEASES_MIGRATIONS } from '@pono/releases';
import { BELLS_MIGRATIONS } from '@pono/bells';
import { LOAD_MIGRATIONS } from '@pono/load';
import { STEPS_MIGRATIONS } from '@pono/steps';
import { GOALS_MIGRATIONS } from '@pono/goals';
import { INSTRUCTIONS_MIGRATIONS } from '@pono/instructions';
import { LOOPS_MIGRATIONS } from '@pono/loops';
import { MEASURES_MIGRATIONS } from '@pono/measures';
import { SIGNALS_MIGRATIONS } from '@pono/signals';
import { PROJECTS_MIGRATIONS } from '@pono/projects';
import { WORK_MIGRATIONS } from '@pono/work';
import { SPECS_MIGRATIONS } from '@pono/specs';
import { CONNECTOR_MIGRATIONS } from '@pono/connector';
import { MONITORING_MIGRATIONS } from '@pono/monitoring';
import { BENCH_MIGRATIONS } from '@pono/bench';

/** The platform first; then each feature that owns tables, after those it refers to. */
export const MIGRATIONS = [
  PLATFORM_MIGRATIONS,
  ACCOUNTS_MIGRATIONS,
  KEYS_MIGRATIONS,
  METHODS_MIGRATIONS,
  PROJECTS_MIGRATIONS,
  WORK_MIGRATIONS,
  SPECS_MIGRATIONS,
  ROADMAP_MIGRATIONS,
  INBOX_MIGRATIONS,
  IMAGES_MIGRATIONS,
  SECRETS_MIGRATIONS,
  TOOLS_MIGRATIONS,
  LIBRARY_MIGRATIONS,
  RELEASES_MIGRATIONS,
  SIGNALS_MIGRATIONS,
  MEASURES_MIGRATIONS,
  LOOPS_MIGRATIONS,
  INSTRUCTIONS_MIGRATIONS,
  GOALS_MIGRATIONS,
  BELLS_MIGRATIONS,
  STEPS_MIGRATIONS,
  LOAD_MIGRATIONS,
  HANDOVER_MIGRATIONS,
  MEMBERS_MIGRATIONS,
  AUTONOMY_MIGRATIONS,
  CONNECTOR_MIGRATIONS,
  MONITORING_MIGRATIONS,
  BENCH_MIGRATIONS,
  PRIVACY_MIGRATIONS,
];
