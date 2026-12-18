import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import { KEYS_MIGRATIONS } from '@pono/keys';
import { PROJECTS_MIGRATIONS } from '@pono/projects';
import { sandboxInstances, WORK_MIGRATIONS } from '@pono/work';
import {
  createDatabase,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  type Database,
} from '@pono/platform';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import {
  health,
  incidents,
  minutesOf,
  MONITORING_MIGRATIONS,
  monitoringRoutes,
  recordIncident,
  sanitize,
  type MonitoringDeps,
} from './index.ts';

describe('what an error may keep (C1)', () => {
  it('hides tokens, passes, address parameters and long secrets', () => {
    const token = ['ghs', 'AbCdEfGhIjKlMnOpQrStUvWxYz0123456789'].join('_');
    const kept = sanitize(
      `push failed for pono-pass-abc123XYZ with ${token} at https://x.test/a?token=zzz and postgres://u:secretpw@host/db ${'f'.repeat(48)}`,
    );
    expect(kept).not.toMatch(/abc123XYZ|AbCdEf|zzz|secretpw|ffffffff/);
    expect(kept).toContain('pono-pass-[hidden]');
    expect(kept).toContain('https://x.test/a?[hidden]');
    expect(sanitize('x'.repeat(10) + ' '.repeat(400)).length).toBeLessThanOrEqual(300);
  });
});

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';

describe.skipIf(!adminUrl)('monitoring on a real database', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  const now = new Date('2026-12-18T12:00:00Z');
  const deps = {} as MonitoringDeps;
  let ana: { cookie: string; id: string; projectId: string };
  let boss: { cookie: string; id: string };

  async function person(login: string, admin = false) {
    const { token, account } = await signIn(
      db,
      { provider: 'fake', subject: login, login, name: null, email: null },
      { adminLogins: admin ? [login] : [] },
    );
    await db.query("update accounts set terms_version = '2026-12-17' where id = $1", [account.id]);
    return { cookie: `pono_session=${token}`, id: account.id };
  }

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      KEYS_MIGRATIONS,
      PROJECTS_MIGRATIONS,
      WORK_MIGRATIONS,
      MONITORING_MIGRATIONS,
    ]);
    const a = await person('ana');
    const p = await db.query(
      "insert into projects (account_id, slug, name, state) values ($1, 'shop', 'shop', 'ready') returning id",
      [a.id],
    );
    ana = { ...a, projectId: p.rows[0].id };
    boss = await person('boss', true);
    // Two instances for the shop: the first one is already stopped and gone from the host.
    await db.query(
      `insert into sandbox_instances (external_id, project_id, account_id) values ('inst-old', $1, $2), ('inst-new', $1, $2)`,
      [ana.projectId, ana.id],
    );
    await db.query(
      `insert into project_resources (project_id, account_id, step, external_id) values ($1, $2, 'database_production', 'db-prod-1')`,
      [ana.projectId, ana.id],
    );
    // Works: 30 min and 15 min this month, one of 60 min last month.
    await db.query(
      `insert into works (project_id, account_id, agent, request, state, created_at, started_at, ended_at) values
       ($1, $2, 'codex', 'a', 'done', '2026-12-10T10:00Z', '2026-12-10T10:00Z', '2026-12-10T10:30Z'),
       ($1, $2, 'codex', 'b', 'done', '2026-12-11T10:00Z', '2026-12-11T10:00Z', '2026-12-11T10:15Z'),
       ($1, $2, 'codex', 'c', 'done', '2026-11-20T10:00Z', '2026-11-20T10:00Z', '2026-11-20T11:00Z')`,
      [ana.projectId, ana.id],
    );
    Object.assign(deps, {
      db,
      now: () => now,
      checks: [
        { name: 'database', check: async () => undefined },
        {
          name: 'code_host',
          check: async () =>
            Promise.reject(new Error('bad key ghs_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')),
        },
      ],
      spend: {
        monthlyCapMicros: 10_000_000,
        monthSpend: async () =>
          new Map([
            ['inst-old', 1_200_000],
            ['inst-new', 300_000],
            ['someone-else', 500_000],
          ]),
      },
      databases: { usage: async () => ({ computeHours: 1.5, storageGb: 0.02, periodEnd: null }) },
      instances: () => sandboxInstances(db),
    } satisfies MonitoringDeps);
    app = new Hono();
    app.route('/', monitoringRoutes({ db, deps }));
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  const call = (cookie: string, path: string) =>
    app.request(path, { headers: { cookie, origin: PUBLIC } });

  it('groups the same error and keeps only a cleaned sample (C1)', async () => {
    await recordIncident(db, {
      kind: 'sandbox',
      code: 'start_failed',
      message: 'with pono-pass-SECRET1',
    });
    await recordIncident(db, {
      kind: 'sandbox',
      code: 'start_failed',
      message: 'again pono-pass-SECRET2',
    });
    await recordIncident(db, { kind: 'api', code: '/v1/x', message: '' });
    const list = await incidents(db);
    expect(list).toHaveLength(2);
    const start = list.find((i) => i.code === 'start_failed')!;
    expect(start.count).toBe(2);
    expect(start.sample).toBe('again pono-pass-[hidden]');
  });

  it('checks each dependency now and says how long it took (C3)', async () => {
    const checked = await health(deps);
    expect(checked.map((c) => [c.name, c.ok])).toEqual([
      ['database', true],
      ['code_host', false],
    ]);
    expect(checked.every((c) => c.ms >= 0)).toBe(true);
    expect(checked[1]!.detail).toBe('bad key [hidden]');
  });

  it('ties spend to projects, even for a stopped sandbox, with the total and the cap (C4)', async () => {
    const res = await call(boss.cookie, '/v1/admin/monitoring');
    expect(res.status).toBe(200);
    const view = (await res.json()) as {
      costs: {
        available: boolean;
        totalMicros: number;
        capMicros: number;
        unknownMicros: number;
        byProject: { projectSlug: string; login: string; micros: number }[];
      };
      databases: { projectSlug: string; computeHours: number }[];
      minutes: { login: string; minutes: number; works: number }[];
    };
    expect(view.costs).toEqual({
      available: true,
      totalMicros: 2_000_000,
      capMicros: 10_000_000,
      unknownMicros: 500_000,
      byProject: [{ projectSlug: 'shop', login: 'ana', micros: 1_500_000 }],
    });
    expect(view.databases).toEqual([
      { projectSlug: 'shop', step: 'database_production', computeHours: 1.5, storageGb: 0.02 },
    ]);
    expect(view.minutes).toEqual([{ login: 'ana', minutes: 45, works: 2 }]);
  });

  it("counts this month's minutes exactly (C5)", async () => {
    expect(await minutesOf(db, ana.id, now)).toEqual({ minutes: 45, works: 2 });
    expect(await minutesOf(db, ana.id, new Date('2026-11-25T00:00Z'))).toEqual({
      minutes: 60,
      works: 1,
    });
    const mine = await call(ana.cookie, '/v1/me/minutes');
    expect(mine.status).toBe(200);
    expect(Object.keys((await mine.json()) as object).sort()).toEqual(['minutes', 'works']);
  });

  it('refuses the costs to a person who is not an administrator (C6)', async () => {
    const res = await call(ana.cookie, '/v1/admin/monitoring');
    expect(res.status).toBe(403);
    expect(await res.text()).not.toMatch(/micros|shop/);
  });
});
