// Applies pending migrations, then exits. Run before each start in every environment.
// It connects as the tables' owner (DATABASE_OWNER_URL), or as DATABASE_URL when only one is set.
import { ACCOUNTS_MIGRATIONS } from '@pono/accounts';
import { KEYS_MIGRATIONS } from '@pono/keys';
import { METHODS_MIGRATIONS } from '@pono/methods';
import { ROADMAP_MIGRATIONS } from '@pono/roadmap';
import { INBOX_MIGRATIONS } from '@pono/inbox';
import { PRIVACY_MIGRATIONS } from '@pono/privacy';
import { IMAGES_MIGRATIONS } from '@pono/images';
import { AUTONOMY_MIGRATIONS } from '@pono/autonomy';
import { SECRETS_MIGRATIONS } from '@pono/secrets';
import { TOOLS_MIGRATIONS } from '@pono/tools';
import { LIBRARY_MIGRATIONS } from '@pono/library';
import { RELEASES_MIGRATIONS } from '@pono/releases';
import { PROJECTS_MIGRATIONS } from '@pono/projects';
import { WORK_MIGRATIONS } from '@pono/work';
import { SPECS_MIGRATIONS } from '@pono/specs';
import { CONNECTOR_MIGRATIONS } from '@pono/connector';
import { MONITORING_MIGRATIONS } from '@pono/monitoring';
import { BENCH_MIGRATIONS } from '@pono/bench';
import {
  createDatabase,
  createLogger,
  loadConfig,
  PLATFORM_MIGRATIONS,
  runMigrations,
} from '@pono/platform';

const config = loadConfig(process.env);
const log = createLogger(config.LOG_LEVEL);
const url = config.DATABASE_OWNER_URL ?? config.DATABASE_URL;
if (!url) {
  log.error('migrate needs DATABASE_OWNER_URL or DATABASE_URL');
  process.exit(1);
}
const db = createDatabase(url);
try {
  // The platform first; then each feature that owns tables.
  const applied = await runMigrations(db, [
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
    AUTONOMY_MIGRATIONS,
    CONNECTOR_MIGRATIONS,
    MONITORING_MIGRATIONS,
    BENCH_MIGRATIONS,
    PRIVACY_MIGRATIONS,
  ]);
  log.info('migrations applied', { count: applied.length, applied });
} catch (error) {
  log.error('migration failed', { error });
  process.exitCode = 1;
} finally {
  await db.end();
}
