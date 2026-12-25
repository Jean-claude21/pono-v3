import { Hono } from 'hono';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { LoadResponse, StepLevel } from '@pono/contracts';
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
import { heldOf, pagesOf, repairRequest, rungOf, type Hit } from './domain.ts';
import {
  closeLoads,
  LOAD_MIGRATIONS,
  loadFinding,
  loadRoutes,
  testReleased,
  type LoadDeps,
} from './index.ts';

const hits = (n: number, ms: number, status: number | null = 200): Hit[] =>
  Array.from({ length: n }, () => ({ status, ms }));

describe('what « holds » means (051: C1, C3, C5)', () => {
  it('one error in a hundred at most, and 95 pages in 100 in under two seconds', () => {
    expect(rungOf(10, hits(100, 300))).toMatchObject({ held: true, p95: 300, failed: 0 });
    expect(rungOf(10, [...hits(99, 300), ...hits(1, 300, 500)]).held).toBe(true);
    expect(rungOf(10, [...hits(98, 300), ...hits(2, 300, null)]).held).toBe(false);
    expect(rungOf(10, [...hits(95, 300), ...hits(5, 9000)]).held).toBe(true);
    expect(rungOf(10, [...hits(94, 300), ...hits(6, 9000)])).toMatchObject({ held: false });
    expect(rungOf(10, []).held).toBe(false);
    // The host refuses: counted apart.
    expect(rungOf(10, hits(10, 50, 429))).toMatchObject({ failed: 10, limited: 10 });
  });

  it('says the last number held before the first that is not', () => {
    const rung = (visitors: number, held: boolean) => ({
      ...rungOf(visitors, hits(10, held ? 10 : 9000)),
    });
    expect(heldOf([rung(5, true), rung(10, true), rung(25, false)])).toBe(10);
    expect(heldOf([rung(5, false)])).toBe(0);
    expect(heldOf([])).toBe(0);
  });

  it('follows the links of the home page, on the same site, never a way out or a file', () => {
    const html = `<a class="x" href="/menu">M</a><a href='https://other.test/a'>O</a>
      <a href="/logout">L</a><a href="/api/x">A</a><a href="/carte.pdf">P</a><a href="#top">T</a>
      <a href="mailto:a@b.c">E</a><a href="contact?x=1&amp;y=2">C</a><a href="http://[bad">B</a>
      <a href="/menu">M</a><a href="/a">1</a><a href="/b">2</a><a href="/c">3</a>`;
    expect(pagesOf(html, 'https://shop.test')).toEqual(['/', '/menu', '/contact', '/a', '/b']);
    expect(pagesOf('nothing', 'https://shop.test')).toEqual(['/']);
  });

  it('writes the repair with the figures, in the language of the person', () => {
    const run = {
      wanted: 25,
      held: 10,
      pages: ['/', '/menu'],
      rungs: [rungOf(25, hits(50, 3200))],
    };
    expect(repairRequest(run, 'fr')).toMatchObject({ title: 'Tenir 25 visiteurs en même temps' });
    expect(repairRequest(run, 'fr').request).toContain('en moins de 3,2 s, 0 % d’erreurs');
    expect(repairRequest(run, 'en').request).toContain('holds 10 visitors at once, 25 are needed');
  });
});

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';

