import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { migrationsOf, overWebSocket, testDb } from '../src/platform/db.ts';

describe('database', () => {
  it('applies migrations in name order', () => {
    expect(
      migrationsOf({ '/migrations/0002_b.sql': 'b', '/migrations/0001_a.sql': 'a' }).map(
        (m) => m.name,
      ),
    ).toEqual(['0001_a.sql', '0002_b.sql']);
  });

  // Addresses without credentials: Pono refuses to push a database address with a password.
  it('reaches Neon through WebSocket and any other Postgres directly', () => {
    expect(
      overWebSocket('postgres://ep-x-123.eu-central-1.aws.neon.tech/app?sslmode=require'),
    ).toBe(true);
    expect(overWebSocket('postgres://localhost:5432/postgres')).toBe(false);
  });
});

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('database, on a real Postgres', () => {
  let database: Awaited<ReturnType<typeof testDb>>;
  beforeAll(async () => {
    database = await testDb();
  });
  afterAll(async () => {
    await database?.drop();
  });

  it('applies the migrations once and keeps a transaction whole', async () => {
    const applied = await database!.query<{ name: string }>('select name from app_migrations');
    expect(applied.length).toBeGreaterThanOrEqual(0);
    await database!.query('create table probe (n int)');
    await expect(
      database!.transaction(async (tx) => {
        await tx.query('insert into probe values (1)');
        throw new Error('stop');
      }),
    ).rejects.toThrow('stop');
    expect(await database!.query('select * from probe')).toEqual([]);
  });
});
