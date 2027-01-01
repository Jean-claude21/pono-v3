import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import type { MeasuresResponse } from '@pono/contracts';
import {
  AppError,
  createDatabase,
  PLATFORM_MIGRATIONS,
  runMigrations,
  withAccount,
  type Database,
} from '@pono/platform';
import { PROJECTS_MIGRATIONS } from '@pono/projects';
import { SPECS_MIGRATIONS } from '@pono/specs';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import { WORK_MIGRATIONS } from '@pono/work';
import {
  chooseTry,
  countForGoal,
  GOALS_MIGRATIONS,
  openGoals,
  readGoals,
  readMeasuring,
  removeGoal,
  runGoals,
  startGoal,
  stopGoal,
  writeGoal,
  type GoalsDeps,
  type Planned,
} from './index.ts';

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const DAY = 86_400_000;
const both = (text: string) => ({ fr: text, en: text });
const plan: Planned = {
  slug: 'shop',
  measure: 'app:signup_rate',
  named: { name: both('Sign-ups per 100'), unit: 'share', better: 'up' },
  target: 5,
  days: 7,
  tries: 3,
  lang: 'en',
  guards: [
    { measure: 'app:problems', test: 'above', value: 2, says: both('At most 2 problems') },
    { measure: 'app:visits', test: 'falls', value: 40, says: both('As many visits') },
  ],
  least: { measure: 'app:visits', value: 100, name: both('Visits') },
};

type Figures = Record<'signup_rate' | 'problems' | 'visits', [now: number | null, before: number]>;

