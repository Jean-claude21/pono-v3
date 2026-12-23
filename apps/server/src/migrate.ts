// Applies pending migrations, then exits. Run before each start in every environment.
// It connects as the tables' owner (DATABASE_OWNER_URL), or as DATABASE_URL when only one is set.
import { createDatabase, createLogger, loadConfig, runMigrations } from '@pono/platform';
import { MIGRATIONS } from './migrations.ts';

const config = loadConfig(process.env);
const log = createLogger(config.LOG_LEVEL);
const url = config.DATABASE_OWNER_URL ?? config.DATABASE_URL;
if (!url) {
  log.error('migrate needs DATABASE_OWNER_URL or DATABASE_URL');
  process.exit(1);
}
const db = createDatabase(url);
try {
  const applied = await runMigrations(db, MIGRATIONS);
  log.info('migrations applied', { count: applied.length, applied });
} catch (error) {
  log.error('migration failed', { error });
  process.exitCode = 1;
} finally {
  await db.end();
}
