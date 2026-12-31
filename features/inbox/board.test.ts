import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import type { BoardResponse, WaitingResponse } from '@pono/contracts';
import {
  createDatabase,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  type Database,
} from '@pono/platform';
import { PROJECTS_MIGRATIONS } from '@pono/projects';
import { SECRETS_MIGRATIONS } from '@pono/secrets';
import { SPECS_MIGRATIONS } from '@pono/specs';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import { WORK_MIGRATIONS } from '@pono/work';
import { behind, type SpecFacts } from './domain-board.ts';
import { askKey, INBOX_MIGRATIONS, inboxRoutes, type InboxDeps } from './index.ts';

const PUBLIC = 'https://pono.test';

describe('behind what a spec waits (053)', () => {
  const spec = (number: string, state: SpecFacts['state'], more: Partial<SpecFacts> = {}) => ({
    id: number,
    number,
    projectId: 'p',
    state,
    position: Number(number),
    independent: false,
    failure: null,
    asked: false,
    startsAt: null,
    notBefore: null,
    resumeAt: null,
    work: null,
    ...more,
  });
  it('is the one before it, else the one being built or read', () => {
    const third = spec('003', 'validated');
    const reading = spec('001', 'to_review');
    expect(behind(third, [third, reading, spec('002', 'validated')])).toBe('002');
    expect(behind(third, [third, reading])).toBe('001');
    expect(behind(third, [third, { ...reading, projectId: 'q' }])).toBeNull();
    // A dated one holds nobody back; an independent one does not wait for a reading.
    expect(behind(third, [third, spec('002', 'validated', { notBefore: new Date() })])).toBeNull();
    expect(behind({ ...third, independent: true }, [reading])).toBeNull();
    expect(behind({ ...third, independent: true }, [spec('002', 'in_progress')])).toBe('002');
  });
});

const adminUrl = process.env.PONO_TEST_DATABASE_URL;

