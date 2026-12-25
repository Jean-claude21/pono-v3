import { Hono } from 'hono';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import type { LoopsResponse, MeasuresResponse } from '@pono/contracts';
import {
  AppError,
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
import {
  feasible,
  LOOPS_MIGRATIONS,
  loopsRoutes,
  openLoops,
  runLoops,
  type LoopsDeps,
} from './index.ts';

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const ORIGIN = 'https://pono.test';
const DAY = 86_400_000;

type Figure = MeasuresResponse['measures'][number];
const figure = (source: Figure['source'], key: string, now: number | null): Figure => ({
  key,
  source,
  name: { fr: `${key} fr`, en: key },
  unit: 'count',
  better: 'up',
  now,
  before: 100,
});

describe.skipIf(!adminUrl)('the loops of a project, on Postgres (042)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  let deps: LoopsDeps;
  let ana: { id: string; login: string; cookie: string };
  let bob: typeof ana;
  let clock: number;
  let now: number | null;
  let online: string[];
  let since: string | null;
  let extra: Figure[];
  let refuse: Error | null;
  let proposed: { slug: string; level: string; title: string; request: string }[];
  let told: string[];
  let wakes: string[];
  let read: string[];
  let meanwhile: (() => Promise<unknown>) | null;

  const send = async (method: string, path = '', body?: object, who = ana, slug = 'shop') => {
    const response = await app.request(`${ORIGIN}/v1/projects/${slug}/loops${path}`, {
      method,
      headers: { cookie: who.cookie, origin: ORIGIN, 'content-type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const text = await response.text();
    return {
      status: response.status,
      code: /"code":"(\w+)"/.exec(text)?.[1],
      json: (text ? JSON.parse(text) : null) as { id: string; refused: object[] },
    };
  };
  const list = async (who = ana, slug = 'shop') =>
    (await send('GET', '', undefined, who, slug)).json as unknown as LoopsResponse;
  const sentence = {
    measure: 'audience:visitors',
    test: 'falls',
    value: 20,
    days: 7,
    ask: 'look at the home page',
    level: 'propose',
    locale: 'en',
  };
  const write = async (more: object = {}) =>
    (await send('POST', '', { ...sentence, ...more })).json.id;
  /** The next daily reading, that many days later. */
  const readAgain = async (figureNow: number | null, days = 1) => {
    clock += days * DAY;
    now = figureNow;
    return runLoops(deps);
  };
  const setSpec = (state: string) =>
    withAccount(db, ana.id, (c) =>
      c.query('update specs set state = $1, updated_at = $2', [state, new Date(clock)]),
    );

  async function person(login: string) {
    const { token, account } = await signIn(
      db,
      { provider: 'fake', subject: login, login, name: null, email: null },
      { adminLogins: [] },
    );
    await db.query("update accounts set terms_version = '2026-12-17' where id = $1", [account.id]);
    return { id: account.id, login, cookie: `pono_session=${token}` };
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
      LOOPS_MIGRATIONS,
    ]);
    ana = await person('ana');
    bob = await person('bob');
    for (const [who, slug] of [
      [ana, 'shop'],
      [ana, 'cafe'],
      [bob, 'bakery'],
    ] as const)
      await withAccount(db, who.id, (c) =>
        c.query(
          "insert into projects (account_id, slug, name, state) values ($1, $2, $2, 'ready')",
          [who.id, slug],
        ),
      );
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });
  beforeEach(async () => {
    for (const who of [ana, bob])
      await withAccount(db, who.id, async (c) => {
        await c.query('delete from loops');
        await c.query('delete from specs');
      });
    clock = Date.parse('2026-12-24T06:00:10Z');
    now = 90;
    online = ['shop', 'cafe', 'bakery'];
    since = null;
    extra = [];
    refuse = null;
    proposed = [];
    told = [];
    wakes = [];
    read = [];
    meanwhile = null;
    deps = {
      db,
      figures: async (_who, slug, days) => {
        read.push(`${slug} ${String(days)}`);
        await meanwhile?.();
        return {
          days,
          live: online.includes(slug),
          tool: { name: 'Stats', page: null },
          ready: true,
          setupSpec: null,
          sending: true,
          measures: [
            ...(slug === 'cafe' ? [] : [figure('audience', 'visitors', now)]),
            figure('pono', 'faults', 0),
            ...extra,
          ],
          tops: [],
          since: { audience: since, app: null },
          app: { ready: false, setupSpec: null, readAt: null, problem: null, empty: false },
          readAt: null,
          problem: null,
          empty: false,
        } as MeasuresResponse;
      },
      offered: [
        {
          measure: {
            key: 'bounces',
            name: { fr: 'Rebonds', en: 'Bounces' },
            unit: 'share',
            better: 'down',
          },
          tools: ['Stats', 'Other'],
        },
      ],
      propose: async (who, slug, { title, request }, level) => {
        if (refuse) throw refuse;
        proposed.push({ slug, level, title, request });
        const made = await withAccount(db, who.id, (c) =>
          c.query<{ id: string }>(
            `insert into specs (project_id, account_id, number, branch, title, request, agent, state, position)
             select id, $1, $3, $3, $4, 'x', 'claude', 'proposed', 1 from projects where slug = $2 returning id`,
            [who.id, slug, `00${String(proposed.length)}`, title],
          ),
        );
        return { id: made.rows[0]!.id };
      },
      onWaiting: async ({ loopId }) => told.push(loopId),
      wakeAt: (at) => wakes.push(at.toISOString()),
      onFailure: (code) => told.push(code),
      now: () => new Date(clock),
    };
    app = new Hono();
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    app.route('/', loopsRoutes({ deps, publicUrl: ORIGIN }));
  });

  it('keeps a sentence, reads it again, and keeps the same one once (C1, C7)', async () => {
    const id = await write();
    expect(await write()).toBe(id);
    expect(wakes[0]).toBe('2026-12-25T06:00:00.000Z');
    const { loops, templates, others } = await list();
    expect(loops).toHaveLength(1);
    expect(loops[0]).toMatchObject({ id, writtenIn: 'console', last: null, waits: false });
    expect(loops[0]!.phrase.en).toBe(
      'When “visitors” falls by more than 20% over 7 days, propose a spec: look at the home page',
    );
    expect(templates.map((t) => `${t.measure} ${t.test}`)).toEqual([
      'audience:visitors below',
      'pono:faults falls',
      'pono:faults below',
    ]);
    expect(others).toEqual([{ slug: 'cafe', name: 'cafe' }]);
  });

  it('refuses what cannot be watched, and says what is missing (C2)', async () => {
    const code = async (more: object) => (await send('POST', '', { ...sentence, ...more })).code;
    expect(await code({ days: 9 })).toBe('invalid_loop');
    expect(await code({ value: 100 })).toBe('loop_value');
    expect(await code({ measure: 'app:orders' })).toBe('loop_measure');
    online = [];
    expect(await code({})).toBe('loop_offline');
    expect(await feasible(deps, ana, 'shop', 'visitors')).toEqual({ kind: 'offline' });
    online = ['shop'];
    expect(await feasible(deps, ana, 'shop', 'Visitors')).toMatchObject({ kind: 'yes' });
    expect(await feasible(deps, ana, 'shop', 'speed')).toMatchObject({
      kind: 'no',
      near: [{ key: 'visitors' }, { key: 'faults' }],
    });
    const figures = deps.figures;
    deps.figures = async (...of) => ({ ...(await figures(...of)), tool: null });
    expect(await feasible(deps, ana, 'shop', 'rebonds')).toMatchObject({
      kind: 'tool',
      tools: ['Stats', 'Other'],
    });
  });

  it('watches a figure that did not exist when loops were written (C8)', async () => {
    extra = [figure('app', 'filled_baskets', 3)];
    await write({ measure: 'app:filled_baskets', test: 'below', value: 5 });
    await readAgain(90);
    expect(proposed[0]!.title).toBe('filled_baskets: goes below 5');
  });

  it('proposes one spec with the figures, then waits for the figure to come back (C4, C6)', async () => {
    await write();
    expect(await runLoops(deps)).toEqual(new Date('2026-12-25T06:00:00Z'));
    // Written after this day's reading: nothing is read before the next one.
    expect(read).toEqual(['shop 7']);
    await readAgain(40);
    expect(proposed).toMatchObject([{ slug: 'shop', level: 'propose' }]);
    expect(proposed[0]!.request).toContain('“visitors” 40 (100 before, -60%)');
    expect(proposed[0]!.request).toContain('look at the home page');
    expect((await list()).loops[0]).toMatchObject({
      last: { result: 'met' },
      spec: { number: '001', state: 'proposed' },
      waits: false,
    });
    await readAgain(30, 10);
    // The figure came back and fell again, but its spec is still open: no second one.
    await readAgain(95);
    await readAgain(30);
    expect(proposed).toHaveLength(1);
    await setSpec('on_staging');
    await readAgain(30);
    expect(proposed).toHaveLength(2);
  });

  it('speaks again a whole period after its spec ended, if the figure stayed low (C6)', async () => {
    await write();
    await readAgain(40);
    await setSpec('abandoned');
    await readAgain(40, 6);
    expect(proposed).toHaveLength(1);
    await readAgain(40);
    expect(proposed).toHaveLength(2);
  });

  it('tells, and waits to be seen (C4)', async () => {
    const id = await write({ level: 'signal' });
    await readAgain(40);
    await readAgain(40);
    expect([told, proposed]).toEqual([[id], []]);
    expect(await openLoops(deps, ana.id)).toMatchObject([
      { id, slug: 'shop', subject: 'visitors · 40 (100 before, -60%)' },
    ]);
    expect((await send('POST', `/${id}/seen`)).status).toBe(204);
    expect(await openLoops(deps, ana.id)).toEqual([]);
    await readAgain(40, 7);
    expect(told).toEqual([id, id]);
  });

  it('still tells when the spec cannot be proposed (C4)', async () => {
    const id = await write({ level: 'build' });
    refuse = new AppError('agent_not_connected', 409);
    await readAgain(40);
    expect(told).toEqual([id]);
    expect((await list()).loops[0]).toMatchObject({ waits: true, spec: null });
  });

  it('tells and proposes nothing while the figures are cut (056: C4)', async () => {
    const id = await write({ level: 'build' });
    deps.hears = async () => false;
    await readAgain(40);
    expect([proposed, told]).toEqual([[], [id]]);
    expect((await list()).loops[0]).toMatchObject({ waits: true, spec: null });
  });

  it('says nothing of an unknown, small or new figure, and says why (C3)', async () => {
    await write();
    await readAgain(null);
    expect((await list()).loops[0]!.last).toMatchObject({ result: 'unknown' });
    since = new Date(clock - 3 * DAY).toISOString();
    await readAgain(1);
    expect((await list()).loops[0]!.last!.result).toBe('early');
    expect(proposed).toEqual([]);
  });

  it('reads once a day, catches up at the start, and does not wake without a loop (C7)', async () => {
    expect(await runLoops(deps)).toBeNull();
    const id = await write();
    await write({ value: 30 });
    read = [];
    await readAgain(90, 3);
    expect(read).toHaveLength(2);
    await runLoops(deps);
    clock += DAY / 2;
    await runLoops(deps);
    expect(read).toHaveLength(2);
    for (const loop of (await list()).loops) await send('POST', `/${loop.id}/pause`);
    expect(await runLoops(deps)).toBeNull();
    wakes = [];
    await send('POST', `/${id}/resume`);
    expect(wakes).toHaveLength(1);
  });

  it('one project that cannot be read does not hold the others (C7)', async () => {
    await write();
    await send('POST', '', { ...sentence, locale: 'fr' }, bob, 'bakery');
    const figures = deps.figures;
    deps.figures = async (who, slug, days) => {
      if (slug === 'shop') throw new Error('down');
      return figures(who, slug, days);
    };
    await readAgain(40);
    expect(told).toEqual(['loops_read']);
    expect(proposed.map((p) => p.slug)).toEqual(['bakery']);
  });

  it("the person's word during a reading goes first (C9)", async () => {
    const id = await write();
    meanwhile = async () => {
      meanwhile = null;
      await send('POST', `/${id}/pause`);
    };
    await readAgain(40);
    expect(proposed).toEqual([]);
    await send('POST', `/${id}/resume`);
    meanwhile = async () => {
      meanwhile = null;
      await send('PUT', `/${id}`, { ...sentence, value: 90 });
    };
    await readAgain(40);
    expect(proposed).toEqual([]);
    expect((await list()).loops[0]).toMatchObject({ value: 90, last: null });
  });

  it('is written for other projects too, each with its own answer (C1)', async () => {
    const { status, json } = await send('POST', '', {
      ...sentence,
      others: ['cafe', 'bakery', 'shop'],
    });
    expect(status).toBe(201);
    expect(json.refused).toEqual([
      { slug: 'cafe', code: 'loop_measure' },
      { slug: 'bakery', code: 'not_found' },
    ]);
  });

  it('the loop of someone else is neither seen nor touched (C9)', async () => {
    const id = await write();
    expect((await send('GET', '', undefined, bob)).status).toBe(404);
    for (const [method, path] of [
      ['POST', '/pause'],
      ['POST', '/seen'],
      ['DELETE', ''],
    ] as const)
      expect((await send(method, `/${id}${path}`, undefined, bob, 'bakery')).status).toBe(404);
    expect((await list()).loops[0]).toMatchObject({ id, paused: false });
    expect(await openLoops(deps, bob.id)).toEqual([]);
    const seen = await withAccount(db, bob.id, async (c) => {
      await c.query(`set local role ${test.restrictedRole}`);
      return c.query('select 1 from loops');
    });
    expect(seen.rowCount).toBe(0);
    expect((await send('DELETE', `/${id}`)).status).toBe(204);
    expect((await list()).loops).toEqual([]);
    expect((await send('DELETE', '/nothing')).status).toBe(404);
  });

  it('keeps twenty at most', async () => {
    for (let value = 1; value <= 20; value += 1) await write({ value });
    expect((await send('POST', '', { ...sentence, value: 50 })).code).toBe('loops_full');
  });
});
