import { Hono } from 'hono';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import type { Measure, MeasuresResponse } from '@pono/contracts';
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
import { daysOf, periods, TELLER, valued, type Figures } from './domain.ts';
import { MEASURES_MIGRATIONS, measuresRoutes, type MeasuresDeps } from './index.ts';
import type { Audience } from './ports.ts';

const measure = (key: string): Measure => ({
  key,
  name: { fr: key, en: key },
  unit: 'count',
  better: 'up',
});

describe('the figures of a project (041)', () => {
  it('compares a period with as many days before', () => {
    const { now, before } = periods(new Date('2026-12-24T10:00:00Z'), 7);
    expect(now.from.toISOString()).toBe('2026-12-17T10:00:00.000Z');
    expect(before).toEqual({ from: new Date('2026-12-10T10:00:00Z'), to: now.from });
    expect([daysOf('30'), daysOf('7'), daysOf('9'), daysOf(undefined)]).toEqual([30, 7, 7, 7]);
  });
  it('gives no figure where the source said nothing (C6)', () => {
    const read = valued([measure('a'), measure('b')], 'pono', { now: { a: 0 }, before: {} });
    expect(read.map((m) => [m.now, m.before])).toEqual([
      [0, null],
      [null, null],
    ]);
  });
});

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const ORIGIN = 'https://pono.test';

