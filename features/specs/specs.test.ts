import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import { PROJECTS_MIGRATIONS } from '@pono/projects';
import {
  createDatabase,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  type Database,
} from '@pono/platform';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import {
  effectOf,
  gateOf,
  pullRequestClosed,
  SPECS_MIGRATIONS,
  specsRoutes,
  titleOf,
  workEnded,
  type SpecsDeps,
  type SpecWork,
} from './index.ts';

describe('the path of a spec (C1)', () => {
  it('allows each answer only at its gate', () => {
    expect(gateOf('proposed', false)).toBe('validate');
    expect(gateOf('to_review', true)).toBe('review');
    expect(gateOf('in_progress', false)).toBeNull();
    expect(gateOf('in_progress', true)).toBe('stuck');
    expect(gateOf('on_staging', true)).toBeNull();
    expect(effectOf('validate', 'yes')).toBe('queue');
    expect(effectOf('validate', 'change')).toBeNull();
    expect(effectOf('review', 'yes')).toBe('merge');
    expect(effectOf('review', 'change')).toBe('continue');
    expect(effectOf('stuck', 'yes')).toBeNull();
    expect(effectOf('stuck', 'change')).toBe('continue');
    expect(effectOf('queued', 'abandon')).toBe('abandon');
    expect(effectOf(null, 'yes')).toBeNull();
    expect(titleOf('Ajoute une page contact. Et un menu.')).toBe('Ajoute une page contact');
  });
});

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';

/** The works, in memory: starting one makes the project busy until the test ends it. */
function fakeWork() {
  const works = new Map<
    string,
    SpecWork & { specId: string; projectBusy: string; branch: string; prompt: string }
  >();
  const busy = new Set<string>();
  const started: { slug: string; branch: string; specId: string; prompt: string }[] = [];
  const tasks: (readonly string[] | undefined)[] = [];
  const merges: number[] = [];
  const briefs: { number: string; request: string; criteria: readonly string[] }[] = [];
  let mergeAnswer: { merged: true } | { merged: false; reason: string } = { merged: true };
  let n = 0;
  const projectOfSlug = new Map<string, string>();
  const make = (specId: string, projectId: string, branch: string, prompt: string) => {
    n += 1;
    const id = `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
    works.set(id, {
      id,
      state: 'running',
      summary: null,
      delivery: null,
      createdAt: new Date(Date.now() + n),
      endedAt: null,
      specId,
      projectBusy: projectId,
      branch,
      prompt,
    });
    busy.add(projectId);
    return { id };
  };
  return {
    started,
    tasks,
    merges,
    briefs,
    works,
    projectOfSlug,
    answerMerge: (answer: typeof mergeAnswer) => (mergeAnswer = answer),
    port: {
      nextBranch: async (_p: string, request: string, taken: readonly string[]) =>
        `${String(taken.length + 1).padStart(3, '0')}-${request.toLowerCase().split(' ')[0]}`,
      agents: async () => ['claude' as const],
      busy: async (projectId: string) => busy.has(projectId),
      start: async (
        _person: unknown,
        slug: string,
        input: { prompt: string },
        spec: { id: string; branch: string; tasks?: readonly string[] },
      ) => {
        tasks.push(spec.tasks);
        started.push({ slug, branch: spec.branch, specId: spec.id, prompt: input.prompt });
        return make(spec.id, projectOfSlug.get(slug)!, spec.branch, input.prompt);
      },
      continue: async (
        _person: unknown,
        workId: string,
        prompt: string,
        spec: { number: string; request: string; criteria: readonly string[] },
      ) => {
        briefs.push(spec);
        // Preparing a work takes seconds in real life (mirror, bundle): a race window.
        await new Promise((resolve) => setTimeout(resolve, 150));
        const before = works.get(workId)!;
        started.push({ slug: 'continue', branch: before.branch, specId: before.specId, prompt });
        return make(before.specId, before.projectBusy, before.branch, prompt);
      },
      merge: async (_p: string, number: number) => {
        merges.push(number);
        return mergeAnswer;
      },
      checks: async () => ({ state: 'success' as const, url: 'https://code.test/checks' }),
      works: async (specId: string) =>
        [...works.values()]
          .filter((w) => w.specId === specId)
          .sort((a, b) => +b.createdAt - +a.createdAt),
    },
    /** The agent ends: optionally its commits became pull request `pr`. */
    end(id: string, pr?: number) {
      const w = works.get(id)!;
      w.state = 'done';
      w.endedAt = new Date();
      w.delivery = pr
        ? { state: 'pushed', prNumber: pr, prUrl: `https://code.test/pr/${pr}` }
        : { state: 'nothing' };
      busy.delete(w.projectBusy);
      return { id, specId: w.specId };
    },
  };
}

