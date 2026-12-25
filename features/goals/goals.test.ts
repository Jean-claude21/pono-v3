import { Hono } from 'hono';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import type { GoalsResponse, MeasuresResponse } from '@pono/contracts';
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
  GOALS_MIGRATIONS,
  goalsHeard,
  goalsRoutes,
  openGoals,
  runGoals,
  type GoalsDeps,
} from './index.ts';

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const ORIGIN = 'https://pono.test';
const DAY = 86_400_000;

describe.skipIf(!adminUrl)('the goals of a project, on Postgres (043)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  let deps: GoalsDeps;
  let ana: { id: string; login: string; cookie: string };
  let bob: typeof ana;
  let clock: number;
  let now: number | null;
  let live: boolean;
  let since: string;
  let refuse: Error | null;
  let proposed: { level: string; title: string; request: string; id: string }[];
  let online: Map<string, Date>;
  let told: string[];
  let wakes: string[];
  let reads: number;
  let meanwhile: (() => Promise<unknown>) | null;

  const send = async (method: string, path = '', body?: object, who = ana, slug = 'shop') => {
    const response = await app.request(`${ORIGIN}/v1/projects/${slug}/goals${path}`, {
      method,
      headers: { cookie: who.cookie, origin: ORIGIN, 'content-type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const text = await response.text();
    return {
      status: response.status,
      code: /"code":"(\w+)"/.exec(text)?.[1],
      json: (text ? JSON.parse(text) : null) as { id: string } & GoalsResponse,
    };
  };
  const wanted = {
    measure: 'app:sign_ups',
    target: 50,
    days: 7,
    tries: 2,
    until: '2027-03-01',
    ask: 'keep the tone',
    level: 'propose',
    locale: 'en',
  };
  const write = async (more: object = {}) =>
    (await send('POST', '', { ...wanted, ...more })).json.id;
  const current = async () => (await send('GET')).json.goals[0]!;
  const readAgain = async (figure: number | null, days = 1) => {
    clock += days * DAY;
    now = figure;
    return runGoals(deps);
  };
  const setSpec = (state: string, id = proposed.at(-1)!.id) =>
    withAccount(db, ana.id, (c) =>
      c.query('update specs set state = $1 where id = $2', [state, id]),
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
      GOALS_MIGRATIONS,
    ]);
    ana = await person('ana');
    bob = await person('bob');
    for (const [who, slug] of [
      [ana, 'shop'],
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
    await withAccount(db, ana.id, async (c) => {
      await c.query('delete from goals');
      await c.query('delete from specs');
    });
    clock = Date.parse('2026-12-24T06:00:10Z');
    now = 20;
    live = true;
    since = '2026-12-01T00:00:00Z';
    refuse = null;
    proposed = [];
    online = new Map();
    told = [];
    wakes = [];
    reads = 0;
    meanwhile = null;
    deps = {
      db,
      figures: async (_who, _slug, days) => {
        reads += 1;
        await meanwhile?.();
        return {
          days,
          live,
          tool: null,
          measures: [
            {
              key: 'sign_ups',
              source: 'app',
              name: { fr: 'Inscriptions', en: 'Sign-ups' },
              unit: 'count',
              better: 'up',
              now,
              before: 10,
            },
          ],
          since: { audience: null, app: since },
          app: { ready: true, setupSpec: null, readAt: null, problem: null, empty: false },
        } as unknown as MeasuresResponse;
      },
      offered: [],
      propose: async (who, slug, { title, request }, level) => {
        if (refuse) throw refuse;
        const made = await withAccount(db, who.id, (c) =>
          c.query<{ id: string }>(
            `insert into specs (project_id, account_id, number, branch, title, request, agent, state, position)
             select id, $1, $3, $3, $4, 'x', 'claude', 'proposed', 1 from projects where slug = $2 returning id`,
            [who.id, slug, `00${String(proposed.length + 1)}`, title],
          ),
        );
        proposed.push({ level, title, request, id: made.rows[0]!.id });
        return { id: made.rows[0]!.id };
      },
      onlineSince: async (_project, ids) => new Map([...online].filter(([id]) => ids.includes(id))),
      onWaiting: async ({ goalId }) => told.push(goalId),
      wakeAt: (at) => wakes.push(at.toISOString()),
      onFailure: (code) => told.push(code),
      now: () => new Date(clock),
    };
    app = new Hono();
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    app.route('/', goalsRoutes({ deps, publicUrl: ORIGIN }));
  });

  it('keeps one running goal, and says why another is refused (G1, G2, G8)', async () => {
    const code = async (more: object) => (await send('POST', '', { ...wanted, ...more })).code;
    expect(await code({ tries: 11 })).toBe('invalid_goal');
    expect(await code({ until: '2026-12-24' })).toBe('goal_day');
    expect(await code({ until: '2027-02-30' })).toBe('invalid_goal');
    expect(await code({ target: 0 })).toBe('goal_target');
    expect(await code({ target: 20 })).toBe('goal_reached');
    expect(await code({ measure: 'app:orders' })).toBe('goal_measure');
    live = false;
    expect(await code({})).toBe('goal_offline');
    live = true;
    const id = await write();
    expect(await code({ target: 70 })).toBe('goal_running');
    expect(wakes).toEqual(['2026-12-25T06:00:00.000Z']);
    expect(await current()).toMatchObject({
      id,
      start: { en: '20' },
      now: { en: '20' },
      aim: { en: '50' },
      until: '2027-03-01',
      waits: 'next',
      attempts: [],
    });
  });

  it('tries, waits for the release and a whole period, then tries with what was learnt (G3, G4, G5)', async () => {
    await write();
    await readAgain(21);
    expect(proposed).toMatchObject([{ level: 'propose', title: 'Sign-ups: towards 50 (try 1/2)' }]);
    expect(await current()).toMatchObject({ waits: 'spec', attempts: [{ measured: false }] });
    await readAgain(22);
    await setSpec('on_staging');
    await readAgain(24);
    expect(await current()).toMatchObject({
      waits: 'online',
      attempts: [{ before: { en: '24' } }],
    });
    online.set(proposed[0]!.id, new Date(clock + 3_600_000));
    await readAgain(30);
    expect(await current()).toMatchObject({
      waits: 'effect',
      attempts: [{ before: { en: '24' } }],
    });
    await readAgain(35, 6);
    expect(proposed).toHaveLength(1);
    await readAgain(38);
    expect(proposed).toHaveLength(2);
    expect(proposed[1]!.title).toContain('try 2/2');
    expect(proposed[1]!.request).toContain('24 before it came online, 38 a period after');
    expect((await current()).attempts).toMatchObject([
      { measured: true, after: { en: '38' }, spec: { number: '001' } },
      { measured: false },
    ]);
  });

  it('ends once out of tries, and tells it once (G6)', async () => {
    const id = await write({ tries: 1 });
    await readAgain(21);
    await setSpec('abandoned');
    expect(await readAgain(21)).toBeNull();
    expect(told).toEqual([id]);
    expect(await openGoals(deps, ana.id)).toMatchObject([
      { id, slug: 'shop', subject: 'Sign-ups 21 / 50 · no try left' },
    ]);
    await readAgain(21);
    expect([told, proposed.length]).toEqual([[id], 1]);
    await send('POST', `/${id}/seen`);
    expect(await openGoals(deps, ana.id)).toEqual([]);
    expect(await write()).not.toBe(id);
  });

  it('ends when reached or past its day, whatever is open (G6)', async () => {
    const first = await write();
    await readAgain(21);
    await readAgain(50);
    expect(await current()).toMatchObject({
      id: first,
      outcome: 'reached',
      unseen: true,
      waits: null,
    });
    now = 21;
    expect(await current()).toMatchObject({ now: { en: '50' } });
    await write({ until: '2026-12-28' });
    await readAgain(21, 2);
    expect(await current()).toMatchObject({ outcome: null });
    await readAgain(21);
    expect(await current()).toMatchObject({ outcome: 'date' });
  });

  it('says once that it cannot propose, and goes on alone when it can (G6)', async () => {
    const id = await write({ level: 'build' });
    refuse = new AppError('agent_not_connected', 409);
    await readAgain(21);
    await readAgain(21);
    expect(told).toEqual([id]);
    expect(await current()).toMatchObject({ waits: 'failure', unseen: true, attempts: [] });
    refuse = null;
    await readAgain(21);
    expect(proposed).toMatchObject([{ level: 'build' }]);
    expect(await openGoals(deps, ana.id)).toEqual([]);
  });

  it('goes on reading and proposes nothing while the figures are cut (056: C4)', async () => {
    await write({ level: 'build' });
    let heard = false;
    deps.hears = async () => heard;
    await readAgain(21);
    expect(proposed).toEqual([]);
    expect(told).toEqual([]);
    expect(await current()).toMatchObject({ waits: 'cut', unseen: false, attempts: [] });
    // Someone else's change on the project leaves it as it is.
    const project = (await db.query('select project_id from goals')).rows[0].project_id;
    await goalsHeard(deps, project);
    expect(await current()).toMatchObject({ waits: 'cut' });
    heard = true;
    await goalsHeard(deps, project);
    expect(await current()).toMatchObject({ waits: 'next' });
    await readAgain(21);
    expect(proposed).toMatchObject([{ level: 'build' }]);
  });

  it('only follows when asked to change nothing', async () => {
    await write({ level: 'signal' });
    await readAgain(21);
    expect(proposed).toEqual([]);
    expect(await current()).toMatchObject({ waits: 'follow' });
    await readAgain(60);
    expect(await current()).toMatchObject({ outcome: 'reached' });
  });

  it('reads once a day, and does not wake without a goal (G9)', async () => {
    expect(await runGoals(deps)).toBeNull();
    await write();
    reads = 0;
    expect(await runGoals(deps)).toEqual(new Date('2026-12-25T06:00:00Z'));
    expect(reads).toBe(0);
    await readAgain(null, 3);
    await runGoals(deps);
    expect(reads).toBe(1);
    expect(await current()).toMatchObject({ waits: 'figure' });
    deps.figures = async () => Promise.reject(new Error('down'));
    expect(await readAgain(21)).not.toBeNull();
    expect(told).toEqual(['goals_read']);
  });

  it("the person's word during a reading goes first; the limits move (G8)", async () => {
    const id = await write();
    meanwhile = async () => {
      meanwhile = null;
      await send('POST', `/${id}/stop`);
    };
    await readAgain(21);
    expect(proposed).toEqual([]);
    expect(await current()).toMatchObject({ outcome: 'stopped', unseen: false });
    expect((await send('PUT', `/${id}`, { tries: 3, until: '2027-04-01' })).status).toBe(404);
    expect((await send('DELETE', `/${id}`)).status).toBe(204);
    const next = await write();
    expect((await send('DELETE', `/${next}`)).status).toBe(404);
    expect((await send('PUT', `/${next}`, { tries: 5, until: '2027-04-01' })).status).toBe(204);
    expect((await send('PUT', `/${next}`, { tries: 5, until: '2026-01-01' })).code).toBe(
      'goal_day',
    );
    expect(await current()).toMatchObject({ tries: 5, until: '2027-04-01' });
  });

  it('the goal of someone else is neither seen nor touched (G8)', async () => {
    const id = await write();
    await readAgain(21);
    expect((await send('GET', '', undefined, bob)).status).toBe(404);
    for (const [method, path] of [
      ['POST', '/stop'],
      ['POST', '/seen'],
      ['DELETE', ''],
    ] as const)
      expect((await send(method, `/${id}${path}`, undefined, bob, 'bakery')).status).toBe(404);
    for (const table of ['goals', 'goal_attempts']) {
      const seen = await withAccount(db, bob.id, async (c) => {
        await c.query(`set local role ${test.restrictedRole}`);
        return c.query(`select 1 from ${table}`);
      });
      expect(seen.rowCount).toBe(0);
    }
  });

  it('waits for a start on a site measured for too few days, and says until when (G3)', async () => {
    since = '2026-12-23T04:00:00Z';
    await write();
    await readAgain(20);
    expect(proposed).toEqual([]);
    expect(await current()).toMatchObject({
      waits: 'early',
      waitsUntil: '2026-12-30T04:00:00.000Z',
    });
    await readAgain(20, 6);
    expect(proposed).toHaveLength(1);
  });

  it('keeps the « before » of a try that never went online when the goal is reached (G6)', async () => {
    await write();
    await readAgain(20);
    await readAgain(24);
    await readAgain(55);
    const goal = await current();
    expect(goal).toMatchObject({ outcome: 'reached', now: { en: '55' } });
    expect(goal.attempts).toMatchObject([
      { at: expect.any(String) as string, before: { en: '24' }, measured: false },
    ]);
  });

  it('answers more people at once than there are connections (054)', async () => {
    await write();
    await readAgain(20);
    // The real one asks the database too: held twice, a full pool waits for itself.
    deps.onlineSince = async () => {
      await db.query('select 1');
      return new Map();
    };
    const seen = await Promise.all(Array.from({ length: 12 }, () => send('GET')));
    expect(seen.map((one) => one.status)).toEqual(Array<number>(12).fill(200));
  });
});
