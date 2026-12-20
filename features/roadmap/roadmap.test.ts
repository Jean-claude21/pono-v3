import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import { planFiles, type PlanFiles } from '@pono/plan';
import { PROJECTS_MIGRATIONS } from '@pono/projects';
import { SPECS_MIGRATIONS, type SpecsDeps } from '@pono/specs';
import { WORK_MIGRATIONS } from '@pono/work';
import {
  createDatabase,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  type Database,
} from '@pono/platform';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import type { CalendarResponse, RoadmapResponse } from '@pono/contracts';
import { ROADMAP_MIGRATIONS, roadmapRoutes } from './index.ts';

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const PLAN = `version: 1
project: shop
phases:
  - id: p1
    title: Vitrine
    exit: On voit les pièces.
    milestone: 2027-01-08
    specs:
      - { id: "001", name: Accueil, state: done }
      - { id: p1.2, name: Contact, state: todo, due: 2027-01-05 }
  - id: p2
    title: Cours
    milestone: 2027-13-01
`;

describe.skipIf(!adminUrl)('the roadmap on a real Postgres (016)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  const repos = new Map<string, PlanFiles | null>();

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      PROJECTS_MIGRATIONS,
      WORK_MIGRATIONS,
      SPECS_MIGRATIONS,
      ROADMAP_MIGRATIONS,
    ]);
    const specs = {
      db,
      work: { works: async () => [] },
    } as unknown as SpecsDeps;
    app = new Hono();
    app.route(
      '/',
      roadmapRoutes({
        deps: { db, specs, files: async (id) => repos.get(id) ?? null },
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

  async function person(login: string, slug: string, plan: string | null) {
    const { token, account } = await signIn(
      db,
      { provider: 'fake', subject: login, login, name: null, email: null },
      { adminLogins: [] },
    );
    await db.query("update accounts set terms_version = '2026-12-17' where id = $1", [account.id]);
    const project = await db.query<{ id: string }>(
      "insert into projects (account_id, slug, name, idea, state) values ($1, $2, $3, 'A shop', 'ready') returning id",
      [account.id, slug, slug],
    );
    const id = project.rows[0]!.id;
    repos.set(id, plan === null ? null : planFiles('staging', { '.pono/plan.yaml': plan }));
    await db.query(
      `insert into specs (project_id, account_id, number, branch, title, request, criteria, agent, state, position)
       values ($1, $2, '001', '001-accueil', 'Accueil', 'x', '[]', 'claude', 'on_staging', 1),
              ($1, $2, '002', '002-blog', 'Blog', 'x', '[]', 'claude', 'to_review', 2)`,
      [id, account.id],
    );
    return { cookie: `pono_session=${token}`, id };
  }
  const call = (cookie: string, path: string, body?: unknown) =>
    app.request(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { cookie, origin: PUBLIC, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

  it('gives the roadmap read on staging, joined to Pono, with the plan problems (C3)', async () => {
    const ana = await person('ana', 'shop', PLAN);
    const res = await call(ana.cookie, '/v1/projects/shop/roadmap');
    expect(res.status).toBe(200);
    const body = (await res.json()) as RoadmapResponse;
    expect(body).toMatchObject({ readable: true, ref: 'staging', text: PLAN, calendar: null });
    expect(body.problems).toEqual([
      'phase 2, field milestone: « 2027-13-01 » is not a day written YYYY-MM-DD.',
    ]);
    const map = body.roadmap!;
    expect(map.current).toBe(1);
    expect(map.phases[0]!.specs.map((s) => [s.id, s.column, s.pono?.number ?? null])).toEqual([
      ['001', 'done', '001'],
      ['p1.2', 'todo', null],
    ]);
    // 002 is not in the plan: shown outside, and it waits for the person's word.
    expect(map.outside.map((s) => s.id)).toEqual(['002']);
    expect(map.decision).toMatchObject({ id: '002', column: 'decide' });

    // Another account sees nothing; an unknown project is not found.
    const bob = await person('bob', 'other', null);
    expect((await call(bob.cookie, '/v1/projects/shop/roadmap')).status).toBe(404);
    // No plan files readable: said, nothing invented.
    expect(await (await call(bob.cookie, '/v1/projects/other/roadmap')).json()).toMatchObject({
      readable: false,
      roadmap: null,
      text: null,
    });
    expect(
      (await app.request('/v1/projects/shop/roadmap', { headers: { origin: PUBLIC } })).status,
    ).toBe(401);
  });

  it('makes a calendar address shown once, keeps only its hash, replaces it (C7)', async () => {
    const cy = await person('cy', 'atelier', PLAN);
    const made = await call(cy.cookie, '/v1/projects/atelier/calendar', { locale: 'en' });
    expect(made.status).toBe(201);
    const { url } = (await made.json()) as CalendarResponse;
    expect(url).toMatch(/^https:\/\/console\.test\/v1\/calendars\/[A-Za-z0-9_-]{43}\.ics$/);
    const token = url.split('/').pop()!.replace('.ics', '');
    const kept = JSON.stringify((await db.query('select * from calendars')).rows);
    expect(kept).not.toContain(token);

    const path = new URL(url).pathname;
    const ics = await app.request(path);
    expect(ics.status).toBe(200);
    expect(ics.headers.get('content-type')).toBe('text/calendar; charset=utf-8');
    const text = await ics.text();
    expect(text).toContain('X-WR-CALNAME:atelier · Roadmap');
    expect(text).toContain('SUMMARY:Milestone · Vitrine');
    expect(text).toContain('SUMMARY:Due · Contact');
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(2);

    const after = (await (
      await call(cy.cookie, '/v1/projects/atelier/roadmap')
    ).json()) as RoadmapResponse;
    expect(after.calendar?.createdAt).toBeTruthy();

    // A new address: the old one goes silent.
    const again = (await (
      await call(cy.cookie, '/v1/projects/atelier/calendar', { locale: 'fr' })
    ).json()) as CalendarResponse;
    expect((await app.request(path)).status).toBe(404);
    const fresh = await (await app.request(new URL(again.url).pathname)).text();
    expect(fresh).toContain('SUMMARY:Jalon · Vitrine');
    expect((await app.request('/v1/calendars/nope.ics')).status).toBe(404);
    expect((await app.request(`/v1/calendars/${'a'.repeat(43)}.ics`)).status).toBe(404);
  });
});
