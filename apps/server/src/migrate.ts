// Applies pending migrations, then exits. Run before each start in every environment.
import {
  createDatabase,
  createLogger,
  loadConfig,
  PLATFORM_MIGRATIONS,
  runMigrations,
} from '@pono/platform';

const config = loadConfig(process.env);
const log = createLogger(config.LOG_LEVEL);
if (!config.DATABASE_URL) {
  log.error('migrate needs DATABASE_URL');
  process.exit(1);
}
const db = createDatabase(config.DATABASE_URL);
try {
  // Each feature adds its source here, after the platform's, as it gains tables.
  const applied = await runMigrations(db, [PLATFORM_MIGRATIONS]);
  log.info('migrations applied', { count: applied.length, applied });
} catch (error) {
  log.error('migration failed', { error });
  process.exitCode = 1;
} finally {
  await db.end();
}
