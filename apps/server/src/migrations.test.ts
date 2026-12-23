import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabase, runMigrations, type Database } from '@pono/platform';
import { COPIED, SKIPPED } from '@pono/privacy';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import { MIGRATIONS } from './migrations.ts';

const adminUrl = process.env.PONO_TEST_DATABASE_URL;

describe.skipIf(!adminUrl)('the tables as they are served', () => {
  let test: TestDatabase;
  let db: Database;
  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [...MIGRATIONS]);
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  // The feature's own test names its migrations by hand and once missed two tables (028).
  it('gives the person a copy of every table that holds their account, or says why not', async () => {
    const { rows } = await db.query<{ table_name: string }>(
      `select distinct table_name from information_schema.columns
       where table_schema = 'public' and column_name = 'account_id'`,
    );
    const known = new Set([...COPIED.map((part) => part.table), ...Object.keys(SKIPPED)]);
    expect(rows.map((r) => r.table_name).filter((name) => !known.has(name))).toEqual([]);
  });

  it('forces row level security on them', async () => {
    const { rows } = await db.query<{ relname: string }>(
      `select c.relname from pg_class c join information_schema.columns k
         on k.table_name = c.relname and k.table_schema = 'public' and k.column_name = 'account_id'
       where c.relkind = 'r' and not (c.relrowsecurity and c.relforcerowsecurity)`,
    );
    expect(rows).toEqual([]);
  });
});