describe.skipIf(!adminUrl)('specs on a real Postgres', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  let deps: SpecsDeps;
  const work = fakeWork();

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      PROJECTS_MIGRATIONS,
      SPECS_MIGRATIONS,
    ]);
    deps = { db, work: work.port };
    app = new Hono();
    app.route('/', specsRoutes({ db, deps, publicUrl: PUBLIC }));
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  async function person(login: string, slug: string) {
    const { token, account } = await signIn(
      db,
      { provider: 'fake', subject: login, login, name: null, email: null },
      { adminLogins: [] },
    );
    await db.query("update accounts set terms_version = '2026-12-17' where id = $1", [account.id]);
    const p = await db.query(
      "insert into projects (account_id, slug, name, state) values ($1, $2, $2, 'ready') returning id",
      [account.id, slug],
    );
    await db.query(
      "insert into project_resources (project_id, account_id, step, external_id) values ($1, $2, 'repository', $3)",
      [p.rows[0].id, account.id, `me/${slug}`],
    );
    work.projectOfSlug.set(slug, p.rows[0].id);
    return { cookie: `pono_session=${token}`, account, projectId: p.rows[0].id as string, slug };
  }
  const call = (cookie: string, path: string, body?: unknown, origin = PUBLIC) =>
    app.request(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { cookie, origin, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  type S = {
    id: string;
    state: string;
    gate: string | null;
    number: string;
    branch: string;
    prNumber: number | null;
    failure: string | null;
    lastWork: { id: string } | null;
  };
  const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;

  it('proposes without working, starts on « yes », keeps the decision and its source (C2)', async () => {
    const ana = await person('ana', 'shop');
    const proposed = await json<S>(
      call(ana.cookie, '/v1/projects/shop/specs', {
        request: 'Contact page with a form',
        criteria: ['The form sends'],
      }),
    );
    expect(proposed).toMatchObject({
      state: 'proposed',
      gate: 'validate',
      number: '001',
      branch: '001-contact',
    });
    expect(work.started).toHaveLength(0);
    const yes = await json<S>(
      call(ana.cookie, `/v1/specs/${proposed.id}/decide`, { answer: 'yes' }),
    );
    expect(yes.state).toBe('in_progress');
    expect(work.started.at(-1)).toMatchObject({
      branch: '001-contact',
      specId: proposed.id,
      prompt: 'Contact page with a form',
    });
    const detail = await json<{
      decisions: { gate: string; answer: string; source: string; actor: string }[];
    }>(call(ana.cookie, `/v1/specs/${proposed.id}`));
    expect(detail.decisions).toEqual([
      expect.objectContaining({ gate: 'validate', answer: 'yes', source: 'console', actor: 'ana' }),
    ]);
    expect(
      (await call(ana.cookie, `/v1/specs/${proposed.id}/decide`, { answer: 'yes' })).status,
    ).toBe(409);
  });

  it('launches at once, queues the next, starts it when the first ends, and can put one first (C3, C4)', async () => {
    const ben = await person('ben', 'blog');
    const a = await json<S>(
      call(ben.cookie, '/v1/projects/blog/specs', { request: 'Home page', launch: true }),
    );
    expect(a.state).toBe('in_progress');
    const b = await json<S>(
      call(ben.cookie, '/v1/projects/blog/specs', { request: 'About page', launch: true }),
    );
    const c = await json<S>(
      call(ben.cookie, '/v1/projects/blog/specs', { request: 'Legal pages', launch: true }),
    );
    expect([b.state, c.state]).toEqual(['validated', 'validated']);
    expect(b.gate).toBe('queued');
    await json<S>(call(ben.cookie, `/v1/specs/${c.id}/first`, {}));
    // The first work ends with a pull request: to review; the queue waits for the person's word.
    const startedBefore = work.started.length;
    await workEnded(deps, work.end(a.lastWork!.id, 7));
    expect(work.started.length).toBe(startedBefore);
    // « Yes »: on staging, and the queue moves on to « Legal » (put first).
    await json<S>(call(ben.cookie, `/v1/specs/${a.id}/decide`, { answer: 'yes' }));
    expect(work.started.length).toBe(startedBefore + 1);
    expect(work.started.at(-1)!.branch).toBe(c.branch);
    const list = await json<{ specs: S[] }>(call(ben.cookie, '/v1/projects/blog/specs'));
    const by = (id: string) => list.specs.find((s) => s.id === id)!;
    expect(by(a.id)).toMatchObject({ state: 'on_staging', prNumber: 7 });
    expect(by(c.id).state).toBe('in_progress');
    expect(by(b.id).state).toBe('validated');
  });

  it('review: « change » continues on the branch, « yes » merges, a refused merge keeps its reason (C5)', async () => {
    const cy = await person('cy', 'cafe');
    const s = await json<S>(
      call(cy.cookie, '/v1/projects/cafe/specs', { request: 'Menu page', launch: true }),
    );
    await workEnded(deps, work.end(s.lastWork!.id, 3));
    expect((await call(cy.cookie, `/v1/specs/${s.id}/decide`, { answer: 'change' })).status).toBe(
      400,
    );
    const changed = await json<S>(
      call(cy.cookie, `/v1/specs/${s.id}/decide`, {
        answer: 'change',
        comment: 'Bigger prices please',
      }),
    );
    expect(changed.state).toBe('in_progress');
    expect(work.started.at(-1)).toMatchObject({ branch: s.branch, prompt: 'Bigger prices please' });
    // The agent is told the spec again, not only the follow-up (found in the real run, E8).
    expect(work.briefs.at(-1)).toMatchObject({ number: s.number, request: 'Menu page' });
    // A follow-up without new commits (a check): the pull request is still there, back to review
    // with « yes » available (013b, found in E8).
    await workEnded(deps, work.end(changed.lastWork!.id));
    expect(
      ((await json<S>(call(cy.cookie, `/v1/specs/${s.id}`))) as unknown as { spec: S }).spec,
    ).toMatchObject({ state: 'to_review', gate: 'review', prNumber: 3 });
    const again = await json<S>(
      call(cy.cookie, `/v1/specs/${s.id}/decide`, { answer: 'change', comment: 'Try again' }),
    );
    await workEnded(deps, work.end(again.lastWork!.id, 3));
    work.answerMerge({ merged: false, reason: 'not_mergeable' });
    const refused = await json<S>(call(cy.cookie, `/v1/specs/${s.id}/decide`, { answer: 'yes' }));
    expect(refused).toMatchObject({ state: 'to_review', failure: 'not_mergeable' });
    work.answerMerge({ merged: true });
    const merged = await json<S>(call(cy.cookie, `/v1/specs/${s.id}/decide`, { answer: 'yes' }));
    expect(merged).toMatchObject({ state: 'on_staging', gate: null, failure: null });
    expect(work.merges.slice(-2)).toEqual([3, 3]);
  });

  it('is stuck when the agent ends without any pull request, and « change » restarts it', async () => {
    const dee = await person('dee', 'deli');
    const s = await json<S>(
      call(dee.cookie, '/v1/projects/deli/specs', { request: 'Deli page', launch: true }),
    );
    await workEnded(deps, work.end(s.lastWork!.id));
    const spec = ((await json<S>(call(dee.cookie, `/v1/specs/${s.id}`))) as unknown as { spec: S })
      .spec;
    expect(spec).toMatchObject({ state: 'in_progress', gate: 'stuck' });
    expect((await call(dee.cookie, `/v1/specs/${s.id}/decide`, { answer: 'yes' })).status).toBe(
      409,
    );
    const again = await json<S>(
      call(dee.cookie, `/v1/specs/${s.id}/decide`, { answer: 'change', comment: 'Try again' }),
    );
    expect(again.state).toBe('in_progress');
  });

  it('keeps its tasks, gives them to the agent, and says when the usage limit stopped it (017)', async () => {
    const eve = await person('eve', 'eats');
    const s = await json<S & { tasks: string[] }>(
      call(eve.cookie, '/v1/projects/eats/specs', {
        request: 'Menu page',
        criteria: ['The menu shows'],
        tasks: ['Write the menu', 'Add prices'],
        launch: true,
      }),
    );
    expect(s.tasks).toEqual(['Write the menu', 'Add prices']);
    expect(work.tasks.at(-1)).toEqual(['Write the menu', 'Add prices']);
    const w = work.works.get(s.lastWork!.id)!;
    const until = new Date('2027-01-02T10:00:00Z');
    Object.assign(w, { state: 'waiting_quota', endedAt: new Date(), resetsAt: until });
    const detail = (
      await json<{ spec: S & { quota: { until: string } | null } }>(
        call(eve.cookie, `/v1/specs/${s.id}`),
      )
    ).spec;
    expect(detail.quota).toEqual({ until: until.toISOString() });
    const listed = await json<{ specs: { quota: unknown }[] }>(
      call(eve.cookie, '/v1/projects/eats/specs'),
    );
    expect(listed.specs[0]!.quota).toEqual({ until: until.toISOString() });
    expect(
      (await json<{ works: { resetsAt: string | null }[] }>(call(eve.cookie, `/v1/specs/${s.id}`)))
        .works[0]!.resetsAt,
    ).toBe(until.toISOString());
  });

  it('lets only one of two simultaneous decisions pass (C5, found in the real run)', async () => {
    const gil = await person('gil', 'race');
    const s = await json<S>(
      call(gil.cookie, '/v1/projects/race/specs', { request: 'Race page', launch: true }),
    );
    await workEnded(deps, work.end(s.lastWork!.id, 9));
    const merges = work.merges.length;
    const [change, yes] = await Promise.all([
      call(gil.cookie, `/v1/specs/${s.id}/decide`, { answer: 'change', comment: 'One more thing' }),
      call(gil.cookie, `/v1/specs/${s.id}/decide`, { answer: 'yes' }),
    ]);
    expect([change.status, yes.status].sort()).toEqual([200, 409]);
    const after = (await json<{ spec: S }>(call(gil.cookie, `/v1/specs/${s.id}`))).spec;
    if (change.status === 200) {
      expect(after.state).toBe('in_progress');
      expect(work.merges.length).toBe(merges);
    } else {
      expect(after.state).toBe('on_staging');
    }
    const decided = await db.query(
      "select count(*)::int n from decisions where spec_id = $1 and gate = 'review'",
      [s.id],
    );
    expect(decided.rows[0].n).toBe(1);
  });

  it('follows the code host: merged → on staging, closed → abandoned (C6)', async () => {
    const dee = await person('dee', 'shoe');
    const a = await json<S>(
      call(dee.cookie, '/v1/projects/shoe/specs', { request: 'Shoe list', launch: true }),
    );
    await workEnded(deps, work.end(a.lastWork!.id, 1));
    const b = await json<S>(
      call(dee.cookie, '/v1/projects/shoe/specs', { request: 'Shoe sizes', launch: true }),
    );
    expect(b.state).toBe('validated');
    // Merged on the code host: on staging, and the queue starts the next one.
    await pullRequestClosed(deps, { fullName: 'me/shoe', branch: a.branch, merged: true });
    expect(work.started.at(-1)!.branch).toBe(b.branch);
    const bWork = [...work.works.values()].find((w) => w.specId === b.id)!;
    await workEnded(deps, work.end(bWork.id, 2));
    await pullRequestClosed(deps, { fullName: 'me/shoe', branch: b.branch, merged: false });
    await pullRequestClosed(deps, { fullName: 'me/other', branch: a.branch, merged: false });
    const list = await json<{ specs: S[] }>(call(dee.cookie, '/v1/projects/shoe/specs'));
    expect(list.specs.find((s) => s.id === a.id)!.state).toBe('on_staging');
    expect(list.specs.find((s) => s.id === b.id)!.state).toBe('abandoned');
  });

  it('keeps decisions as given and the journal free of the request text (C7)', async () => {
    await expect(db.query("update decisions set answer = 'abandon'")).rejects.toThrow(
      /append-only/,
    );
    const journal = await db.query("select kind from journal where kind like 'spec.%'");
    expect(journal.rows.map((r) => r.kind)).toEqual(
      expect.arrayContaining([
        'spec.proposed',
        'spec.validated',
        'spec.started',
        'spec.to_review',
        'spec.changes_requested',
        'spec.merge_refused',
        'spec.on_staging',
        'spec.abandoned',
        'spec.moved_first',
      ]),
    );
  });

  it('keeps each account to its own specs (C8)', async () => {
    const eve = await person('eve', 'mine');
    const s = await json<S>(
      call(eve.cookie, '/v1/projects/mine/specs', { request: 'Private page' }),
    );
    const fay = await person('fay', 'theirs');
    expect((await call(fay.cookie, `/v1/specs/${s.id}`)).status).toBe(404);
    expect((await call(fay.cookie, `/v1/specs/${s.id}/decide`, { answer: 'yes' })).status).toBe(
      404,
    );
    expect(
      (await call(fay.cookie, '/v1/projects/mine/specs', { request: 'Sneaky page' })).status,
    ).toBe(404);
    expect((await app.request(`/v1/specs/${s.id}`, { headers: { origin: PUBLIC } })).status).toBe(
      401,
    );
    expect(
      (
        await call(
          eve.cookie,
          '/v1/projects/mine/specs',
          { request: 'Other page' },
          'https://evil.test',
        )
      ).status,
    ).toBe(403);
  });
});
