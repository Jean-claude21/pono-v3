import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AutonomyResponse } from '@pono/contracts';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import {
  createDatabase,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  withAccount,
  type Database,
} from '@pono/platform';
import { PROJECTS_MIGRATIONS } from '@pono/projects';
import { SPECS_MIGRATIONS } from '@pono/specs';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import { WORK_MIGRATIONS } from '@pono/work';
import { AUTONOMY_MIGRATIONS, autonomyRoutes, autonomyRules, plansCut, DEFAULTS } from './index.ts';

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';

describe.skipIf(!adminUrl)('the autonomy settings on a real Postgres', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  const changed: string[] = [];

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      PROJECTS_MIGRATIONS,
      WORK_MIGRATIONS,
      SPECS_MIGRATIONS,
      AUTONOMY_MIGRATIONS,
    ]);
    app = new Hono();
    app.route(
      '/',
      autonomyRoutes({
        deps: { db, onChanged: async (id) => void changed.push(id) },
        publicUrl: PUBLIC,
      }),
    );
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  async function person(login: string) {
    const { token, account } = await signIn(
      db,
      { provider: 'fake', subject: login, login, name: null, email: null },
      { adminLogins: [] },
    );
    await db.query("update accounts set terms_version = '2026-12-17' where id = $1", [account.id]);
    const project = await db.query<{ id: string }>(
      "insert into projects (account_id, slug, name, state) values ($1, $2, $2, 'ready') returning id",
      [account.id, `${login}-shop`],
    );
    const path = `/v1/projects/${login}-shop/autonomy`;
    const headers = { cookie: `pono_session=${token}`, 'content-type': 'application/json' };
    return {
      id: account.id,
      projectId: project.rows[0]!.id,
      read: (at = path) => app.request(at, { headers }),
      put: (body: unknown, at = path, origin = PUBLIC) =>
        app.request(at, {
          method: 'PUT',
          headers: { ...headers, origin },
          body: JSON.stringify(body),
        }),
    };
  }
  const read = async (res: Response | Promise<Response>) =>
    (await (await res).json()) as AutonomyResponse;

  it('without a choice: propose, nothing by itself, the backup agent allowed (C1)', async () => {
    const ana = await person('ana');
    expect(await read(ana.read())).toEqual({
      settings: DEFAULTS,
      minutesUsed: 0,
      nextStart: null,
    });
    expect(await autonomyRules({ db }, ana.projectId, new Date())).toEqual({
      level: 'propose',
      production: 'propose',
      fallback: true,
      listens: { plan: true, figure: true },
      first: null,
      startsAt: null,
      spent: false,
    });
  });

  it('changes what is given, keeps the rest, tells the specs, refuses what is not valid', async () => {
    const bea = await person('bea');
    const windows = [{ days: [1, 2, 3, 4, 5, 6, 7], from: 0, to: 0 }];
    const first = await read(bea.put({ level: 'build', windows, timeZone: 'Europe/Paris' }));
    expect(first.settings).toMatchObject({ level: 'build', windows, fallback: true });
    expect(first.nextStart).not.toBeNull();
    const second = await read(bea.put({ fallback: false }));
    expect(second.settings).toMatchObject({ level: 'build', windows, fallback: false });
    expect(changed).toEqual([bea.projectId, bea.projectId]);
    const alone = await read(bea.put({ level: 'test' }));
    expect(alone.settings).toEqual({ ...second.settings, level: 'test' });
    // Settings kept before the factory (056) have neither its entries nor its first agent.
    await db.query(
      "update autonomy_settings set settings = settings - 'listens' - 'first' where project_id = $1",
      [bea.projectId],
    );
    expect((await read(bea.read())).settings).toEqual(alone.settings);
    expect(await plansCut(db, bea.id)).toEqual([]);
    await read(bea.put({ listens: { plan: false, figure: true } }));
    expect(await plansCut(db, bea.id)).toEqual([bea.projectId]);
    await read(bea.put({ listens: { plan: true, figure: true } }));
    // A repair is never put in test by itself: that level does not exist for it (057).
    for (const wrong of [
      { production: 'test' },
      { listens: { plan: false } },
      { first: 'other' },
      { level: 'merge' },
      { windows: [{ days: [8], from: 1, to: 2 }] },
      { windows: [{ days: [1], from: 1, to: 24 }] },
      { windows: [{ days: [], from: 1, to: 2 }] },
      { timeZone: 'Nowhere/Land' },
      { weeklyMinutes: 5 },
      null,
      [],
    ])
      expect((await bea.put(wrong)).status, JSON.stringify(wrong)).toBe(400);
    expect((await bea.put({ level: 'signal' }, undefined, 'https://evil.test')).status).toBe(403);
    expect((await read(bea.read())).settings).toEqual(alone.settings);
    // The journal keeps the level and a count, never the hours.
    const journal = await db.query("select data from journal where kind = 'autonomy.changed'");
    expect(journal.rows[0].data).toEqual({
      level: 'build',
      production: 'propose',
      windows: 1,
    });
  });

  it('counts only what Pono worked by itself in seven days, until the person decides (C6)', async () => {
    const cam = await person('cam');
    await cam.put({ weeklyMinutes: 30 });
    const spec = async (number: string, autonomy: boolean) =>
      (
        await db.query<{ id: string }>(
          `insert into specs (project_id, account_id, number, branch, title, request, agent, state, position, autonomy)
           values ($1, $2, $3, $3, $3, 'x', 'codex', 'to_review', 0, $4) returning id`,
          [cam.projectId, cam.id, number, autonomy],
        )
      ).rows[0]!.id;
    const work = (specId: string, minutesAgo: number, minutes: number) =>
      db.query(
        `insert into works (project_id, account_id, agent, request, state, spec_id, created_at, ended_at)
         values ($1, $2, 'codex', 'x', 'done', $3, now() - make_interval(mins => $4),
                 now() - make_interval(mins => $4) + make_interval(mins => $5))`,
        [cam.projectId, cam.id, specId, minutesAgo, minutes],
      );
    const own = await spec('001', true);
    await work(own, 200, 20);
    await work(own, 8 * 24 * 60, 60); // older than seven days
    await work(await spec('002', false), 200, 60); // launched by the person
    expect((await read(cam.read())).minutesUsed).toBe(20);
    expect((await autonomyRules({ db }, cam.projectId, new Date())).spent).toBe(false);
    await db.query(
      `insert into decisions (spec_id, account_id, gate, answer, actor, source, at)
       values ($1, $2, 'review', 'change', 'cam', 'console', now() - interval '100 minutes')`,
      [own, cam.id],
    );
    await work(own, 60, 40); // asked by the person
    expect((await read(cam.read())).minutesUsed).toBe(20);
    await work(await spec('003', true), 50, 10);
    expect((await read(cam.read())).minutesUsed).toBe(30);
    expect((await autonomyRules({ db }, cam.projectId, new Date())).spent).toBe(true);
  });

  it('keeps each account to its own settings (C9)', async () => {
    const dan = await person('dan');
    const eve = await person('eve');
    await dan.put({ level: 'signal' });
    const path = '/v1/projects/dan-shop/autonomy';
    expect((await eve.read(path)).status).toBe(404);
    expect((await eve.put({ level: 'build' }, path)).status).toBe(404);
    expect((await read(dan.read())).settings.level).toBe('signal');
    const seen = await withAccount(db, eve.id, async (c) => {
      await c.query(`set local role ${test.restrictedRole}`);
      return c.query('select 1 from autonomy_settings');
    });
    expect(seen.rowCount).toBe(0);
    expect((await app.request(path)).status).toBe(401);
  });
});
