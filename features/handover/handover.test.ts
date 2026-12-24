import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { Hono } from 'hono';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, onTestFinished } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import type { HandoverResponse } from '@pono/contracts';
import {
  AppError,
  createDatabase,
  createVault,
  databaseCopies,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  withSystem,
  type Database,
  type Vault,
} from '@pono/platform';
import { databaseContext, PROJECTS_MIGRATIONS } from '@pono/projects';
import { RELEASES_MIGRATIONS } from '@pono/releases';
import { SECRETS_MIGRATIONS, setSecret } from '@pono/secrets';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import { databaseAccess, TOOLS_MIGRATIONS, toolsRoutes, type ToolsDeps } from '@pono/tools';
import { HANDOVER_MIGRATIONS, handoverRoutes, sheetText, type HandoverDeps } from './index.ts';

const facts = {
  name: 'Café | bar',
  idea: 'Un café',
  day: '2026-12-24',
  starter: true,
  variables: ['DATABASE_URL', 'APP_URL', 'APP_STAGE', 'PONO_SIGNALS_TOKEN'],
  repository: { name: 'ana/cafe', url: 'https://code.example/ana/cafe' },
  databases: [
    { stage: 'production', owner: 'person', account: 'Base', page: 'https://base.example/db1' },
    { stage: 'staging', owner: 'pono', account: null, page: null },
  ],
  moving: null,
  sites: [{ stage: 'production', address: 'https://cafe.example', account: 'Box' }],
  domain: null,
  keys: [
    { name: 'MAIL_API_KEY', scope: 'production' },
    { name: 'MAIL_API_KEY', scope: 'development' },
  ],
  accounts: [],
  copies: true,
} satisfies Parameters<typeof sheetText>[0];

describe('the handover sheet (030: C10)', () => {
  it('says only what this project has', () => {
    const fr = sheetText(facts, 'fr');
    expect(fr).toContain('| Code | https://code.example/ana/cafe | propriétaire du projet |');
    expect(fr).toContain('| Base de staging | chez Pono | compte de Pono');
    expect(fr.match(/`MAIL_API_KEY`/g)).toHaveLength(1);
    expect(fr).toContain('npm ci');
    // While a database is at Pono, its password is not the person's to change.
    expect(fr).not.toContain('Change le mot de passe');
    expect(fr.split('\n')[0]).toBe('# Café \\| bar : fiche de passation');

    const bare = sheetText(
      {
        ...facts,
        starter: false,
        sites: [],
        keys: [],
        copies: false,
        databases: facts.databases.slice(0, 1),
      },
      'en',
    );
    expect(bare).not.toMatch(/npm ci|APP_URL|psql|Live version|Start a deployment/i);
    expect(bare).toContain('Nothing is online through Pono');
    expect(bare).toContain("Change the databases' password");
  });
});

const serverUrl = process.env.PONO_TEST_DATABASE_URL;
const dump = process.env.PONO_PG_DUMP_PATH;
const ORIGIN = 'https://pono.test';

