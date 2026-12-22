import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SummaryResponse, WaitingResponse } from '@pono/contracts';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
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
import { nextMoment } from './domain-summary.ts';
import {
  INBOX_MIGRATIONS,
  inboxRoutes,
  sendSummaries,
  setSummary,
  summaryOf,
  summaryWords,
  type InboxDeps,
  type Mailer,
} from './index.ts';

const EVERY = [1, 2, 3, 4, 5, 6, 7];

describe('the moment of the summary (036: C5)', () => {
  const next = (hour: number, days: number[], after: string, timeZone = 'Europe/Paris') =>
    nextMoment({ days, hour, timeZone }, new Date(after)).toISOString();
  it('is the next chosen full hour, never the one that just passed', () => {
    expect(next(8, EVERY, '2026-12-22T06:59:00Z')).toBe('2026-12-22T07:00:00.000Z');
    expect(next(8, EVERY, '2026-12-22T07:00:00Z')).toBe('2026-12-23T07:00:00.000Z');
    expect(next(8, EVERY, '2026-12-22T07:00:20Z')).toBe('2026-12-23T07:00:00.000Z');
    expect(next(23, [2], '2026-12-22T22:30:00Z')).toBe('2026-12-29T22:00:00.000Z');
  });
  it('keeps the local hour across the clock changes, once when the hour repeats', () => {
    expect(next(8, EVERY, '2027-03-27T12:00:00Z')).toBe('2027-03-28T06:00:00.000Z');
    // 02:00 comes twice on 31 October 2027.
    expect(next(2, EVERY, '2027-10-31T00:00:00Z')).toBe('2027-11-01T01:00:00.000Z');
  });
});

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';