describe.skipIf(!adminUrl)('the result loop, on Postgres (074)', () => {
  let test: TestDatabase;
  let db: Database;
  let deps: GoalsDeps;
  let ana: { id: string; login: string };
  let project: string;
  let clock: number;
  let week: Figures;
  let month: Figures;
  let made: { id: string; title: string; request: string; by: string }[];
  let online: Map<string, Date>;
  let faulty: boolean;
  let backs: string[];
  let canGoBack: boolean;
  let told: number;
  let refuse: boolean;

  const spec = async (by: string, { title, request }: { title: string; request: string }) => {
    const number = `00${String(made.length + 1)}`;
    const row = await withAccount(db, ana.id, (c) =>
      c.query<{ id: string }>(
        `insert into specs (project_id, account_id, number, branch, title, request, agent, state, position)
         values ($1, $2, $3, $3, $4, 'x', 'claude', 'proposed', 1) returning id`,
        [project, ana.id, number, title],
      ),
    );
    made.push({ id: row.rows[0]!.id, title, request, by });
    return { id: row.rows[0]!.id };
  };
  const move = (id: string, state: string) =>
    withAccount(db, ana.id, (c) =>
      c.query('update specs set state = $1 where id = $2', [state, id]),
    );
  const goal = async () => (await readGoals(deps, ana, 'shop')).goals[0]!;
  const last = async () => (await goal()).attempts.at(-1)!;
  const days = async (count: number) => {
    for (let i = 0; i < count; i += 1) {
      clock += DAY;
      await runGoals(deps);
    }
  };
  /** The goal starts, a first change is proposed, accepted and put online. */
  const changeOnline = async () => {
    await startGoal(deps, { accountId: ana.id, projectId: project });
    await days(1);
    await move(made[0]!.id, 'on_staging');
    await days(1);
    online.set(made[0]!.id, new Date(clock + 3_600_000));
    await days(1);
  };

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
    const { account } = await signIn(
      db,
      { provider: 'fake', subject: 'ana', login: 'ana', name: null, email: null },
      { adminLogins: [] },
    );
    ana = { id: account.id, login: 'ana' };
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });
  beforeEach(async () => {
    project = await withAccount(db, ana.id, async (c) => {
      await c.query('delete from projects');
      const row = await c.query<{ id: string }>(
        "insert into projects (account_id, slug, name, state) values ($1, 'shop', 'Shop', 'ready') returning id",
        [ana.id],
      );
      return row.rows[0]!.id;
    });
    clock = Date.parse('2026-12-31T06:00:10Z');
    week = { signup_rate: [0.02, 0.02], problems: [0, 0], visits: [400, 400] };
    month = { signup_rate: [0.02, 0.02], problems: [0, 0], visits: [1600, 1600] };
    made = [];
    online = new Map();
    faulty = false;
    backs = [];
    canGoBack = true;
    told = 0;
    refuse = false;
    const units = { signup_rate: 'share', problems: 'count', visits: 'count' } as const;
    deps = {
      db,
      figures: async (_who, _slug, period) => {
        const from = period === 7 ? week : month;
        return {
          days: period,
          live: true,
          tool: null,
          measures: (Object.keys(units) as (keyof Figures)[]).map((key) => ({
            key,
            source: 'app',
            name: both(key),
            unit: units[key],
            better: key === 'problems' ? 'down' : 'up',
            now: from[key][0],
            before: from[key][1],
          })),
          since: { audience: null, app: '2026-01-01T00:00:00Z' },
          app: { ready: true, setupSpec: null, readAt: null, problem: null, empty: false },
        } as unknown as MeasuresResponse;
      },
      offered: [],
      propose: (_who, _slug, input) => spec('goal', input),
      onlineSince: async (_project, ids) => new Map([...online].filter(([id]) => ids.includes(id))),
      onWaiting: async () => (told += 1),
      now: () => new Date(clock),
      planned: async () => plan,
      watch: async () => ({ guards: plan.guards, least: plan.least }),
      faulty: async () => faulty,
      launch: async (_who, _slug, input) => {
        if (refuse) throw new AppError('agent_not_connected', 409);
        return spec('person', input);
      },
      back: async (_who, _slug, id) => {
        backs.push(id);
        return canGoBack;
      },
    };
  });

  it('starts the told goal by itself, once, and never in the place of another (C1)', async () => {
    const event = { accountId: ana.id, projectId: project };
    // Two releases told at once make one goal.
    expect((await Promise.all([startGoal(deps, event), startGoal(deps, event)])).sort()).toEqual([
      false,
      true,
    ]);
    const first = await goal();
    expect(first).toMatchObject({
      measure: 'app:signup_rate',
      target: 5,
      writtenIn: 'pono',
      waits: 'next',
      least: { value: 100, seen: 400 },
      guards: [{ state: 'ok' }, { state: 'ok' }],
    });
    await stopGoal(deps, ana, 'shop', first.id);
    expect(await startGoal(deps, event)).toBe(false);
    await removeGoal(deps, ana, 'shop', first.id);
    expect(await startGoal(deps, event)).toBe(false);
    expect((await readGoals(deps, ana, 'shop')).goals).toEqual([]);
  });

  it('does not compare with a period that had too few visits (076)', async () => {
    week = { signup_rate: [0.014, 1], problems: [0, 0], visits: [420, 1] };
    await startGoal(deps, { accountId: ana.id, projectId: project });
    await days(1);
    expect(made[0]!.request).toContain('Read today over 7 days: 1.4% (unknown before).');
  });

  it('says what the application does not count, and has it counted on one word (076)', async () => {
    const event = { accountId: ana.id, projectId: project };
    await startGoal(deps, event);
    const read = deps.figures;
    let readAt: string | null = null;
    let all = false;
    deps.figures = async (...asked) => {
      const found = await read(...asked);
      return {
        ...found,
        measures: all ? found.measures : [],
        app: { ...found.app, readAt },
      };
    };
    deps.counts = (measure) => ({ name: both(measure), how: both(`how ${measure}`) });
    // Never read yet: silence is not « it does not count ».
    expect(await goal()).toMatchObject({ waits: 'figure', uncounted: [], counting: null });
    const { id } = await goal();
    const count = () => countForGoal(deps, ana, 'shop', id, 'console');
    await expect(count()).rejects.toMatchObject({ code: 'goal_counted' });
    readAt = '2026-12-31T06:00:00Z';
    expect((await goal()).uncounted).toEqual(
      ['app:visits', 'app:signup_rate', 'app:problems'].map(both),
    );
    // Nothing kept when the agent is away; then one spec, however often it is asked.
    refuse = true;
    await expect(count()).rejects.toMatchObject({ code: 'agent_not_connected' });
    refuse = false;
    const { spec: counted } = await count();
    expect(await count()).toEqual({ spec: counted });
    expect(made).toHaveLength(1);
    expect(made[0]!.request).toContain('how app:signup_rate');
    expect((await goal()).counting).toMatchObject({ id: counted, online: false });
    online.set(counted, new Date(clock));
    expect((await goal()).counting).toMatchObject({ online: true });
    all = true;
    expect((await goal()).uncounted).toEqual([]);
    // Dropped, it can be asked again.
    all = false;
    await move(counted, 'abandoned');
    expect((await goal()).counting).toBeNull();
    await count();
    expect(made).toHaveLength(2);
    // A stranger reaches nothing.
    await expect(
      countForGoal(deps, { id: crypto.randomUUID(), login: 'x' }, 'shop', id, 'console'),
    ).rejects.toMatchObject({ code: 'not_found' });
  });

  it('leaves alone the goal a person wrote, which gets the same guards (C1)', async () => {
    const { id } = await writeGoal(
      deps,
      ana,
      'shop',
      { measure: 'app:signup_rate', target: 9, days: 7, until: '2027-03-01' },
      'console',
    );
    expect(await startGoal(deps, { accountId: ana.id, projectId: project })).toBe(false);
    expect(await goal()).toMatchObject({ id, target: 9, guards: [{}, {}], least: { value: 100 } });
  });

  it('measures one change over the whole period, then says what it gave (C2)', async () => {
    await changeOnline();
    expect(made).toHaveLength(1);
    expect(made[0]!.request).toContain('Not to make worse: At most 2 problems; As many visits.');
    week.signup_rate[0] = 0.03;
    await days(5);
    expect(await last()).toMatchObject({ measured: false });
    expect(made).toHaveLength(1);
    await days(2);
    expect((await goal()).attempts[0]).toMatchObject({
      measured: true,
      verdict: 'better',
      days: 7,
    });
    // Only then the next one.
    expect(made).toHaveLength(2);
  });

  it('calls « same » what moved too little to be told from chance', async () => {
    await changeOnline();
    week.signup_rate[0] = 0.0205;
    await days(7);
    expect((await goal()).attempts[0]).toMatchObject({ verdict: 'same', asks: false });
  });

  it('with too few visits says nothing yet, and goes on to 30 days (C3)', async () => {
    await changeOnline();
    week.visits = [60, 60];
    week.signup_rate[0] = 0.05;
    await days(8);
    // The target seems reached, on a handful of visits: it is not said.
    expect(await goal()).toMatchObject({ outcome: null, waits: 'effect' });
    expect(await last()).toMatchObject({ measured: false, verdict: null, days: 30 });
    month.signup_rate = [0.03, 0.02];
    await days(23);
    expect((await goal()).attempts[0]).toMatchObject({
      measured: true,
      verdict: 'better',
      before: { en: '2%' },
      after: { en: '3%' },
    });
  });

  it('concludes nothing when even 30 days are too few, and tries nothing it could not measure (C3)', async () => {
    await changeOnline();
    week.visits = [10, 10];
    month.visits = [40, 40];
    await days(31);
    expect(await goal()).toMatchObject({ waits: 'few', attempts: [{ verdict: 'small' }] });
    expect(made).toHaveLength(1);
    month.visits = [140, 40];
    await days(1);
    expect(made).toHaveLength(2);
  });

  it('asks when the figure fell, without saying why (C4)', async () => {
    await changeOnline();
    week.signup_rate[0] = 0.01;
    await days(8);
    expect(await goal()).toMatchObject({ waits: 'choice' });
    expect(await last()).toMatchObject({ verdict: 'worse', asks: true, choice: null });
    expect(told).toBe(1);
    expect(await openGoals(deps, ana.id)).toMatchObject([
      { subject: expect.stringContaining('a change to keep or take back') as string },
    ]);
    // It waits as long as it takes, and is told once.
    await days(5);
    expect([made.length, told]).toEqual([1, 1]);
  });

  it('asks when a guard got worse, even with the target reached (C5)', async () => {
    await changeOnline();
    week.signup_rate[0] = 0.09;
    week.problems[0] = 5;
    await days(1);
    expect(await goal()).toMatchObject({
      outcome: null,
      waits: 'choice',
      guards: [{ state: 'broken' }, { state: 'ok' }],
    });
    expect(await last()).toMatchObject({
      asks: true,
      measured: false,
      guard: { says: { en: 'At most 2 problems' }, now: { en: '5' } },
    });
    // Kept, the same guard is not told again, and the goal can end.
    await chooseTry(deps, ana, 'shop', (await goal()).id, { choice: 'keep' }, 'console');
    expect(await openGoals(deps, ana.id)).toEqual([]);
    await days(1);
    expect(await goal()).toMatchObject({ outcome: 'reached' });
  });

  it('accuses no change of a guard broken before it, unless it got worse (C6)', async () => {
    week.problems[0] = 4;
    await changeOnline();
    await days(3);
    expect(await last()).toMatchObject({ asks: false, guard: null });
    week.problems[0] = 6;
    await days(1);
    expect(await last()).toMatchObject({ asks: true });
  });

  it('takes a change back on the word of the person: the version before, then the code (C7)', async () => {
    await changeOnline();
    week.visits = [120, 400];
    await days(1);
    const { id } = await goal();
    refuse = true;
    const undo = () => chooseTry(deps, ana, 'shop', id, { choice: 'undo' }, 'assistant');
    await expect(undo()).rejects.toMatchObject({ code: 'agent_not_connected' });
    expect(await last()).toMatchObject({ asks: true, choice: null });
    expect(backs).toEqual([]);
    refuse = false;
    const both = await Promise.allSettled([undo(), undo()]);
    expect(both.map((one) => one.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(backs).toEqual([made[0]!.id]);
    expect(made.map((one) => one.by)).toEqual(['goal', 'person']);
    expect(made[1]!.request).toContain('take back the change of the spec 001');
    expect(await goal()).toMatchObject({ waits: 'undo' });
    expect(await last()).toMatchObject({ choice: 'undone', undo: { wentBack: true } });
    expect(await readMeasuring(deps, ana.id)).toEqual([]);
    week.visits = [400, 400];
    await days(2);
    expect(made).toHaveLength(2);
    await move(made[1]!.id, 'on_staging');
    await days(1);
    expect(made).toHaveLength(3);
    expect(made[2]!.request).toContain('The person had it taken back: do not propose it again.');
  });

  it('waits for the release when the version before could not be served again (C7)', async () => {
    canGoBack = false;
    await changeOnline();
    week.problems[0] = 9;
    await days(1);
    await chooseTry(deps, ana, 'shop', (await goal()).id, { choice: 'undo' }, 'console');
    await move(made[1]!.id, 'on_staging');
    await days(1);
    expect(await goal()).toMatchObject({ waits: 'undo' });
    online.set(made[1]!.id, new Date(clock));
    await days(1);
    expect(made).toHaveLength(3);
  });

  it('refuses a choice nothing asks for, and one from someone else (C7)', async () => {
    await changeOnline();
    const { id } = await goal();
    const say = (who: typeof ana, choice: string) =>
      chooseTry(deps, who, 'shop', id, { choice }, 'console');
    await expect(say(ana, 'keep')).rejects.toMatchObject({ code: 'goal_choice' });
    await expect(say(ana, 'erase')).rejects.toMatchObject({ code: 'invalid_goal' });
    const { account } = await signIn(
      db,
      { provider: 'fake', subject: 'bob', login: 'bob', name: null, email: null },
      { adminLogins: [] },
    );
    await expect(say({ id: account.id, login: 'bob' }, 'keep')).rejects.toMatchObject({
      code: 'not_found',
    });
  });

  it('puts a fault online before the goal, and says so (C8)', async () => {
    faulty = true;
    await startGoal(deps, { accountId: ana.id, projectId: project });
    await days(3);
    expect(made).toEqual([]);
    expect(await goal()).toMatchObject({ waits: 'fault', unseen: false });
    faulty = false;
    expect(await goal()).toMatchObject({ waits: 'next' });
    await days(1);
    expect(made).toHaveLength(1);
  });

  it('stops at the target, out of tries, or past its day (C9)', async () => {
    await changeOnline();
    for (let i = 0; i < 2; i += 1) {
      await days(7);
      await move(made.at(-1)!.id, 'on_staging');
      online.set(made.at(-1)!.id, new Date(clock));
    }
    await days(8);
    expect(made).toHaveLength(3);
    expect(await goal()).toMatchObject({ outcome: 'tries' });
  });
});