describe.skipIf(!serverUrl)('taking a project back and leaving (030)', () => {
  let test: TestDatabase;
  let db: Database;
  let vault: Vault;
  let app: Hono;
  let tools: ToolsDeps;
  let deps: HandoverDeps;
  let ana: { id: string; login: string };
  let anaCookie: string;
  let ivoCookie: string;
  let tool: string;
  /** Who has each database at the host. */
  const owner = new Map<string, string>();
  let calls: string[] = [];
  let refuses: Record<string, string> = {};
  let settled: string | null = null;
  let left: string[] = [];

  const ask = async (method: string, path: string, body?: unknown, cookie = anaCookie) => {
    const response = await app.request(`${ORIGIN}${path}`, {
      method,
      headers: { cookie, origin: ORIGIN, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    return { status: response.status, text, code: /"code":"(\w+)"/.exec(text)?.[1] };
  };
  const at = '/v1/projects/cafe/handover';
  const read = async () => JSON.parse((await ask('GET', at)).text) as HandoverResponse;
  const take = (place = 'org') => ask('POST', `${at}/databases`, { tool, place });

  async function person(login: string) {
    const { token, account } = await signIn(
      db,
      { provider: 'fake', subject: login, login, name: null, email: null },
      { adminLogins: [] },
    );
    await db.query("update accounts set terms_version = '2026-12-17' where id = $1", [account.id]);
    return { who: { id: account.id, login }, cookie: `pono_session=${token}` };
  }

  beforeAll(async () => {
    test = await createTestDatabase(serverUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      PROJECTS_MIGRATIONS,
      SECRETS_MIGRATIONS,
      TOOLS_MIGRATIONS,
      RELEASES_MIGRATIONS,
      HANDOVER_MIGRATIONS,
    ]);
    vault = createVault(randomBytes(32).toString('base64'));
    const secrets = { db, vault };
    tools = {
      db,
      vault,
      secrets,
      hosts: [
        {
          id: 'base',
          name: 'Base',
          categories: ['database'],
          selfHosted: false,
          keyPage: 'https://base.example/keys',
          probe: async () => ({ identity: 'Ana', places: [{ id: 'org', name: 'Studio' }] }),
          databases: {
            accept: async ({ key }, { id, offer, place }) => {
              if (refuses[id]) throw Object.assign(new Error('no'), { code: refuses[id] });
              expect([key, offer]).toEqual(['ana-key', `offer-${id}`]);
              owner.set(id, place);
              calls.push(`accept ${id}`);
              if (refuses.after === id) throw new Error('the line dropped');
            },
            has: async (_access, { id, place }) => owner.get(id) === place,
            page: (id) => `https://base.example/${id}`,
          },
        },
      ],
      offerDatabase: async (id) => {
        if (owner.get(id) !== 'pono') throw new Error('not found');
        calls.push(`offer ${id}`);
        return `offer-${id}`;
      },
      settled: async () => {
        if (settled) throw new AppError(settled, 409);
      },
    };
    deps = {
      db,
      vault,
      publicUrl: ORIGIN,
      tools,
      secrets,
      releases: { db },
      beforeLeave: async ({ repository }) => {
        if (settled) throw new AppError(settled, 409);
        left.push(String(repository));
      },
      ...(dump ? { copies: databaseCopies({ executable: dump }) } : {}),
    };
    app = new Hono();
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    app.route('/', handoverRoutes({ deps }));
    app.route('/', toolsRoutes({ deps: tools, publicUrl: ORIGIN }));
    ({ who: ana, cookie: anaCookie } = await person('ana'));
    ({ cookie: ivoCookie } = await person('ivo'));
  }, 60_000);

  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  beforeEach(async () => {
    calls = [];
    refuses = {};
    settled = null;
    left = [];
    owner.clear();
    for (const id of ['live-db', 'test-db']) owner.set(id, 'pono');
    await withSystem(db, async (c) => {
      await c.query('delete from projects');
      await c.query('delete from tool_accounts');
    });
    tool = (
      JSON.parse((await ask('POST', '/v1/tools', { kind: 'base', key: 'ana-key' })).text) as {
        id: string;
      }
    ).id;
    await project('cafe', test.url);
  });

  async function project(slug: string, address: string) {
    await withSystem(db, async (c) => {
      const made = await c.query<{ id: string }>(
        `insert into projects (account_id, slug, name, idea, state)
         values ($1, $2, 'Mon Café', '', 'ready') returning id`,
        [ana.id, slug],
      );
      const id = made.rows[0]!.id;
      for (const [step, external] of [
        ['repository', 'ana/cafe'],
        ['database_production', 'live-db'],
        ['database_staging', 'test-db'],
      ] as const)
        await c.query(
          `insert into project_resources (project_id, account_id, step, external_id, url, sealed)
           values ($1, $2, $3, $4, $5, $6)`,
          [
            id,
            ana.id,
            step,
            external,
            step === 'repository' ? 'https://code.example/ana/cafe' : null,
            step === 'repository' ? null : vault.seal(address, databaseContext(id, step)),
          ],
        );
    });
  }

  it('moves both databases to the account, then reaches them with its key (C1, C2, C3)', async () => {
    expect((await read()).databases.map((d) => d.owner)).toEqual(['pono', 'pono']);
    expect(await databaseAccess(tools, { databaseId: 'live-db' })).toBeNull();
    expect((await take()).status).toBe(204);
    // The staging one first: a refusal must not touch what customers use.
    expect(calls).toEqual(['offer test-db', 'accept test-db', 'offer live-db', 'accept live-db']);
    expect(await read()).toMatchObject({
      moving: null,
      databases: [
        { stage: 'production', owner: 'person', page: 'https://base.example/live-db' },
        { stage: 'staging', owner: 'person', page: 'https://base.example/test-db' },
      ],
    });
    for (const databaseId of ['live-db', 'test-db'])
      expect(await databaseAccess(tools, { databaseId })).toMatchObject({
        key: 'ana-key',
        place: 'org',
      });
    expect((await take()).code).toBe('databases_taken');
    expect((await ask('DELETE', `/v1/tools/${tool}`)).code).toBe('tool_in_use');
  });

  it('says where it stopped and finishes without redoing anything (C4)', async () => {
    refuses = { 'live-db': 'tool_unreachable' };
    expect((await take()).code).toBe('tool_unreachable');
    expect(await read()).toMatchObject({
      moving: { tool, place: 'org' },
      databases: [{ owner: 'pono' }, { owner: 'person' }],
    });
    // Each one through the account it is on, meanwhile.
    expect(await databaseAccess(tools, { databaseId: 'live-db' })).toBeNull();
    expect(await databaseAccess(tools, { databaseId: 'test-db' })).toMatchObject({ place: 'org' });
    expect((await ask('POST', `${at}/leave`, { confirm: 'cafe' })).code).toBe('databases_at_pono');
    expect((await ask('DELETE', `/v1/tools/${tool}`)).code).toBe('tool_in_use');
    refuses = {};
    calls = [];
    expect((await take()).status).toBe(204);
    expect(calls).toEqual(['offer live-db', 'accept live-db']);
  });

  it('finds a database the account took just before the line dropped (C4)', async () => {
    refuses = { after: 'test-db' };
    expect((await take()).code).toBe('tool_unreachable');
    expect((await read()).moving).toBeNull();
    refuses = {};
    calls = [];
    expect((await take()).status).toBe(204);
    expect(calls).toEqual(['offer live-db', 'accept live-db']);
  });

  it('leaves everything as it was when the account refuses (C5)', async () => {
    refuses = { 'test-db': 'database_not_allowed' };
    expect((await take()).code).toBe('database_not_allowed');
    expect([...owner.values()]).toEqual(['pono', 'pono']);
    const rows = await withSystem(db, (c) => c.query('select 1 from database_moves'));
    expect(rows.rowCount).toBe(0);
    refuses = {};
    settled = 'work_running';
    expect((await take()).code).toBe('work_running');
    settled = null;
    expect((await take('elsewhere')).code).toBe('tool_place_missing');
    expect(calls).toEqual(['offer test-db']);
  });

  it('forgets the project and touches nothing of the person (C8, C9)', async () => {
    const leave = (confirm: unknown) => ask('POST', `${at}/leave`, { confirm });
    expect((await leave('cafe')).code).toBe('databases_at_pono');
    await take();
    calls = [];
    expect((await leave('autre')).code).toBe('confirmation_mismatch');
    expect((await leave(undefined)).code).toBe('confirmation_mismatch');
    settled = 'work_running';
    expect((await leave('cafe')).code).toBe('work_running');
    settled = null;
    await withSystem(db, (c) =>
      c.query(
        `insert into releases (project_id, account_id, stage, state, source)
         select id, account_id, 'production', 'building', 'console' from projects`,
      ),
    );
    expect((await leave('cafe')).code).toBe('release_busy');
    await withSystem(db, (c) => c.query("update releases set state = 'live'"));
    expect(left).toEqual([]);
    expect((await leave(' mon café ')).status).toBe(204);
    expect(left).toEqual(['ana/cafe']);
    expect(calls).toEqual([]);
    expect([...owner.values()]).toEqual(['org', 'org']);
    expect((await ask('GET', at)).status).toBe(404);
    // Its account at the tool stays, free again.
    expect((await ask('DELETE', `/v1/tools/${tool}`)).status).toBe(204);
  });

  it('is only for its owner, and shows names, never a value (C7, C10, C11)', async () => {
    await setSecret({ db, vault }, ana, 'cafe', {
      name: 'MAIL_API_KEY',
      scope: 'production',
      value: 'very-secret-value',
    });
    const sheet = await ask('GET', `${at}/sheet?language=en`);
    const shown = (await ask('GET', at)).text + sheet.text;
    expect(shown).toContain('MAIL_API_KEY');
    expect(shown).not.toMatch(/very-secret-value|postgres:|ana-key/);
    for (const [method, path, body] of [
      ['GET', at, undefined],
      ['GET', `${at}/sheet`, undefined],
      ['POST', `${at}/databases`, { tool }],
      ['POST', `${at}/copy`, { stage: 'production' }],
      ['POST', `${at}/leave`, { confirm: 'cafe' }],
    ] as const)
      expect((await ask(method, path, body, ivoCookie)).status, path).toBe(404);
    expect((await ask('GET', at, undefined, '')).status).toBe(401);
  });

  it.skipIf(!dump)(
    'gives a copy that a new database takes, once (C6, C7)',
    async () => {
      const [source, target] = [
        await createTestDatabase(serverUrl!),
        await createTestDatabase(serverUrl!),
      ];
      const dir = await mkdtemp(join(tmpdir(), 'pono-copy-'));
      const from = new pg.Client({ connectionString: source.url });
      const to = new pg.Client({ connectionString: target.url });
      onTestFinished(async () => {
        await from.end().catch(() => undefined);
        await to.end().catch(() => undefined);
        await source.drop();
        await target.drop();
        await rm(dir, { recursive: true, force: true });
      });
      await from.connect();
      await from.query(`create table orders (id serial primary key, note text not null);
      insert into orders (note) select 'commande n° ' || n || E'\\t\\\\ «é»' from generate_series(1, 5000) n;
      create view last_orders as select * from orders where id > 4990`);
      await withSystem(db, (c) => c.query('delete from projects'));
      await project('cafe', source.url);

      expect((await ask('POST', `${at}/copy`, { stage: 'other' })).code).toBe('copy_invalid');
      const { url } = JSON.parse(
        (await ask('POST', `${at}/copy`, { stage: 'production' })).text,
      ) as {
        url: string;
      };
      const path = new URL(url).pathname;
      // A chat that looks at the link does not spend it.
      expect((await app.request(`${ORIGIN}${path}`, { method: 'HEAD' })).status).toBe(405);
      const got = await app.request(`${ORIGIN}${path}`);
      expect(got.headers.get('content-disposition')).toMatch(
        /cafe-production-\d{4}-\d\d-\d\d\.sql/,
      );
      const sql = await got.text();
      expect(sql).not.toContain(new URL(source.url).password || 'postgres://');
      expect((await app.request(`${ORIGIN}${path}`)).status).toBe(404);

      const file = join(dir, 'copy.sql');
      await writeFile(file, sql);
      await to.connect();
      await restore(target.url, file);
      const same = async (query: string) =>
        expect((await to.query(query)).rows).toEqual((await from.query(query)).rows);
      await same('select count(*), md5(string_agg(note, $$|$$ order by id)) from orders');
      await same('select * from last_orders order by id');
      await to.query("insert into orders (note) values ('après')");
    },
    60_000,
  );

  it.skipIf(!dump)(
    'says a database that does not open, and never ends a broken copy quietly',
    async () => {
      await withSystem(db, (c) => c.query('delete from projects'));
      const wrong = new URL(test.url);
      wrong.pathname = '/nowhere';
      await project('cafe', wrong.href);
      expect((await ask('POST', `${at}/copy`, { stage: 'staging' })).code).toBe('copy_unreachable');
      const copies = databaseCopies({ executable: dump! });
      await expect(new Response(copies.open(wrong.href)).text()).rejects.toThrow();
      expect(copies.full()).toBe(false);
    },
  );
});

/** Read back by `psql`, next to `pg_dump`. */
async function restore(address: string, file: string) {
  const psql = process.env.PONO_PSQL_PATH ?? dump!.replace(/pg_dump(?=[^/\\]*$)/, 'psql');
  await promisify(execFile)(psql, [address, '-q', '-v', 'ON_ERROR_STOP=1', '-f', file]);
}