describe.skipIf(!adminUrl)('trials of the test release, on a real Postgres (051)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  let deps: LoadDeps;
  /** A site in memory: how many at once it holds, on a clock of its own. */
  const site = { holds: 1000, status: 500, up: true, inside: 0, opened: [] as string[] };
  let clock = 0;
  let address: string | null = 'https://test.shop.test';
  let level: StepLevel = 'off';
  const proposed: { slug: string; title: string }[] = [];
  let hold: Promise<void> | null = null;

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      PROJECTS_MIGRATIONS,
      SPECS_MIGRATIONS,
      LOAD_MIGRATIONS,
    ]);
    deps = {
      db,
      address: async () => address,
      level: async () => level,
      open: async (url) => {
        site.opened.push(url);
        site.inside += 1;
        const crowded = site.inside > site.holds;
        await new Promise((r) => setImmediate(r));
        await hold;
        site.inside -= 1;
        clock += 15;
        if (!site.up) throw new Error('no answer');
        if (url.endsWith('/broken')) return { status: 404, text: async () => '' };
        return {
          status: crowded ? site.status : 200,
          text: async () => '<a href="/menu">Menu</a><a href="/broken">B</a>',
        };
      },
      propose: async (person, slug, input) => {
        proposed.push({ slug, title: input.title });
        const { rows } = await db.query<{ id: string }>(
          `insert into specs (project_id, account_id, number, branch, title, request, agent, state, position)
           select id, account_id, '002', '002-x', $2, 'x', 'claude', 'proposed', 1 from projects
           where slug = $1 returning id`,
          [slug, input.title],
        );
        return { id: rows[0]!.id };
      },
      now: () => clock,
      pause: async () => undefined,
    };
    app = new Hono();
    app.route('/', loadRoutes({ deps, publicUrl: PUBLIC }));
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });
  beforeEach(() => {
    Object.assign(site, { holds: 1000, status: 500, up: true });
    site.opened.length = 0;
    address = 'https://test.shop.test';
    level = 'off';
    proposed.length = 0;
    hold = null;
  });

  async function person(login: string) {
    const { token, account } = await signIn(
      db,
      { provider: 'fake', subject: login, login, name: null, email: null },
      { adminLogins: [] },
    );
    await db.query("update accounts set terms_version = '2026-12-17' where id = $1", [account.id]);
    const slug = `${login}-shop`;
    const { rows } = await db.query<{ id: string }>(
      "insert into projects (account_id, slug, name, state) values ($1, $2, $2, 'ready') returning id",
      [account.id, slug],
    );
    const path = `/v1/projects/${slug}/load`;
    const send = (method: string, at: string, body?: unknown, origin = PUBLIC) =>
      app.request(at, {
        method,
        headers: { cookie: `pono_session=${token}`, origin, 'content-type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    const read = async (res: Response | Promise<Response>) =>
      (await (await res).json()) as LoadResponse;
    return {
      at: { projectId: rows[0]!.id, accountId: account.id },
      path,
      send,
      start: (at = path) => send('POST', at),
      /** The answer that comes at the end of the trial going on. */
      end: async () => (await read(send('GET', `${path}?wait=1`))).runs,
      read: () => read(send('GET', path)),
    };
  }

  it('opens the test release only, more and more visitors, and says how many it holds (C1, C2, C3)', async () => {
    const ana = await person('ana');
    expect(await ana.read()).toEqual({ ready: true, visitors: 25, runs: [] });
    site.holds = 30;
    const started = await ana.start();
    expect(started.status).toBe(202);
    expect(((await started.json()) as LoadResponse).runs[0]).toMatchObject({ state: 'running' });
    const [run] = await ana.end();
    expect(run).toMatchObject({
      state: 'done',
      source: 'person',
      wanted: 25,
      held: 25,
      pages: ['/', '/menu'],
      spec: null,
    });
    // The first number not held ends it: a hundred visitors never came.
    expect(run!.rungs.map((r) => [r.visitors, r.held])).toEqual([
      [5, true],
      [10, true],
      [25, true],
      [50, false],
    ]);
    expect(new Set(site.opened.map((u) => new URL(u).origin))).toEqual(
      new Set(['https://test.shop.test']),
    );
    const journal = await db.query("select data from journal where kind = 'load.done'");
    expect(journal.rows[0].data).toEqual({ held: 25, wanted: 25 });
  });

  it('is refused without a test release, and says when it does not answer (C2)', async () => {
    const bea = await person('bea');
    address = null;
    expect((await bea.read()).ready).toBe(false);
    const res = await bea.start();
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: { code: 'load_no_release' } });
    expect((await bea.read()).runs).toEqual([]);
    address = 'https://test.shop.test';
    site.up = false;
    await bea.start();
    expect((await bea.end())[0]).toMatchObject({ state: 'failed', failure: 'load_no_answer' });
  });

  it('keeps the number wanted, among those tried', async () => {
    const cid = await person('cid');
    const set = await cid.send('PUT', cid.path, { visitors: 50 });
    expect(((await set.json()) as LoadResponse).visitors).toBe(50);
    for (const wrong of [{ visitors: 7 }, { visitors: 1000 }, {}, null, []])
      expect((await cid.send('PUT', cid.path, wrong)).status, JSON.stringify(wrong)).toBe(400);
    expect((await cid.read()).visitors).toBe(50);
  });

  it('off waits for the person; warn tries each test release; block proposes the repair once (C4)', async () => {
    const dan = await person('dan');
    site.holds = 8;
    await testReleased(deps, dan.at);
    expect(await dan.end()).toEqual([]);
    level = 'warn';
    await testReleased(deps, dan.at);
    expect((await dan.end())[0]).toMatchObject({ source: 'release', held: 5, spec: null });
    expect(proposed).toEqual([]);
    level = 'block';
    await testReleased(deps, dan.at);
    const first = (await dan.end())[0]!;
    expect(proposed).toEqual([{ slug: 'dan-shop', title: 'Tenir 25 visiteurs en même temps' }]);
    expect(first.spec).toBeTruthy();
    // The same repair is still open: no second one.
    await testReleased(deps, dan.at);
    expect((await dan.end())[0]!.spec).toBe(first.spec);
    expect(proposed).toHaveLength(1);
    // Held: nothing to repair.
    site.holds = 1000;
    await testReleased(deps, dan.at);
    expect((await dan.end())[0]).toMatchObject({ held: 100, spec: null });
  });

  it('the host refuses by itself: said, and no code is asked for (C5)', async () => {
    const eve = await person('eve');
    level = 'block';
    Object.assign(site, { holds: 8, status: 429 });
    await eve.start();
    const [run] = await eve.end();
    expect(run!.held).toBe(5);
    expect(run!.rungs.at(-1)!.limited).toBeGreaterThan(0);
    expect(proposed).toEqual([]);
  });

  it('one per project, two in all; nothing stays going after a restart (C6)', async () => {
    const [fay, gus, hal] = [await person('fay'), await person('gus'), await person('hal')];
    let free = () => {};
    hold = new Promise((r) => (free = r));
    const twice = await Promise.all([fay.start(), fay.start()]);
    expect(twice.map((r) => r.status).sort()).toEqual([202, 409]);
    expect((await gus.start()).status).toBe(202);
    const third = await hal.start();
    expect(await third.json()).toEqual({ error: { code: 'load_busy' } });
    // A new test release meanwhile changes nothing and breaks nothing.
    level = 'warn';
    await testReleased(deps, fay.at);
    free();
    hold = null;
    await Promise.all([fay.end(), gus.end()]);
    expect((await fay.read()).runs).toHaveLength(1);
    await db.query(
      "insert into load_runs (project_id, account_id, source, wanted) values ($1, $2, 'person', 25)",
      [hal.at.projectId, hal.at.accountId],
    );
    expect(await closeLoads(deps)).toBe(1);
    expect((await hal.read()).runs[0]).toMatchObject({ failure: 'load_interrupted' });
  });

  it('tells the release for everyone what was not held, unless the step is off (C8)', async () => {
    const ivy = await person('ivy');
    site.holds = 8;
    await ivy.start();
    await ivy.end();
    expect(await loadFinding(deps, ivy.at.projectId)).toBeNull();
    level = 'warn';
    expect(await loadFinding(deps, ivy.at.projectId)).toEqual({ held: 5, wanted: 25 });
  });

  it('nobody else reads or starts one (C9)', async () => {
    const jan = await person('jan');
    const kim = await person('kim');
    await jan.start();
    await jan.end();
    expect((await kim.send('GET', jan.path)).status).toBe(404);
    expect((await kim.start(jan.path)).status).toBe(404);
    expect((await kim.send('PUT', jan.path, { visitors: 10 })).status).toBe(404);
    expect((await jan.send('POST', jan.path, undefined, 'https://evil.test')).status).toBe(403);
    expect((await app.request(jan.path)).status).toBe(401);
    const seen = await withAccount(db, kim.at.accountId, async (c) => {
      await c.query(`set local role ${test.restrictedRole}`);
      return c.query('select 1 from load_runs');
    });
    expect(seen.rowCount).toBe(0);
  });
});