describe.skipIf(!adminUrl)('the figures of a project, on Postgres (041)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  let deps: MeasuresDeps;
  let cookie: string;
  let ana: string;
  let project: string;
  let clock: number;
  let reads: number;
  let failing: string | null;
  let audience: Audience | null;
  let paths: string[] | null;
  let asked: string[];

  const figures = (visitors: number): Figures => ({
    now: { visitors, pageviews: visitors * 2 },
    before: { visitors: 1 },
    tops: [{ key: 'pages', name: { fr: 'Pages', en: 'Pages' }, rows: [{ name: '/', value: 2 }] }],
  });
  const read = async (path = '?days=7', who = cookie) => {
    const response = await app.request(`${ORIGIN}/v1/projects/shop/measures${path}`, {
      headers: { cookie: who, origin: ORIGIN },
    });
    return { status: response.status, body: (await response.json()) as MeasuresResponse };
  };
  const post = async (path: string) => {
    const response = await app.request(`${ORIGIN}/v1/projects/shop/measures/${path}`, {
      method: 'POST',
      headers: { cookie, origin: ORIGIN, 'content-type': 'application/json' },
      body: '{}',
    });
    const text = await response.text();
    return { status: response.status, code: /"code":"(\w+)"/.exec(text)?.[1] };
  };
  const valueOf = (body: MeasuresResponse, key: string) =>
    body.measures.find((m) => m.key === key)?.now;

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
      WORK_MIGRATIONS,
      SPECS_MIGRATIONS,
      MEASURES_MIGRATIONS,
    ]);
    ({ id: ana, cookie } = await person('ana'));
    project = await withAccount(db, ana, async (c) => {
      const made = await c.query<{ id: string }>(
        "insert into projects (account_id, slug, name) values ($1, 'shop', 'Shop') returning id",
        [ana],
      );
      return made.rows[0]!.id;
    });
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });
  beforeEach(async () => {
    await withAccount(db, ana, async (c) => {
      await c.query('delete from measure_readings');
      await c.query('delete from measure_setups');
    });
    clock = Date.parse('2026-12-24T10:00:00Z');
    reads = 0;
    failing = null;
    paths = [TELLER];
    asked = [];
    audience = {
      name: 'Stats',
      page: 'https://stats.example/w1',
      source: 'account site-1',
      chosenAt: new Date('2026-12-20T00:00:00Z'),
      measures: [measure('visitors'), measure('pageviews')],
      read: async (now) => {
        reads += 1;
        if (failing) throw Object.assign(new Error('no'), { code: failing });
        return figures(+now.to - +now.from > 8 * 86_400_000 ? 30 : 7);
      },
    };
    deps = {
      db,
      audience: async () => audience,
      sources: [
        { measures: [measure('faults')], read: async () => ({ now: { faults: 2 }, before: {} }) },
      ],
      live: async () => ({ since: new Date('2026-12-21T00:00:00Z') }),
      paths: async () => paths,
      problemOf: (error) => (error as { code: string }).code,
      ask: async (_who, _slug, { title }) => {
        asked.push(title);
        const made = await withAccount(db, ana, (c) =>
          c.query<{ id: string }>(
            `insert into specs (project_id, account_id, number, branch, title, request, agent, state, position)
             values ($1, $2, '001', $3, $4, 'x', 'claude', 'in_progress', 1) returning id`,
            [project, ana, `001-${asked.length}-${Math.random()}`, title],
          ),
        );
        return { id: made.rows[0]!.id };
      },
      now: () => new Date(clock),
    };
    app = new Hono();
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    app.route('/', measuresRoutes({ deps, publicUrl: ORIGIN }));
  });

  it('gives the figures of each source, and those of the other period without reading again (C5, C8)', async () => {
    const { body } = await read();
    expect(body).toMatchObject({ days: 7, live: true, ready: true, sending: true, problem: null });
    expect(body.measures.map((m) => [m.source, m.key, m.now, m.before])).toEqual([
      ['audience', 'visitors', 7, 1],
      ['audience', 'pageviews', 14, null],
      ['pono', 'faults', 2, null],
    ]);
    expect(body.tops[0]!.rows).toEqual([{ name: '/', value: 2 }]);
    expect(valueOf((await read('?days=30')).body, 'visitors')).toBe(30);
    expect(reads).toBe(2);
    clock += 59 * 60_000;
    await Promise.all([read(), read()]);
    expect(reads).toBe(2);
    clock += 60_000;
    await Promise.all([read(), read()]);
    expect(reads).toBe(4);
  });

  it('says that a tool does not answer, beside its last figures, and never a zero (C6)', async () => {
    failing = 'tool_key_refused';
    const first = await read();
    expect(first.body).toMatchObject({ problem: 'tool_key_refused', readAt: null });
    expect(valueOf(first.body, 'visitors')).toBeNull();
    // Not asked again within the hour, unless the person does.
    await read();
    expect(reads).toBe(2);
    failing = null;
    expect((await post('again')).status).toBe(204);
    expect(valueOf((await read()).body, 'visitors')).toBe(7);
    expect(reads).toBe(4);
    // Asking again when all is well reads nothing.
    await post('again');
    expect(reads).toBe(4);
    failing = 'tool_unreachable';
    clock += 2 * 3_600_000;
    const { body } = await read();
    expect(valueOf(body, 'visitors')).toBe(7);
    expect(body).toMatchObject({
      problem: 'tool_unreachable',
      readAt: '2026-12-24T10:00:00.000Z',
    });
  });

  it('can be read again at once while no visit has arrived (C6)', async () => {
    let come = false;
    const full = audience!.read;
    audience!.read = async (now, before) => {
      const all = await full(now, before);
      return come ? all : { now: { visitors: 0 }, before: { visitors: 0 }, tops: [] };
    };
    expect((await read()).body).toMatchObject({ empty: true, problem: null });
    come = true;
    expect((await read()).body.empty).toBe(true);
    await post('again');
    const { body } = await read();
    expect(body.empty).toBe(false);
    expect(valueOf(body, 'visitors')).toBe(7);
  });

  it('forgets the figures of another account or site (C2)', async () => {
    await read();
    failing = 'tool_unreachable';
    audience!.source = 'account site-2';
    const { body } = await read();
    expect(valueOf(body, 'visitors')).toBeNull();
    expect(body.readAt).toBeNull();
  });

  it('reads nothing before the site is online, nor without a tool (C3, C8)', async () => {
    deps.live = async () => null;
    expect((await read()).body).toMatchObject({ live: false, sending: false });
    expect(reads).toBe(0);
    deps.live = async () => ({ since: new Date('2026-12-19T00:00:00Z') });
    // Released before the choice: the visits are told from the next release on.
    expect((await read()).body.sending).toBe(false);
    audience = null;
    const { body } = await read();
    expect(body.tool).toBeNull();
    expect(body.measures.map((m) => m.key)).toEqual(['faults']);
  });

  it('teaches an older application once (C3)', async () => {
    expect(await post('setup')).toMatchObject({ status: 409, code: 'measures_ready' });
    paths = [];
    expect((await read()).body.ready).toBe(false);
    expect((await post('setup')).status).toBe(201);
    expect((await post('setup')).status).toBe(201);
    expect(asked).toEqual(['Compter les visites']);
    expect((await read()).body.setupSpec).toBeTruthy();
    audience = null;
    expect((await post('setup')).code).toBe('measures_no_tool');
  });

  it('shows nothing to somebody else (C9)', async () => {
    await read();
    const ivo = await person('ivo');
    expect((await read('', ivo.cookie)).status).toBe(404);
  });
});