describe.skipIf(!adminUrl)('the board, on a real Postgres (053)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  let online: string[] = [];
  let measured: string | null = null;
  let asked: string | null = null;

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      PROJECTS_MIGRATIONS,
      WORK_MIGRATIONS,
      SPECS_MIGRATIONS,
      SECRETS_MIGRATIONS,
      INBOX_MIGRATIONS,
    ]);
    const deps: InboxDeps = {
      db,
      publicUrl: PUBLIC,
      mailer: null,
      others: async (id) =>
        id === asked
          ? [
              {
                kind: 'ask',
                project: { slug: 'ana-shop', name: 'ana-shop' },
                subject: 'create_issue',
                verdict: null,
                since: new Date(),
                resumesAt: null,
                held: null,
                path: '/projects/ana-shop?tab=tools',
                key: askKey('k1'),
              },
            ]
          : [],
      board: {
        online: async () => online,
        measuring: async () => online,
        effects: async () =>
          measured
            ? [
                {
                  specId: measured,
                  at: new Date('2026-12-20T06:00:00Z'),
                  name: { fr: 'Inscriptions', en: 'Sign-ups' },
                  unit: 'count',
                  better: 'up',
                  days: 7,
                  target: 6,
                  before: 3,
                  after: 6,
                  reached: true,
                },
              ]
            : [],
      },
    };
    app = new Hono();
    app.route('/', inboxRoutes({ deps }));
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
    await db.query("update accounts set terms_version = '2026-12-29' where id = $1", [account.id]);
    return { id: account.id, cookie: `pono_session=${token}` };
  }
  async function project(who: { id: string }, slug: string) {
    const made = await db.query<{ id: string }>(
      "insert into projects (account_id, slug, name, state) values ($1, $2, $2, 'ready') returning id",
      [who.id, slug],
    );
    return { id: made.rows[0]!.id, accountId: who.id };
  }
  let position = 0;
  async function spec(
    p: { id: string; accountId: string },
    number: string,
    state: string,
    more: Record<string, unknown> = {},
  ): Promise<string> {
    const made = await db.query<{ id: string }>(
      `insert into specs (project_id, account_id, number, branch, title, request, agent, state, position)
       values ($1, $2, $3, $4, $5, 'x', 'claude', $6, $7) returning id`,
      [p.id, p.accountId, number, `${number}-x`, `Spec ${number}`, state, (position += 1)],
    );
    const id = made.rows[0]!.id;
    for (const [column, value] of Object.entries(more))
      await db.query(`update specs set ${column} = $2 where id = $1`, [id, value]);
    return id;
  }
  async function work(
    p: { id: string; accountId: string },
    specId: string | null,
    state: string,
    kind = 'build',
  ): Promise<string> {
    const made = await db.query<{ id: string }>(
      `insert into works (project_id, account_id, agent, request, state, spec_id, kind, ended_at)
       values ($1, $2, 'codex', E'Tidy up\\nmore', $3, $4, $5, $6) returning id`,
      [p.id, p.accountId, state, specId, kind, state === 'running' ? null : new Date()],
    );
    return made.rows[0]!.id;
  }
  const get = (cookie: string, path: string) =>
    app.request(path, { headers: { cookie, origin: PUBLIC } });
  const board = async (cookie: string, slug?: string) =>
    (
      (await (
        await get(cookie, `/v1/me/board${slug ? `?project=${slug}` : ''}`)
      ).json()) as BoardResponse
    ).cards;

  it('puts each thing in one lane, the same waits as « À décider », hers only (C1 to C4)', async () => {
    const ana = await person('ana');
    const bob = await person('bob');
    asked = ana.id;
    const shop = await project(ana, 'ana-shop');
    const cafe = await project(ana, 'ana-cafe');
    const his = await project(bob, 'bob-shop');
    await spec(his, '001', 'proposed');

    const soon = new Date(Date.now() + 3 * 3_600_000);
    const online1 = await spec(shop, '001', 'on_staging');
    const effect = await spec(shop, '002', 'on_staging');
    await spec(shop, '003', 'on_staging');
    await spec(shop, '004', 'abandoned');
    await spec(shop, '005', 'proposed');
    await spec(shop, '006', 'to_review');
    const building = await spec(shop, '007', 'in_progress');
    const running = await work(shop, building, 'running');
    for (const [seq, text] of [
      [1, 'Reads the code'],
      [2, 'Writes the tests'],
    ] as const)
      await db.query(
        `insert into work_events (work_id, account_id, seq, at, item) values ($1, $2, $3, now(), $4)`,
        [
          running,
          ana.id,
          seq,
          JSON.stringify({ kind: 'step', source: 'agent', key: `k${seq}`, text }),
        ],
      );
    await spec(shop, '008', 'validated');
    await spec(shop, '009', 'validated', { not_before: soon });
    await spec(shop, '010', 'proposed', { starts_at: soon });
    await spec(shop, '011', 'validated', { failure: 'start_failed' });
    const checking = await spec(cafe, '001', 'in_progress');
    await work(cafe, checking, 'running', 'verify');
    const stuck = await spec(cafe, '002', 'in_progress');
    await work(cafe, stuck, 'failed');
    const resumes = await spec(cafe, '003', 'in_progress', { resume_at: soon });
    await work(cafe, resumes, 'waiting_quota');
    const said = await spec(cafe, '004', 'in_progress', { ask: 'In blue' });
    await work(cafe, said, 'done');
    const blog = await project(ana, 'ana-blog');
    const loose = await work(blog, null, 'running');
    for (const name of ['MAIL_API_KEY', 'MAIL_FROM'])
      await db.query(
        `insert into secret_requests (project_id, account_id, name, scope, reason, source)
         values ($1, $2, $3, 'development', 'mail', 'agent')`,
        [cafe.id, ana.id, name],
      );
    online = [online1];
    measured = effect;

    const cards = await board(ana.cookie);
    const seen = (lane: string) =>
      cards.filter((c) => c.lane === lane).map((c) => `${c.project.slug} ${c.number ?? c.title}`);
    expect(seen('todo').sort()).toEqual([
      'ana-shop 008',
      'ana-shop 009',
      'ana-shop 010',
      'ana-shop 011',
    ]);
    expect(seen('doing').sort()).toEqual([
      'ana-blog Tidy up',
      'ana-cafe 001',
      'ana-cafe 003',
      'ana-cafe 004',
      'ana-shop 007',
    ]);
    expect(seen('you').sort()).toEqual([
      'ana-cafe 002',
      'ana-cafe MAIL_API_KEY',
      'ana-shop 005',
      'ana-shop 006',
      'ana-shop create_issue',
    ]);
    expect(seen('done').sort()).toEqual(['ana-shop 001', 'ana-shop 003']);
    expect(seen('effect')).toEqual(['ana-shop 002']);
    expect(new Set(cards.map((c) => c.id)).size).toBe(cards.length);

    const of = (number: string, slug = 'ana-shop') =>
      cards.find((c) => c.number === number && c.project.slug === slug)!;
    expect(of('001')).toMatchObject({ online: true, measuring: true, effect: null });
    expect(of('003')).toMatchObject({ online: false, measuring: false });
    expect(of('002').effect).toMatchObject({ before: 3, after: 6, target: 6, reached: true });
    expect(of('007')).toMatchObject({
      agent: 'codex',
      workId: running,
      step: { kind: 'build', text: 'Writes the tests' },
    });
    expect(of('008').start).toEqual({
      at: null,
      after: '007',
      cut: false,
      failure: null,
    });
    expect(of('009').start).toMatchObject({ at: soon.toISOString(), after: null });
    expect(of('010').start!.at).toBe(soon.toISOString());
    expect(of('011').start).toMatchObject({ after: '008', failure: 'start_failed' });
    expect(of('001', 'ana-cafe').step!.kind).toBe('verify');
    expect(of('003', 'ana-cafe').step).toMatchObject({ kind: 'resumes', at: soon.toISOString() });
    expect(of('004', 'ana-cafe').step!.kind).toBe('asked');
    expect(cards.find((c) => c.id === loose)).toMatchObject({ specId: null, title: 'Tidy up' });
    expect(cards.find((c) => c.waiting?.kind === 'secret')!.waiting!.names.sort()).toEqual([
      'MAIL_API_KEY',
      'MAIL_FROM',
    ]);

    // The same waits as « À décider »: the two keys are one card.
    const waiting = (await (await get(ana.cookie, '/v1/me/waiting')).json()) as WaitingResponse;
    expect(new Set(cards.flatMap((c) => (c.lane === 'you' ? c.path : [])))).toEqual(
      new Set(waiting.items.map((i) => i.path)),
    );
    expect(cards.filter((c) => c.lane === 'you')).toHaveLength(waiting.items.length - 1);

    const only = await board(ana.cookie, 'ana-cafe');
    expect(new Set(only.map((c) => c.project.slug))).toEqual(new Set(['ana-cafe']));
    expect(only).toHaveLength(cards.filter((c) => c.project.slug === 'ana-cafe').length);
    expect((await board(bob.cookie)).map((c) => c.project.slug)).toEqual(['bob-shop']);
    expect((await get(bob.cookie, '/v1/me/board?project=ana-shop')).status).toBe(404);
    expect((await app.request('/v1/me/board', { headers: { origin: PUBLIC } })).status).toBe(401);
  });
});
