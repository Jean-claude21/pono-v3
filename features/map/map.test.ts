import { randomBytes } from 'node:crypto';
import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import type { MapResponse } from '@pono/contracts';
import { GOALS_MIGRATIONS } from '@pono/goals';
import { LOOPS_MIGRATIONS } from '@pono/loops';
import {
  createDatabase,
  createVault,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  withAccount,
  type Database,
} from '@pono/platform';
import { PROJECTS_MIGRATIONS } from '@pono/projects';
import { RELEASES_MIGRATIONS } from '@pono/releases';
import { SECRETS_MIGRATIONS } from '@pono/secrets';
import { SPECS_MIGRATIONS } from '@pono/specs';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import { TOOLS_MIGRATIONS } from '@pono/tools';
import { WORK_MIGRATIONS } from '@pono/work';
import { mapRoutes } from './index.ts';

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const ORIGIN = 'https://pono.test';

describe.skipIf(!adminUrl)('the map of a project, on Postgres (044)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  let ana: { id: string; cookie: string };
  let bob: typeof ana;
  const called = vi.fn();

  const read = async (who = ana) => {
    const response = await app.request(`${ORIGIN}/v1/projects/shop/map`, {
      headers: { cookie: who.cookie, origin: ORIGIN },
    });
    return { status: response.status, text: await response.text() };
  };
  const seen = async () =>
    Object.fromEntries(
      (JSON.parse((await read()).text) as MapResponse).stages.map((s) => [
        s.key,
        s.blocks.map((b) => `${b.role} ${b.name?.en ?? ''} ${b.state}`),
      ]),
    );
  const run = (sql: string, values: unknown[] = []) =>
    withAccount(db, ana.id, async (c) => (await c.query<{ id: string }>(sql, values)).rows[0]?.id);

  async function person(login: string) {
    const { token, account } = await signIn(
      db,
      { provider: 'fake', subject: login, login, name: null, email: null },
      { adminLogins: [] },
    );
    await db.query("update accounts set terms_version = '2026-12-17' where id = $1", [account.id]);
    return { id: account.id, cookie: `pono_session=${token}` };
  }

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      PROJECTS_MIGRATIONS,
      SECRETS_MIGRATIONS,
      TOOLS_MIGRATIONS,
      WORK_MIGRATIONS,
      SPECS_MIGRATIONS,
      RELEASES_MIGRATIONS,
      LOOPS_MIGRATIONS,
      GOALS_MIGRATIONS,
    ]);
    const vault = createVault(randomBytes(32).toString('base64'));
    const secrets = { db, vault };
    const host = (id: string, name: string, category: 'hosting' | 'audience') => ({
      id,
      name,
      categories: [category],
      selfHosted: false,
      keyPage: 'https://example.com',
      probe: called,
    });
    const tools = {
      db,
      vault,
      secrets,
      hosts: [host('box', 'Box', 'hosting'), host('stats', 'Stats', 'audience')],
    };
    app = new Hono();
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    app.route(
      '/',
      mapRoutes({
        db,
        publicUrl: ORIGIN,
        handover: { db, vault, publicUrl: ORIGIN, tools, secrets, releases: { db } },
        code: 'forge',
        agents: { claude: 'The agent' },
      }),
    );
    ana = await person('ana');
    bob = await person('bob');
  }, 60_000);
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('follows the facts of the project, calls nobody and tells no value (M1, M3, M6)', async () => {
    const fetched = vi.spyOn(globalThis, 'fetch');
    const project = await run(
      "insert into projects (account_id, slug, name, state) values ($1, 'shop', 'Shop', 'ready') returning id",
      [ana.id],
    );
    expect(await seen()).toEqual({ build: [], test: [], online: [], watch: [] });

    const made = (kind: string, label: string) =>
      run(
        `insert into tool_accounts (account_id, kind, label, sealed, identity)
         values ($1, $2, $3, 'sealed-key', 'Ana') returning id`,
        [ana.id, kind, label],
      );
    const box = await made('box', 'Studio');
    const stats = await made('stats', 'Figures');
    await run(
      `insert into works (project_id, account_id, agent, request, state, started_at)
       values ($1, $2, 'claude', 'Make it', 'done', now())`,
      [project, ana.id],
    );
    for (const stage of ['staging', 'production'])
      await run(
        `insert into release_sites (project_id, account_id, stage, tool_id, external_id, address)
         values ($1, $2, $3, $4, 's1', 'https://' || $3 || '.example')`,
        [project, ana.id, stage, box],
      );
    const release = (stage: string) =>
      run(
        "insert into releases (project_id, account_id, stage, state, source) values ($1, $2, $3, 'live', 'console')",
        [project, ana.id, stage],
      );
    await release('staging');
    // A site made, never released: it serves nobody.
    expect(await seen()).toEqual({
      build: ['agent The agent used'],
      test: ['site staging.example used'],
      online: [],
      watch: [],
    });
    await release('production');
    await run(
      "insert into project_tools (project_id, account_id, category, tool_id, chosen_at) values ($1, $2, 'audience', $3, now() + interval '1 second')",
      [project, ana.id, stats],
    );
    await run(
      `insert into app_secrets (project_id, account_id, name, scope, sealed, host, updated_at)
       values ($1, $2, 'PAY_KEY', 'production', 'sealed-value', 'api.pay.example', now() - interval '1 day')`,
      [project, ana.id],
    );
    // Given with the tool: it is part of that tool, not one more service.
    await run(
      `insert into app_secrets (project_id, account_id, name, scope, sealed, host)
       values ($1, $2, 'VISITS_TO', 'production', 'sealed-value', 'stats.example')`,
      [project, ana.id],
    );
    expect(await seen()).toMatchObject({
      online: ['site production.example used', 'service api.pay.example used'],
      watch: ['pono Pono used', 'tool Stats next'],
    });
    await run("update releases set state = 'replaced' where stage = 'production'");
    await run(
      `insert into releases (project_id, account_id, stage, state, source, created_at)
       values ($1, $2, 'production', 'live', 'console', now() + interval '1 minute')`,
      [project, ana.id],
    );
    expect((await seen()).watch).toEqual(['pono Pono used', 'tool Stats used']);

    const { text } = await read();
    expect(text).not.toMatch(/sealed|PAY_KEY/);
    expect(called).not.toHaveBeenCalled();
    expect(fetched).not.toHaveBeenCalled();
    expect((await read(bob)).status).toBe(404);
  });
});
