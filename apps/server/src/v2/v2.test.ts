import { createServer, type Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import { createDatabase, PLATFORM_MIGRATIONS, runMigrations, type Database } from '@pono/platform';
import { PROJECTS_MIGRATIONS } from '@pono/projects';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import { chosen, migrationPlan, planLines, type V2Project } from './plan.ts';
import { importThrough, readV2, readV3 } from './read.ts';

const projects: V2Project[] = [
  { name: 'shop', repository: 'ana/shop', hosting: 'host-a', owner: 'ana' },
  { name: 'blog', repository: 'ana/blog', hosting: null, owner: 'ana' },
  { name: 'cafe', repository: 'bob/cafe', hosting: null, owner: 'bob' },
];

describe('the v2 → v3 plan (033)', () => {
  it('says for each project: in the v3, to import, or waiting for the account (C1)', () => {
    const plan = migrationPlan(['Ana', 'bob'], projects, {
      accounts: ['ana'],
      repositories: [{ login: 'ana', repository: 'Ana/Blog' }],
    });
    expect(plan).toEqual([
      { kind: 'account', login: 'Ana', state: 'present' },
      {
        kind: 'project',
        login: 'Ana',
        name: 'shop',
        repository: 'ana/shop',
        hosting: 'host-a',
        state: 'to_import',
      },
      {
        kind: 'project',
        login: 'Ana',
        name: 'blog',
        repository: 'ana/blog',
        hosting: null,
        state: 'in_v3',
      },
      { kind: 'account', login: 'bob', state: 'sign_in_first' },
      {
        kind: 'project',
        login: 'bob',
        name: 'cafe',
        repository: 'bob/cafe',
        hosting: null,
        state: 'no_account',
      },
    ]);
    const lines = planLines(plan);
    expect(lines[1]).toBe(
      '  project shop (ana/shop): to import (022 path); hosted on host-a by the v2, to take back after 025',
    );
    expect(lines[3]).toBe(
      'account bob: no v3 account yet: the person signs in once, then run again',
    );
  });

  it('applies only to the named repositories planned « to import » (C3)', () => {
    const plan = migrationPlan(['ana', 'bob'], projects, {
      accounts: ['ana'],
      repositories: [{ login: 'ana', repository: 'ana/blog' }],
    });
    expect(chosen(plan, ['ana/shop', 'ana/blog', 'bob/cafe']).map((i) => i.repository)).toEqual([
      'ana/shop',
    ]);
    expect(chosen(plan, ['other/repo'])).toEqual([]);
  });
});

const adminUrl = process.env.PONO_TEST_DATABASE_URL;

describe.skipIf(!adminUrl)(
  'reading the v2 and importing into the v3, on a real Postgres (033)',
  () => {
    let v2Test: TestDatabase;
    let v3Test: TestDatabase;
    let v2: Database;
    let v3: Database;
    let server: Server;
    let api = '';
    const received: {
      cookie: string | undefined;
      origin: string | undefined;
      body: string;
      live: number;
    }[] = [];

    beforeAll(async () => {
      v2Test = await createTestDatabase(adminUrl!);
      v3Test = await createTestDatabase(adminUrl!);
      v2 = createDatabase(v2Test.url);
      v3 = createDatabase(v3Test.url);
      // A small v2: the tables the script reads.
      await v2.query(`
      create table people (id uuid primary key default gen_random_uuid(), login text, created_at timestamptz default now());
      create table organizations (id uuid primary key default gen_random_uuid());
      create table members (organization_id uuid, person_id uuid);
      create table projects (name text, repository text, hosting_provider text, organization_id uuid, created_at timestamptz default now());
      with p as (insert into people (login) values ('ana') returning id),
           o as (insert into organizations default values returning id),
           m as (insert into members select o.id, p.id from o, p returning organization_id)
      insert into projects (name, repository, hosting_provider, organization_id)
        select 'shop', 'ana/shop', 'host-a', organization_id from m;
    `);
      await runMigrations(v3, [PLATFORM_MIGRATIONS, ACCOUNTS_MIGRATIONS, PROJECTS_MIGRATIONS]);
      await signIn(
        v3,
        { provider: 'fake', subject: 'ana', login: 'ana', name: null, email: null },
        { adminLogins: [] },
      );
      await v3.query('delete from sessions');
      // Stands for the v3 API: records what the import route receives.
      server = createServer((req, res) => {
        let body = '';
        req.on('data', (chunk) => (body += chunk));
        req.on('end', async () => {
          const live = await v3.query('select 1 from sessions');
          received.push({
            cookie: req.headers.cookie,
            origin: req.headers.origin,
            body,
            live: live.rowCount ?? 0,
          });
          res.writeHead(req.url === '/v1/projects/import' ? 201 : 404).end('{}');
        });
      });
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      const address = server.address();
      api = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
    });
    afterAll(async () => {
      server?.close();
      await v2?.end();
      await v3?.end();
      await v2Test?.drop();
      await v3Test?.drop();
    });

    it('reads people and projects with their owner (C1)', async () => {
      expect(await readV2(v2)).toEqual({
        people: ['ana'],
        projects: [{ name: 'shop', repository: 'ana/shop', hosting: 'host-a', owner: 'ana' }],
      });
      expect(await readV3(v3)).toEqual({ accounts: ['ana'], repositories: [] });
    });

    it('reads the v2 in a transaction where Postgres refuses any write (C2)', async () => {
      // A view that writes when read: the read-only transaction must refuse it.
      await v2.query(`
      create table touched (at timestamptz default now());
      create function touch() returns boolean language plpgsql volatile as
        $$ begin insert into touched default values; return true; end $$;
      alter table people rename to people_rows;
      create view people as select * from people_rows where touch();
    `);
      await expect(readV2(v2)).rejects.toThrow(/read-only transaction/);
      expect((await v2.query('select 1 from touched')).rowCount).toBe(0);
      await v2.query('drop view people; alter table people_rows rename to people;');
    });

    it('imports through the v3 route with a short session, removed after (C3)', async () => {
      const status = await importThrough(
        v3,
        { api, origin: 'https://pono.test' },
        'ana',
        'ana/shop',
      );
      expect(status).toBe(201);
      expect(received).toHaveLength(1);
      expect(received[0]).toMatchObject({
        origin: 'https://pono.test',
        body: JSON.stringify({ repository: 'ana/shop' }),
        live: 1,
      });
      expect(received[0]!.cookie).toMatch(/^pono_session=/);
      expect((await v3.query('select 1 from sessions')).rowCount).toBe(0);
    });
  },
);
