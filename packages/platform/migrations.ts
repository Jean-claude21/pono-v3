import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Database } from './db.ts';

/** A directory of numbered .sql files owned by one package or feature, e.g. platform. */
export interface MigrationSource {
  scope: string;
  dir: string;
}

const LOCK = 'pono_migrations';

/**
 * Applies each pending file once, in order (sources in the order given, files by name), each in
 * its own transaction. A file already applied but since edited stops everything: migrations are
 * only ever added. Concurrent runs wait on an advisory lock.
 */
export async function runMigrations(db: Database, sources: MigrationSource[]): Promise<string[]> {
  const client = await db.connect();
  const applied: string[] = [];
  try {
    await client.query('select pg_advisory_lock(hashtext($1))', [LOCK]);
    await client.query(`create table if not exists pono_migrations (
      id text primary key,
      checksum text not null,
      applied_at timestamptz not null default now()
    )`);
    // Locked by default: with no policy, only its owner (the migration runner) reads it.
    await client.query('alter table pono_migrations enable row level security');
    const done = new Map(
      (
        await client.query<{ id: string; checksum: string }>(
          'select id, checksum from pono_migrations',
        )
      ).rows.map((row) => [row.id, row.checksum]),
    );

    for (const source of sources) {
      const files = readdirSync(source.dir)
        .filter((name) => name.endsWith('.sql'))
        .sort();
      for (const file of files) {
        const id = `${source.scope}/${file}`;
        const sql = readFileSync(join(source.dir, file), 'utf8');
        const checksum = createHash('sha256').update(sql).digest('hex');
        const previous = done.get(id);
        if (previous !== undefined) {
          if (previous !== checksum)
            throw new Error(`migration ${id} was edited after it was applied`);
          continue;
        }
        await client.query('begin');
        try {
          await client.query(sql);
          await client.query('insert into pono_migrations (id, checksum) values ($1, $2)', [
            id,
            checksum,
          ]);
          await client.query('commit');
        } catch (error) {
          await client.query('rollback');
          throw error;
        }
        applied.push(id);
      }
    }
    return applied;
  } finally {
    await client.query('select pg_advisory_unlock(hashtext($1))', [LOCK]).catch(() => {});
    client.release();
  }
}

/**
 * Lets the server's role read and write what the owner's migrations created (spec 059). It owns
 * nothing: it can neither change a table nor step around row level security.
 */
export async function grantToServer(owner: Database, role: string): Promise<void> {
  const client = await owner.connect();
  try {
    const name = client.escapeIdentifier(role);
    await client.query(`grant usage on schema public to ${name}`);
    await client.query(
      `grant select, insert, update, delete on all tables in schema public to ${name}`,
    );
    await client.query(`grant usage, select on all sequences in schema public to ${name}`);
    await client.query(`grant execute on all functions in schema public to ${name}`);
    await client.query(`revoke all on pono_migrations from ${name}`);
  } finally {
    client.release();
  }
}

/** The platform's own migrations. */
export const PLATFORM_MIGRATIONS: MigrationSource = {
  scope: 'platform',
  dir: join(import.meta.dirname, 'migrations'),
};
