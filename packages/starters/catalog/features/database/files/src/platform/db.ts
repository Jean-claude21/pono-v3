/**
 * The application's Postgres (ready feature « database »). The pool opens at the first query and
 * lets its connections go after 10 seconds idle, so a serverless database can sleep. The files of
 * `migrations/` are applied once, in name order, before the first query runs.
 */
import pg from 'pg';

export interface Queryable {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}

export interface Db extends Queryable {
  /** Runs `work` in one transaction: everything or nothing. */
  transaction<T>(work: (tx: Queryable) => Promise<T>): Promise<T>;
  end(): Promise<void>;
}

/** `migrations/*.sql`, read when the application is built. */
const bundled = import.meta.glob('/migrations/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

export function migrationsOf(files: Record<string, string>): { name: string; sql: string }[] {
  return Object.entries(files)
    .map(([path, sql]) => ({ name: path.split('/').pop()!, sql }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function migrate(pool: pg.Pool, migrations: { name: string; sql: string }[]) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    // One process at a time: two servers starting together apply each file once.
    await client.query('select pg_advisory_xact_lock(724113)');
    await client.query(
      'create table if not exists app_migrations (name text primary key, applied_at timestamptz not null default now())',
    );
    const done = new Set(
      (await client.query<{ name: string }>('select name from app_migrations')).rows.map(
        (row) => row.name,
      ),
    );
    for (const migration of migrations) {
      if (done.has(migration.name)) continue;
      await client.query(migration.sql);
      await client.query('insert into app_migrations (name) values ($1)', [migration.name]);
    }
    await client.query('commit');
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}

export function openDb(url: string, files: Record<string, string> = bundled): Db {
  const pool = new pg.Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10_000 });
  let ready: Promise<void> | null = null;
  const prepared = () => {
    ready ??= migrate(pool, migrationsOf(files)).catch((error: unknown) => {
      ready = null;
      throw error;
    });
    return ready;
  };
  return {
    async query<T>(sql: string, params: unknown[] = []) {
      await prepared();
      return (await pool.query(sql, params)).rows as T[];
    },
    async transaction<T>(work: (tx: Queryable) => Promise<T>) {
      await prepared();
      const client = await pool.connect();
      try {
        await client.query('begin');
        const result = await work({
          query: async <R>(sql: string, params: unknown[] = []) =>
            (await client.query(sql, params)).rows as R[],
        });
        await client.query('commit');
        return result;
      } catch (error) {
        await client.query('rollback');
        throw error;
      } finally {
        client.release();
      }
    },
    end: () => pool.end(),
  };
}

let shared: Db | null = null;

/** The application's database, on `DATABASE_URL`. */
export function db(): Db {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  shared ??= openDb(url);
  return shared;
}

/**
 * For tests: a database in a schema of its own on `TEST_DATABASE_URL`, dropped by `drop()`.
 * `null` without `TEST_DATABASE_URL` (the test is then skipped).
 */
export async function testDb(): Promise<(Db & { drop(): Promise<void> }) | null> {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return null;
  const schema = `t_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const admin = new pg.Client({ connectionString: url });
  await admin.connect();
  await admin.query(`create schema ${schema}`);
  await admin.end();
  const scoped = new URL(url);
  scoped.searchParams.set('options', `-c search_path=${schema}`);
  const opened = openDb(scoped.toString());
  return {
    ...opened,
    async drop() {
      await opened.end();
      const client = new pg.Client({ connectionString: url });
      await client.connect();
      await client.query(`drop schema ${schema} cascade`);
      await client.end();
    },
  };
}