describe.skipIf(!adminUrl)('the summary on a real Postgres', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  let deps: InboxDeps;
  let refuse = false;
  const sent: Parameters<Mailer['send']>[0][] = [];
  const wakes: Date[] = [];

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
    deps = {
      db,
      publicUrl: PUBLIC,
      wakeAt: (at) => void wakes.push(at),
      mailer: {
        send: async (message) => {
          if (refuse) throw new Error('refused');
          sent.push(message);
        },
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
      { provider: 'fake', subject: login, login, name: null, email: `${login}@example.test` },
      { adminLogins: [] },
    );
    await db.query("update accounts set terms_version = '2026-12-17' where id = $1", [account.id]);
    const project = await db.query<{ id: string }>(
      "insert into projects (account_id, slug, name, state) values ($1, $2, $3, 'ready') returning id",
      [account.id, `${login}-shop`, `Shop of ${login}`],
    );
    const headers = {
      cookie: `pono_session=${token}`,
      origin: PUBLIC,
      'content-type': 'application/json',
    };
    const spec = async (number: string, state: string) =>
      (
        await db.query<{ id: string }>(
          `insert into specs (project_id, account_id, number, branch, title, request, agent, state, position)
           values ($1, $2, $3, $3, $4, 'x', 'codex', $5, 0) returning id`,
          [project.rows[0]!.id, account.id, number, `Page ${number}`, state],
        )
      ).rows[0]!.id;
    const work = async (specId: string, bytes?: string) => {
      const w = await db.query<{ id: string }>(
        `insert into works (project_id, account_id, agent, request, state, spec_id, kind, created_at, ended_at)
         values ($1, $2, 'codex', 'x', 'done', $3, 'build', now() - interval '12 minutes', now()) returning id`,
        [project.rows[0]!.id, account.id, specId],
      );
      if (bytes)
        await db.query(
          "insert into captures (work_id, account_id, key, mime, bytes) values ($1, $2, 'a', 'image/png', $3)",
          [w.rows[0]!.id, account.id, Buffer.from(bytes)],
        );
    };
    return {
      id: account.id,
      spec,
      work,
      read: async () =>
        (await (await app.request('/v1/me/waiting', { headers })).json()) as WaitingResponse,
      put: (body: unknown) =>
        app.request('/v1/me/waiting/summary', {
          method: 'PUT',
          headers,
          body: JSON.stringify(body),
        }),
      due: (since = '1 hour') =>
        db.query(
          `update summary_settings set next_at = now() - interval '1 second',
             last_at = now() - $2::interval where account_id = $1`,
          [account.id, since],
        ),
    };
  }

  it('is off until chosen, set and stopped by the person, refused when wrong (C5, C8)', async () => {
    const ana = await person('ana');
    const bob = await person('bob');
    expect((await ana.read()).summary).toEqual({ settings: null, nextAt: null });
    const moment = { days: [5, 1, 1], hour: 18, timeZone: 'Europe/Paris' };
    const saved = (await (await ana.put(moment)).json()) as SummaryResponse;
    expect(saved.settings).toEqual({ ...moment, days: [1, 5] });
    expect(wakes.at(-1)!.toISOString()).toBe(saved.nextAt);
    expect((await ana.read()).summary).toEqual(saved);
    expect((await bob.read()).summary.settings).toBeNull();
    for (const wrong of [
      { ...moment, days: [] },
      { ...moment, hour: 24 },
      { ...moment, timeZone: 'Nowhere/Land' },
      'x',
    ])
      expect((await ana.put(wrong)).status).toBe(400);
    expect((await ana.put(null)).status).toBe(200);
    expect((await ana.read()).summary).toEqual({ settings: null, nextAt: null });
  });

  it('sends once at the moment, with captures, only her projects, and nothing without news (C6 to C8)', async () => {
    const cam = await person('cam');
    const eve = await person('eve');
    await setSummary(deps, cam.id, { days: EVERY, hour: 7, timeZone: 'Europe/Paris' });
    const review = await cam.spec('002', 'to_review');
    await cam.work(review, 'PNG of 002');
    await cam.work(await cam.spec('001', 'on_staging'), 'PNG of 001');
    const planned = await cam.spec('003', 'proposed');
    await db.query("update specs set starts_at = '2027-01-04T20:00:00Z' where id = $1", [planned]);
    await eve.work(await eve.spec('009', 'to_review'), 'PNG of eve');
    await cam.due();
    const [next] = await Promise.all([sendSummaries(deps), sendSummaries(deps)]);
    expect(next!.getTime()).toBeGreaterThan(Date.now());
    expect(sent).toHaveLength(1);
    const mail = sent[0]!;
    expect(mail.to).toBe('cam@example.test');
    expect(mail.subject).toContain('1 à décider');
    expect(mail.images!.map((i) => i.bytes.toString())).toEqual(['PNG of 002']);
    expect(mail.html).toContain(`src="cid:${mail.images![0]!.id}"`);
    for (const lang of ['à relire', 'to review', 'arrivée sur staging', 'lundi', 'Monday'])
      expect(mail.text).toContain(lang);
    expect(mail.text).toContain('24 minutes');
    expect(mail.text + mail.html).not.toContain('eve');
    // Nothing since: no e-mail, and what still waits does not count as news.
    await db.query(
      `update specs set updated_at = now() - interval '2 hours' where account_id = $1`,
      [cam.id],
    );
    await db.query(
      `update works set created_at = now() - interval '3 hours', ended_at = now() - interval '2 hours'
       where account_id = $1`,
      [cam.id],
    );
    await cam.due();
    await sendSummaries(deps);
    expect(sent).toHaveLength(1);
  });

  it('a refused e-mail loses nothing: the next one starts from the same point (C6)', async () => {
    const dan = await person('dan');
    await setSummary(deps, dan.id, { days: EVERY, hour: 7, timeZone: 'UTC' });
    await dan.spec('001', 'to_review');
    await dan.due();
    refuse = true;
    await sendSummaries(deps);
    refuse = false;
    const row = await db.query(
      `select next_at > now() as later, last_at < now() - interval '50 minutes' as kept
       from summary_settings where account_id = $1`,
      [dan.id],
    );
    expect(row.rows[0]).toEqual({ later: true, kept: true });
  });

  it('tells the assistant the same, any time (C7)', async () => {
    const fay = await person('fay');
    const id = await fay.spec('004', 'to_review');
    await fay.work(id, 'PNG');
    const summary = await summaryOf(deps, fay.id, new Date(Date.now() - 3_600_000));
    expect(summary.images).toHaveLength(1);
    const words = summaryWords(summary);
    expect(words).toContain('Shop of fay, 004 « Page 004 »: ready to review [new]');
    expect(words).toContain('12 minutes of work');
  });
});
