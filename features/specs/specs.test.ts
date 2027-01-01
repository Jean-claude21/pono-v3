import { Hono } from 'hono';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { CodingAgent, SpecPass, SpecStep, StepFinding, StepLevel } from '@pono/contracts';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import { PROJECTS_MIGRATIONS } from '@pono/projects';
import {
  createDatabase,
  withSystem,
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
  remarkReceived,
  requestsAnswered,
  pump,
  SPECS_MIGRATIONS,
  specsRoutes,
  titleOf,
  checksFailed,
  checksPassed,
  ciPrompt,
  verdictGiven,
  stepAnswered,
  proposeSpec,
  reviewGiven,
  nextRequest,
  workEnded,
  resumeQueues,
  resumeLimited,
  replanSpecs,
  wakeSpecs,
  resumeHour,
  freeAgent,
  MAX_RESUMES,
  type AgentLimit,
  type ReviewAnswer,
  type SpecsDeps,
  type SpecWork,
  type SpecsSteps,
} from './index.ts';

describe('the path of a spec (C1)', () => {
  it('allows each answer only at its gate', () => {
    expect(gateOf('proposed', false)).toBe('validate');
    expect(gateOf('to_review', true)).toBe('review');
    expect(gateOf('in_progress', false)).toBeNull();
    expect(gateOf('in_progress', true)).toBe('stuck');
    expect(gateOf('on_staging', true)).toBeNull();
    expect(effectOf('validate', 'yes')).toBe('queue');
    expect(effectOf('validate', 'change')).toBe('amend');
    expect(effectOf('review', 'yes')).toBe('merge');
    expect(effectOf('review', 'change')).toBe('continue');
    expect(effectOf('stuck', 'yes')).toBeNull();
    expect(effectOf('stuck', 'change')).toBe('continue');
    expect(effectOf('queued', 'abandon')).toBe('abandon');
    expect(effectOf(null, 'yes')).toBeNull();
    expect(titleOf('Ajoute une page contact. Et un menu.')).toBe('Ajoute une page contact');
  });
});

describe('starting again after a usage limit (037)', () => {
  it('waits for the full hour after the limit, with a minute of margin', () => {
    const now = new Date('2026-12-22T01:20:00Z');
    const at = (iso: string) => resumeHour(new Date(iso), now).toISOString();
    expect(at('2026-12-22T05:34:00Z')).toBe('2026-12-22T06:00:00.000Z');
    expect(at('2026-12-22T06:00:00Z')).toBe('2026-12-22T07:00:00.000Z');
    // A date already past: the next hour, never at once in a loop.
    expect(at('2026-12-21T05:00:00Z')).toBe('2026-12-22T02:00:00.000Z');
  });

  it('prefers the spec’s agent when it is free, else another, else none', () => {
    const until = new Date();
    expect(freeAgent([{ agent: 'claude', until: null }], 'claude')).toBe('claude');
    expect(
      freeAgent(
        [
          { agent: 'claude', until },
          { agent: 'codex', until: null },
        ],
        'claude',
      ),
    ).toBe('codex');
    expect(freeAgent([{ agent: 'claude', until }], 'claude')).toBeNull();
    expect(freeAgent([], 'codex')).toBeNull();
  });
});

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';

/** The works, in memory: starting one makes the project busy until the test ends it. */
function fakeWork() {
  const works = new Map<
    string,
    SpecWork & { specId: string; projectBusy: string; branch: string }
  >();
  const busy = new Set<string>();
  const started: { slug: string; branch: string; specId: string; prompt: string }[] = [];
  const tasks: (readonly string[] | undefined)[] = [];
  const merges: number[] = [];
  const briefs: { number: string; request: string; criteria: readonly string[] }[] = [];
  let mergeAnswer: { merged: true } | { merged: false; reason: string } = { merged: true };
  let n = 0;
  let lastAt = 0;
  const projectOfSlug = new Map<string, string>();
  const make = (
    specId: string,
    projectId: string,
    branch: string,
    prompt: string,
    agent: CodingAgent = 'claude',
  ) => {
    n += 1;
    const id = `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
    works.set(id, {
      id,
      agent,
      state: 'running',
      summary: null,
      delivery: null,
      // Real time, and strictly increasing: works are ordered, a verdict made after one is newer.
      createdAt: new Date((lastAt = Math.max(Date.now(), lastAt + 1))),
      endedAt: null,
      specId,
      projectBusy: projectId,
      branch,
      prompt,
    });
    busy.add(projectId);
    return { id };
  };
  const verifies: { specId: string; criteria: readonly string[]; workId: string }[] = [];
  /** The next starts fail with these (a full database host, a failed sandbox). */
  const failStarts: { code: string }[] = [];
  const reviews: {
    specId: string;
    verdict: string | null;
    words: string[];
    open: string[];
    propose: boolean;
    workId: string;
  }[] = [];
  const released: string[] = [];
  /** The sessions of the checks (050), and what the package manager says to the next ones. */
  const sessions: { specId: string; step: string; prompt: string; workId: string }[] = [];
  const checks = {
    cannot: false,
    dependencies: '[]' as string | null,
    corrections: 2,
    /** What the code host says of the pull request (057). */
    host: 'success' as 'pending' | 'success' | 'failure' | 'none',
  };
  const continued: { workId: string; agent?: string }[] = [];
  /** Each connected agent and when its limit lifts (037). */
  const limits: AgentLimit[] = [{ agent: 'claude', until: null }];
  const linked: AgentLimit['agent'][] = ['claude'];
  return {
    continued,
    limits,
    linked,
    released,
    sessions,
    checks,
    failStarts,
    reviews,
    started,
    tasks,
    verifies,
    busy,
    merges,
    briefs,
    works,
    projectOfSlug,
    answerMerge: (answer: typeof mergeAnswer) => (mergeAnswer = answer),
    port: {
      nextBranch: async (_p: string, request: string, taken: readonly string[]) =>
        `${String(taken.length + 1).padStart(3, '0')}-${request.toLowerCase().split(' ')[0]}`,
      agents: async () => linked,
      limits: async () => limits,
      busy: async (projectId: string) => busy.has(projectId),
      start: async (
        _person: unknown,
        slug: string,
        input: { prompt: string },
        spec: { id: string; branch: string; tasks?: readonly string[] },
      ) => {
        if (failStarts.length) throw failStarts.shift();
        tasks.push(spec.tasks);
        started.push({ slug, branch: spec.branch, specId: spec.id, prompt: input.prompt });
        return make(spec.id, projectOfSlug.get(slug)!, spec.branch, input.prompt);
      },
      continue: async (
        _person: unknown,
        workId: string,
        prompt: string,
        spec: { number: string; request: string; criteria: readonly string[] },
        agent?: CodingAgent,
      ) => {
        briefs.push(spec);
        if (failStarts.length) throw failStarts.shift();
        continued.push({ workId, ...(agent ? { agent } : {}) });
        // Preparing a work takes seconds in real life (mirror, bundle): a race window.
        await new Promise((resolve) => setTimeout(resolve, 150));
        const before = works.get(workId)!;
        started.push({ slug: 'continue', branch: before.branch, specId: before.specId, prompt });
        return make(
          before.specId,
          before.projectBusy,
          before.branch,
          prompt,
          agent ?? before.agent,
        );
      },
      merge: async (_p: string, number: number) => {
        merges.push(number);
        return mergeAnswer;
      },
      release: async (_p: string, branch: string) => {
        released.push(branch);
        throw new Error('the host may fail: the decision still stands');
      },
      checks: async () => ({ state: checks.host, url: 'https://code.test/checks' }),
      files: async () => ({
        files: [{ path: 'src/a.ts', state: 'changed' as const, added: 2, removed: 1, patch: '@@' }],
        more: false,
      }),
      verify: async (
        _person: unknown,
        input: { slug: string; specId: string; criteria: readonly string[] },
      ) => {
        const workId = `00000000-0000-4000-9000-${String(verifies.length + 1).padStart(12, '0')}`;
        verifies.push({ specId: input.specId, criteria: input.criteria, workId });
        return { workId };
      },
      step: async (
        _person: unknown,
        input: Parameters<NonNullable<SpecsDeps['work']['step']>>[1],
      ) => {
        if (checks.cannot) return null;
        const workId = `00000000-0000-4000-b000-${String(sessions.length + 1).padStart(12, '0')}`;
        const { dependencies } = checks;
        const prompt = input.prompt({ files: [], more: false, dependencies, project: null });
        sessions.push({ specId: input.specId, step: input.step, prompt, workId });
        return { workId, dependencies };
      },
      corrections: async () => checks.corrections,
      review: async (
        _person: unknown,
        input: {
          slug: string;
          specId: string;
          verdict: string | null;
          words: string[];
          open: string[];
          propose: boolean;
        },
      ) => {
        const workId = `00000000-0000-4000-a000-${String(reviews.length + 1).padStart(12, '0')}`;
        reviews.push({
          specId: input.specId,
          verdict: input.verdict,
          words: input.words,
          open: input.open,
          propose: input.propose,
          workId,
        });
        return { workId };
      },
      works: async (specId: string) =>
        [...works.values()]
          .filter((w) => w.specId === specId)
          .sort((a, b) => +b.createdAt - +a.createdAt),
    },
    /** The agent is cut by its usage limit, with or without commits already in a pull request. */
    limit(id: string, until: Date | null, pr?: number) {
      const w = works.get(id)!;
      Object.assign(w, {
        state: 'waiting_quota',
        endedAt: new Date(),
        resetsAt: until,
        delivery: pr
          ? {
              state: 'pushed',
              prNumber: pr,
              prUrl: `https://code.test/pr/${pr}`,
            }
          : { state: 'nothing' },
      });
      busy.delete(w.projectBusy);
      return { id, specId: w.specId };
    },
    cut(id: string, failure: string, agent = works.get(id)!.agent) {
      Object.assign(works.get(id)!, { state: 'failed', failure, agent });
    },
    /** The agent ends: optionally its commits became pull request `pr`. */
    end(id: string, pr?: number, criteria?: string[]) {
      const w = works.get(id)!;
      w.state = 'done';
      w.endedAt = new Date();
      w.delivery = pr
        ? {
            state: 'pushed',
            prNumber: pr,
            prUrl: `https://code.test/pr/${pr}`,
            ...(criteria ? { criteria } : {}),
          }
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
  const waitingCalls: string[] = [];
  const wakes: Date[] = [];

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      PROJECTS_MIGRATIONS,
      SPECS_MIGRATIONS,
    ]);
    deps = {
      db,
      work: work.port,
      wakeAt: (at) => void wakes.push(at),
    };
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
    await db.query("update accounts set terms_version = '2026-12-29' where id = $1", [account.id]);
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
    request: string;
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

  it('a queue stopped by a failed start goes on once Pono starts again (024d)', async () => {
    const fay = await person('fay', 'farm');
    work.failStarts.push({ code: 'database_branches_full' });
    const s = await json<S>(
      call(fay.cookie, '/v1/projects/farm/specs', { request: 'Farm page', launch: true }),
    );
    expect(s).toMatchObject({ state: 'validated', failure: 'database_branches_full' });
    expect(await resumeQueues(deps)).toBeGreaterThanOrEqual(1);
    const spec = ((await json<S>(call(fay.cookie, `/v1/specs/${s.id}`))) as unknown as { spec: S })
      .spec;
    expect(spec).toMatchObject({ state: 'in_progress', failure: null });
    expect(work.started.at(-1)!.branch).toBe(s.branch);
    await workEnded(deps, work.end(spec.lastWork!.id));
  });

  it('validate: « change » starts the spec with the remark in its request (038b)', async () => {
    const eli = await person('eli', 'shop-eli');
    const s = await json<S>(
      call(eli.cookie, '/v1/projects/shop-eli/specs', { request: 'Order page', launch: false }),
    );
    expect(s.state).toBe('proposed');
    expect((await call(eli.cookie, `/v1/specs/${s.id}/decide`, { answer: 'change' })).status).toBe(
      400,
    );
    const amended = await json<S>(
      call(eli.cookie, `/v1/specs/${s.id}/decide`, { answer: 'change', comment: 'With a filter' }),
    );
    expect(amended.state).toBe('in_progress');
    expect(amended.request).toBe('Order page\n\nWith a filter');
    expect(work.started.at(-1)!.prompt).toContain('With a filter');
    await workEnded(deps, work.end(amended.lastWork!.id));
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
    // A refused merge keeps the branch, and its database.
    expect(work.released).not.toContain(s.branch);
    work.answerMerge({ merged: true });
    const merged = await json<S>(call(cy.cookie, `/v1/specs/${s.id}/decide`, { answer: 'yes' }));
    expect(merged).toMatchObject({ state: 'on_staging', gate: null, failure: null });
    expect(work.merges.slice(-2)).toEqual([3, 3]);
    // Merged by Pono: the branch's database goes at once, even if the host fails (024d).
    expect(work.released).toContain(s.branch);
    const gone = await json<S>(
      call(cy.cookie, '/v1/projects/cafe/specs', { request: 'Gone page' }),
    );
    expect(
      (await json<S>(call(cy.cookie, `/v1/specs/${gone.id}/decide`, { answer: 'abandon' }))).state,
    ).toBe('abandoned');
    expect(work.released).toContain(gone.branch);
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

  it('says why the agent stopped when its provider refused it (072)', async () => {
    const una = await person('una', 'unas');
    const s = await json<S>(
      call(una.cookie, '/v1/projects/unas/specs', { request: 'Una page', launch: true }),
    );
    const ended = work.end(s.lastWork!.id);
    work.cut(s.lastWork!.id, 'agent_token_rejected');
    await workEnded(deps, ended);
    expect(await json(call(una.cookie, `/v1/specs/${s.id}`))).toMatchObject({
      spec: { gate: 'stuck', lastWork: { state: 'failed', failure: 'agent_token_rejected' } },
    });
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
    const until = new Date('2099-01-02T10:00:00Z');
    Object.assign(w, { state: 'waiting_quota', endedAt: new Date(), resetsAt: until });
    const detail = (
      await json<{ spec: S & { quota: { until: string } | null } }>(
        call(eve.cookie, `/v1/specs/${s.id}`),
      )
    ).spec;
    expect(detail.quota).toEqual({ until: until.toISOString(), resumesAt: null });
    const listed = await json<{ specs: { quota: unknown }[] }>(
      call(eve.cookie, '/v1/projects/eats/specs'),
    );
    expect(listed.specs[0]!.quota).toEqual({ until: until.toISOString(), resumesAt: null });
    expect(
      (await json<{ works: { resetsAt: string | null }[] }>(call(eve.cookie, `/v1/specs/${s.id}`)))
        .works[0]!.resetsAt,
    ).toBe(until.toISOString());
  });

  it('judges the criteria the agent wrote when the person gave none (062: C2)', async () => {
    const eva = await person('eva', 'notebook');
    const ask = (body: object) =>
      json<S>(call(eva.cookie, '/v1/projects/notebook/specs', { launch: true, ...body }));
    const plain = await ask({ request: 'A notebook of ideas' });
    await workEnded(deps, work.end(plain.lastWork!.id, 61, ['An idea shows on top']));
    expect(work.verifies.at(-1)).toMatchObject({
      specId: plain.id,
      criteria: ['An idea shows on top'],
    });
    const read = await json<{ spec: { criteria: string[] } }>(
      call(eva.cookie, `/v1/specs/${plain.id}`),
    );
    expect(read.spec.criteria).toEqual(['An idea shows on top']);
    // The person's own criteria are never replaced.
    const own = await ask({ request: 'Another page', criteria: ['Mine only'], independent: true });
    if (own.lastWork) {
      await workEnded(deps, work.end(own.lastWork.id, 62, ['Something else']));
      expect(work.verifies.at(-1)).toMatchObject({ specId: own.id, criteria: ['Mine only'] });
    }
  });

  it('verifies a delivered spec separately, keeps the verdict, and hides a stale one (018: C5 to C7)', async () => {
    const fay = await person('fay', 'flowers');
    const s = await json<S>(
      call(fay.cookie, '/v1/projects/flowers/specs', {
        request: 'Bouquet page',
        criteria: ['Bouquets show with prices', 'It reads on a phone'],
        launch: true,
      }),
    );
    // « À décider » (027, C2, C3): the person launched it herself, nothing; delivered, the e-mail
    // waits for the verdict to say it.
    const waits: string[] = [];
    deps.onWaiting = async (event) => {
      waits.push(event.specId);
    };
    await workEnded(deps, work.end(s.lastWork!.id, 11));
    expect(waits).toEqual([]);
    const v = work.verifies.at(-1)!;
    expect(v).toMatchObject({
      specId: s.id,
      criteria: ['Bouquets show with prices', 'It reads on a phone'],
    });
    type V = { verdict: { state: string; items: { verdict: string }[] } | null; state: string };
    const running = (await json<{ spec: V }>(call(fay.cookie, `/v1/specs/${s.id}`))).spec;
    expect(running).toMatchObject({ state: 'to_review', verdict: { state: 'running', items: [] } });
    await verdictGiven(deps, {
      workId: v.workId,
      specId: s.id,
      items: [
        { criterion: 1, verdict: 'pass', reason: 'Six bouquets with prices.' },
        { criterion: 2, verdict: 'fail', reason: 'The grid overflows at 390 px.' },
      ],
    });
    expect(waits).toEqual([s.id]);
    // A spec the review proposes wakes the person; one she proposes does not.
    await proposeSpec(
      deps,
      { id: fay.account.id, login: 'fay' },
      'flowers',
      { request: 'Gift cards' },
      'console',
    );
    expect(waits).toHaveLength(1);
    const next = await proposeSpec(
      deps,
      { id: fay.account.id, login: 'fay' },
      'flowers',
      { request: 'Opening hours' },
      'review',
    );
    expect(waits).toEqual([s.id, next.id]);
    delete deps.onWaiting;
    const done = (await json<{ spec: V }>(call(fay.cookie, `/v1/specs/${s.id}`))).spec;
    expect(done.verdict).toMatchObject({ state: 'done' });
    expect(done.verdict!.items.map((i) => i.verdict)).toEqual(['pass', 'fail']);
    // The person can still say yes: the verdict is an opinion.
    expect(done.state).toBe('to_review');
    const journal = await db.query(
      "select data from journal where kind = 'spec.verified' and account_id = $1",
      [fay.account.id],
    );
    expect(journal.rows[0].data).toMatchObject({ pass: 1, fail: 1, unclear: 0, readable: true });
    expect(JSON.stringify(journal.rows[0].data)).not.toContain('overflows');
    // A new work on the spec: the old verdict says nothing of the code as it is now.
    await json(
      call(fay.cookie, `/v1/specs/${s.id}/decide`, { answer: 'change', comment: 'Fix the grid' }),
    );
    const after = (
      await json<{ spec: V & { lastWork: { id: string } } }>(call(fay.cookie, `/v1/specs/${s.id}`))
    ).spec;
    expect(after.verdict).toBeNull();
    // That work changed nothing: the verdict on the code as it is comes back.
    await workEnded(deps, work.end(after.lastWork.id));
    const unchanged = (await json<{ spec: V }>(call(fay.cookie, `/v1/specs/${s.id}`))).spec;
    expect(unchanged).toMatchObject({ state: 'to_review', verdict: { state: 'done' } });
  });

  it('gives a spec to a linked agent when its own is no longer linked (025)', async () => {
    const kai = await person('kai', 'kiosk');
    const s = await json<S>(
      call(kai.cookie, '/v1/projects/kiosk/specs', { request: 'Kiosk page' }),
    );
    // Proposed for an agent whose subscription ended: only the other is linked now.
    const lose = () => db.query("update specs set agent = 'codex' where id = $1", [s.id]);
    await lose();
    const read = async () =>
      (await json<{ spec: S & { agent: string } }>(call(kai.cookie, `/v1/specs/${s.id}`))).spec;
    await call(kai.cookie, `/v1/specs/${s.id}/decide`, { answer: 'yes' });
    expect(await read()).toMatchObject({ state: 'in_progress', agent: 'claude' });
    await workEnded(deps, work.end((await read()).lastWork!.id, 31));
    await lose();
    await call(kai.cookie, `/v1/specs/${s.id}/decide`, { answer: 'change', comment: 'Bigger' });
    expect(await read()).toMatchObject({ state: 'in_progress', agent: 'claude' });
  });

  it('a red CI makes the agent resume, at most as the method says, then says so (018: C8)', async () => {
    const gus = await person('gus', 'garage');
    const s = await json<S>(
      call(gus.cookie, '/v1/projects/garage/specs', { request: 'Garage page', launch: true }),
    );
    await workEnded(deps, work.end(s.lastWork!.id, 21));
    const red = { fullName: 'me/garage', branch: s.branch, failed: ['checks'], retries: 1 };
    const before = work.started.length;
    await checksFailed(deps, red);
    expect(work.started.length).toBe(before + 1);
    expect(work.started.at(-1)!.prompt).toBe(ciPrompt(['checks']));
    const again = (await json<{ spec: S }>(call(gus.cookie, `/v1/specs/${s.id}`))).spec;
    expect(again.state).toBe('in_progress');
    await workEnded(deps, work.end(again.lastWork!.id, 21));
    // Second red CI: no retry left, the spec says the CI is still red and keeps « yes » open.
    await checksFailed(deps, red);
    expect(work.started.length).toBe(before + 1);
    const last = (await json<{ spec: S }>(call(gus.cookie, `/v1/specs/${s.id}`))).spec;
    expect(last).toMatchObject({ state: 'to_review', failure: 'ci_red', gate: 'review' });
    // A red CI on a branch Pono does not know changes nothing.
    await checksFailed(deps, { ...red, branch: '999-unknown' });
  });

  describe('the checks between the build and the person (050)', () => {
    const levels = { tests: 'block', look: 'block', safety: 'block', second: 'off' } as Record<
      string,
      StepLevel
    >;
    const parse = (text: string): StepFinding[] | null => {
      try {
        return JSON.parse(text) as StepFinding[];
      } catch {
        return null;
      }
    };
    const steps: SpecsSteps = {
      levels: async () => ({ ...levels }),
      sessions: [
        { id: 'safety', dependencies: true, project: false },
        { id: 'second', dependencies: false, project: true },
      ],
      prompt: (step, spec) =>
        `${step} of ${spec.title}${spec.words.length ? ` knowing ${spec.words.join()}` : ''}`,
      known: ({ dependencies }) => (dependencies === null ? null : parse(dependencies)),
      read: parse,
      together: (known, said) => [...known, ...said],
      redGoesBack: async (_p, failed) => levels.tests === 'block' || !failed.includes('tests'),
      correction: ({ checks, criteria, broken, findings, words }) =>
        JSON.stringify({
          checks,
          criteria,
          findings: findings.map((f) => f.title),
          ...(broken.length ? { broken } : {}),
          ...(words.length ? { words } : {}),
        }),
    };
    const grave = { severity: 'high', title: 'Leak', file: 'a.ts', why: 'Anyone reads.' } as const;
    const minor = { severity: 'low', title: 'Header', file: null, why: 'Minor.' } as const;
    const told: string[] = [];
    beforeEach(() => {
      Object.assign(levels, { tests: 'block', look: 'block', safety: 'block', second: 'off' });
      Object.assign(work.checks, { cannot: false, dependencies: '[]', corrections: 2 });
      told.length = 0;
      deps.steps = steps;
      deps.onWaiting = async ({ specId }) => void told.push(specId);
    });
    afterAll(() => {
      delete deps.steps;
      delete deps.onWaiting;
    });

    type Full = S & { steps: SpecStep[]; passes: SpecPass[]; verdict: { state: string } | null };
    let n = 0;
    /** A spec just delivered: its first check runs. */
    async function delivered(pr = 50) {
      n += 1;
      const who = await person(`check${n}`, `checked${n}`);
      const s = await json<S>(
        call(who.cookie, `/v1/projects/checked${n}/specs`, {
          request: 'Orders page',
          criteria: ['Orders show', 'It reads on a phone'],
          launch: true,
        }),
      );
      const read = async () =>
        (await json<{ spec: Full }>(call(who.cookie, `/v1/specs/${s.id}`))).spec;
      const verdict = (second: 'pass' | 'fail' | 'unclear', broken: string[] = []) =>
        verdictGiven(deps, {
          broken,
          workId: work.verifies.at(-1)!.workId,
          specId: s.id,
          items: [
            { criterion: 1, verdict: 'pass', reason: 'Yes.' },
            { criterion: 2, verdict: second, reason: 'The table is cut.' },
          ],
        });
      const answer = (text: string | null, step = 'safety') =>
        stepAnswered(deps, {
          workId: work.sessions.at(-1)!.workId,
          specId: s.id,
          step,
          text,
        });
      await workEnded(deps, work.end(s.lastWork!.id, pr));
      return { ...who, id: s.id, branch: s.branch, read, verdict, answer };
    }
    const runs = (id: string) => work.sessions.filter((s) => s.specId === id).length;
    const last = () => JSON.parse(work.started.at(-1)!.prompt) as Record<string, unknown>;

    it('runs them one after the other, then sends every failure back at once (C4, C6)', async () => {
      const s = await delivered();
      expect(runs(s.id)).toBe(0);
      const before = work.started.length;
      await s.verdict('fail');
      expect(runs(s.id)).toBe(1);
      expect(work.sessions.at(-1)!.prompt).toBe('safety of Orders page');
      expect((await s.read()).steps).toMatchObject([{ id: 'safety', state: 'running' }]);
      // Red checks come meanwhile: they wait for the end of the sessions.
      await checksFailed(deps, {
        fullName: `me/${s.slug}`,
        branch: s.branch,
        failed: ['checks'],
        retries: 2,
      });
      expect(work.started.length).toBe(before);
      await s.answer(JSON.stringify([grave, minor]));
      expect(work.started.length).toBe(before + 1);
      expect(last()).toEqual({
        checks: ['checks'],
        criteria: [{ text: 'It reads on a phone', reason: 'The table is cut.', unclear: false }],
        findings: ['Leak'],
      });
      expect(await s.read()).toMatchObject({ state: 'in_progress', steps: [], verdict: null });
      expect(told).toEqual([]);
      const journal = await db.query(
        "select data from journal where kind = 'spec.ci_retry' and account_id = $1",
        [s.account.id],
      );
      expect(journal.rows[0].data).toMatchObject({ retry: 1, of: 2, steps: ['look', 'safety'] });
      // Corrected: all of it runs again, passes, and the person is told once.
      const again = (await s.read()).lastWork!.id;
      await workEnded(deps, work.end(again, 50));
      await s.verdict('pass');
      await s.answer('[]');
      const end = await s.read();
      expect(end).toMatchObject({ state: 'to_review', gate: 'review', failure: null });
      expect(end.steps).toMatchObject([
        { id: 'safety', state: 'done', findings: [], audited: true },
      ]);
      expect(told).toEqual([s.id]);
    });

    it('the reviewer reads after the security, both send back in one message (052: C5)', async () => {
      Object.assign(levels, { second: 'block' });
      const s = await delivered();
      const before = work.started.length;
      await s.verdict('pass');
      expect(work.sessions.at(-1)).toMatchObject({ step: 'safety' });
      await s.answer(JSON.stringify([grave]));
      expect(work.started.length).toBe(before);
      expect(work.sessions.at(-1)).toMatchObject({ step: 'second', specId: s.id });
      await s.answer(JSON.stringify([{ ...grave, title: 'Total counted twice' }, minor]), 'second');
      expect(work.started.length).toBe(before + 1);
      expect(last()).toMatchObject({ findings: ['Leak', 'Total counted twice'] });
    });

    it('the checks and the correction know what the person said on the spec (064)', async () => {
      const s = await delivered();
      await db.query(
        `insert into decisions (spec_id, account_id, gate, answer, comment, actor, source)
         values ($1, $2, 'review', 'change', 'Public, without accounts', 'me', 'console')`,
        [s.id, s.account.id],
      );
      await s.verdict('pass');
      const said = 'change: Public, without accounts';
      expect(work.sessions.at(-1)!.prompt).toBe(`safety of Orders page knowing ${said}`);
      await s.answer(JSON.stringify([grave]));
      expect(last()).toMatchObject({ findings: ['Leak'], words: [said] });
    });

    it('tells the agent sent back where a journey broke, and only the agent (076)', async () => {
      const s = await delivered();
      const broken =
        'journey « Order », failed at step 2: the browser reported « x is not defined »';
      await s.verdict('fail', [broken]);
      await s.answer('[]');
      expect(last()).toMatchObject({ broken: [broken] });
      expect(JSON.stringify(await s.read())).not.toContain('x is not defined');
    });

    it('gives it too when the person asks for a change, their words untouched (076)', async () => {
      work.checks.corrections = 0;
      const s = await delivered();
      const broken =
        'journey « Order », failed at step 2: the browser reported « x is not defined »';
      await s.verdict('fail', [broken]);
      await s.answer('[]');
      expect((await s.read()).state).toBe('to_review');
      const asked = json(
        call(s.cookie, `/v1/specs/${s.id}/decide`, { answer: 'change', comment: 'Fix' }),
      );
      // While the agent begins again, the page never says it pushed nothing (076).
      await new Promise((resolve) => setTimeout(resolve, 60));
      expect(await s.read()).toMatchObject({ state: 'in_progress', gate: null });
      await asked;
      expect(work.briefs.at(-1)).toMatchObject({ broken: [broken] });
      expect(work.started.at(-1)!.prompt).toBe('Fix');
    });

    it('a work cut before its end keeps what it pushed, and is not said finished (064)', async () => {
      const s = await delivered();
      await s.verdict('pass');
      await s.answer('[]');
      const cookie = s.cookie;
      await json(call(cookie, `/v1/specs/${s.id}/decide`, { answer: 'change', comment: 'More' }));
      const ran = work.verifies.length;
      const again = work.end((await s.read()).lastWork!.id, 50);
      work.cut(again.id, 'trial_spent');
      // Only the trial's agent: nobody else can go on (076).
      work.linked.splice(0, 1, 'opencode');
      await workEnded(deps, again);
      work.linked.splice(0, 1, 'claude');
      expect(await s.read()).toMatchObject({
        state: 'to_review',
        gate: 'review',
        failure: 'trial_spent',
      });
      expect(work.verifies.length).toBe(ran);
      // Asked to go on, it starts again and the reason is gone.
      await json(call(cookie, `/v1/specs/${s.id}/decide`, { answer: 'change', comment: 'Go on' }));
      expect(await s.read()).toMatchObject({ state: 'in_progress', failure: null });
    });

    it('a step that warns tells and stops nothing (C4)', async () => {
      Object.assign(levels, { look: 'warn', safety: 'warn' });
      const s = await delivered();
      const before = work.started.length;
      await s.verdict('fail');
      await s.answer(JSON.stringify([grave]));
      expect(work.started.length).toBe(before);
      expect(await s.read()).toMatchObject({
        state: 'to_review',
        gate: 'review',
        steps: [{ state: 'done', findings: [{ title: 'Leak' }] }],
      });
      expect(told).toEqual([s.id]);
      levels.look = 'block';
      const t = await delivered();
      await t.verdict('unclear');
      await t.answer(JSON.stringify([minor]));
      // A doubt goes back too, said as a doubt (070: C1).
      expect((await t.read()).state).toBe('in_progress');
      expect(last()).toMatchObject({
        criteria: [{ text: 'It reads on a phone', unclear: true }],
        findings: [],
      });
    });

    /** One more delivery of the same spec, with what its checks find. */
    async function pass(
      s: Awaited<ReturnType<typeof delivered>>,
      second: 'pass' | 'fail' | 'unclear',
      findings: StepFinding[] = [],
    ) {
      await workEnded(deps, work.end((await s.read()).lastWork!.id, 50));
      await s.verdict(second);
      await s.answer(JSON.stringify(findings));
      return s.read();
    }

    it('goes on alone while it gets better, and stops after two passes that bring nothing (070: C1, C3)', async () => {
      work.checks.corrections = 5;
      const s = await delivered();
      await s.verdict('fail');
      await s.answer(JSON.stringify([grave]));
      // Leak gone, then the failure became a doubt: two passes that are better.
      expect((await pass(s, 'fail')).state).toBe('in_progress');
      expect((await pass(s, 'unclear')).state).toBe('in_progress');
      expect((await pass(s, 'unclear')).state).toBe('in_progress');
      expect(told).toEqual([]);
      const before = work.started.length;
      const end = await pass(s, 'unclear');
      expect(work.started.length).toBe(before);
      expect(end).toMatchObject({ state: 'to_review', gate: 'review' });
      expect(end.passes.map((p) => [p.n, p.points.length, p.ended])).toEqual([
        [1, 2, 'correct'],
        [2, 1, 'correct'],
        [3, 1, 'correct'],
        [4, 1, 'correct'],
        [5, 1, 'stalled'],
      ]);
      expect(end.passes.at(-1)!.points).toEqual([
        { kind: 'unclear', text: 'It reads on a phone', why: 'The table is cut.' },
      ]);
      expect(told).toEqual([s.id]);
      // Her word opens the loop again, from its first pass (C6).
      await call(s.cookie, `/v1/specs/${s.id}/decide`, { answer: 'change', comment: 'Shorter' });
      expect((await s.read()).passes).toEqual([]);
      const more = await pass(s, 'fail');
      expect(more).toMatchObject({ state: 'in_progress', passes: [{ n: 1, ended: 'correct' }] });
      expect((await pass(s, 'pass')).passes.at(-1)).toMatchObject({ n: 2, ended: 'done' });
    });

    it('a method that says zero sends nothing back; the loop says it reached its limit (070: C2)', async () => {
      work.checks.corrections = 0;
      const s = await delivered();
      const before = work.started.length;
      await s.verdict('fail');
      await s.answer('[]');
      expect(work.started.length).toBe(before);
      expect(await s.read()).toMatchObject({
        state: 'to_review',
        passes: [{ n: 1, ended: 'limit' }],
      });
    });

    it('red checks at the end of the loop are said, and start nothing more (070: C3)', async () => {
      work.checks.corrections = 1;
      const s = await delivered();
      await s.verdict('fail');
      await s.answer('[]');
      await workEnded(deps, work.end((await s.read()).lastWork!.id, 50));
      await checksFailed(deps, {
        fullName: `me/${s.slug}`,
        branch: s.branch,
        failed: ['checks'],
        retries: 1,
      });
      const before = work.started.length;
      await s.verdict('fail');
      await s.answer('[]');
      expect(work.started.length).toBe(before);
      expect(await s.read()).toMatchObject({
        state: 'to_review',
        failure: 'ci_red',
        passes: [{ ended: 'correct' }, { ended: 'limit', points: [{}, { kind: 'tests' }] }],
      });
      expect(told).toEqual([s.id]);
    });

    it('a step that is off does not run, and the person is told at once when all are (C2)', async () => {
      Object.assign(levels, { look: 'off', safety: 'off' });
      const verifies = work.verifies.length;
      const s = await delivered();
      expect([work.verifies.length, runs(s.id)]).toEqual([verifies, 0]);
      expect(await s.read()).toMatchObject({ state: 'to_review', steps: [], verdict: null });
      expect(told).toEqual([s.id]);
    });

    it('after the last correction allowed, the person decides, with what was found (C6, C7)', async () => {
      work.checks.corrections = 1;
      levels.look = 'warn';
      const s = await delivered();
      await s.verdict('pass');
      await s.answer(JSON.stringify([grave]));
      const before = work.started.length;
      await workEnded(deps, work.end((await s.read()).lastWork!.id, 50));
      await s.verdict('pass');
      await s.answer(JSON.stringify([grave]));
      expect(work.started.length).toBe(before);
      expect(await s.read()).toMatchObject({
        state: 'to_review',
        gate: 'review',
        steps: [{ findings: [{ title: 'Leak' }] }],
      });
      expect(told).toEqual([s.id]);
      // Her own word opens new corrections.
      await call(s.cookie, `/v1/specs/${s.id}/decide`, { answer: 'change', comment: 'Shorter' });
      await workEnded(deps, work.end((await s.read()).lastWork!.id, 50));
      await s.verdict('pass');
      await s.answer(JSON.stringify([grave]));
      expect((await s.read()).state).toBe('in_progress');
    });

    it('the person answers while a check runs: her word stands, the late answer changes nothing (C7)', async () => {
      const s = await delivered();
      await s.verdict('pass');
      const yes = await call(s.cookie, `/v1/specs/${s.id}/decide`, { answer: 'yes' });
      expect(yes.status).toBe(200);
      const before = work.started.length;
      await s.answer(JSON.stringify([grave]));
      expect(work.started.length).toBe(before);
      expect((await s.read()).state).toBe('on_staging');
    });

    it('a check that cannot run or answer is said, never taken as passed nor failed (C8)', async () => {
      work.checks.cannot = true;
      const s = await delivered();
      await s.verdict('pass');
      expect(await s.read()).toMatchObject({
        state: 'to_review',
        steps: [{ id: 'safety', state: 'missed', findings: [] }],
      });
      expect(told).toEqual([s.id]);
      Object.assign(work.checks, { cannot: false, dependencies: null });
      const t = await delivered();
      await t.verdict('pass');
      const before = work.started.length;
      await t.answer('I could not.');
      expect(work.started.length).toBe(before);
      expect((await t.read()).steps).toMatchObject([{ state: 'unreadable', audited: false }]);
      expect(told).toEqual([s.id, t.id]);
    });

    it('a weak package the manager reported is kept, whatever the session says (C5)', async () => {
      levels.safety = 'warn';
      work.checks.dependencies = JSON.stringify([{ ...grave, title: 'left-pad' }]);
      const s = await delivered();
      await s.verdict('pass');
      expect((await s.read()).steps[0]!.findings).toMatchObject([{ title: 'left-pad' }]);
      await s.answer(null);
      expect((await s.read()).steps).toMatchObject([
        { state: 'unreadable', findings: [{ title: 'left-pad' }] },
      ]);
    });

    it('red tests that only warn wake nobody (C3)', async () => {
      Object.assign(levels, { tests: 'warn', look: 'off', safety: 'off' });
      const s = await delivered();
      const before = work.started.length;
      const red = { fullName: `me/${s.slug}`, branch: s.branch, retries: 2 };
      await checksFailed(deps, { ...red, failed: ['tests'] });
      expect(work.started.length).toBe(before);
      await checksFailed(deps, { ...red, failed: ['checks'] });
      expect(work.started.length).toBe(before + 1);
    });

    it('another work took the sandbox: the check goes after it (C8)', async () => {
      const s = await delivered();
      work.busy.add(s.projectId);
      work.checks.cannot = true;
      await s.verdict('pass');
      expect(runs(s.id)).toBe(0);
      expect((await s.read()).steps).toEqual([]);
      work.busy.delete(s.projectId);
      work.checks.cannot = false;
      await pump(deps, s.projectId);
      expect(runs(s.id)).toBe(1);
    });
  });

  it('a red CI that comes while the verifier runs waits for its end (018: C8)', async () => {
    const hal = await person('hal', 'hats');
    const s = await json<S>(
      call(hal.cookie, '/v1/projects/hats/specs', {
        request: 'Hats page',
        criteria: ['Hats show'],
        launch: true,
      }),
    );
    await workEnded(deps, work.end(s.lastWork!.id, 31));
    const v = work.verifies.at(-1)!;
    work.busy.add(hal.projectId); // the verifier is running
    const before = work.started.length;
    await checksFailed(deps, {
      fullName: 'me/hats',
      branch: s.branch,
      failed: ['checks'],
      retries: 2,
    });
    expect(work.started.length).toBe(before);
    work.busy.delete(hal.projectId);
    await verdictGiven(deps, { workId: v.workId, specId: s.id, items: null });
    expect(work.started.length).toBe(before + 1);
    const spec = (
      await json<{ spec: S & { verdict: unknown } }>(call(hal.cookie, `/v1/specs/${s.id}`))
    ).spec;
    expect(spec.state).toBe('in_progress');
  });

  it('reviews a spec once on staging and proposes the next, which waits for « yes » (019: C2 to C5)', async () => {
    const gil = await person('gil', 'garage');
    const s = await json<S>(
      call(gil.cookie, '/v1/projects/garage/specs', {
        request: 'Opening hours page',
        criteria: ['Hours show for each day'],
        launch: true,
      }),
    );
    await workEnded(deps, work.end(s.lastWork!.id, 21));
    const startedBefore = work.started.length;
    const merged = await json<S>(
      call(gil.cookie, `/v1/specs/${s.id}/decide`, { answer: 'yes', comment: 'Hours are right' }),
    );
    expect(merged.state).toBe('on_staging');
    const r = work.reviews.at(-1)!;
    expect(r.words).toEqual(['yes: Hours are right']);
    expect(r.specId).toBe(s.id);
    type R = {
      review: {
        state: string;
        summary: string | null;
        lessons: string[];
        next: { number: string; title: string } | null;
      } | null;
      proposedBy: string;
      state: string;
    };
    const running = (await json<{ spec: R }>(call(gil.cookie, `/v1/specs/${s.id}`))).spec;
    expect(running.review).toMatchObject({ state: 'running', summary: null, next: null });
    const answer = {
      summary: 'Hours show for each day; the verifier agreed.',
      lessons: ['Keep hours in one data file.'],
      planChanges: ['Move the contact page before the gallery.'],
      next: {
        title: 'Contact page',
        request: 'A contact page with the address and a map',
        criteria: ['The address shows', 'The map opens'],
        tasks: ['Write the page'],
      },
    };
    await reviewGiven(deps, { workId: r.workId, specId: s.id, answer, propose: true });
    const done = (await json<{ spec: R }>(call(gil.cookie, `/v1/specs/${s.id}`))).spec;
    expect(done.review).toMatchObject({
      state: 'done',
      summary: answer.summary,
      lessons: answer.lessons,
      next: { title: 'Contact page' },
    });
    const list = await json<{
      specs: (S & { proposedBy: string; title: string; request: string })[];
    }>(call(gil.cookie, '/v1/projects/garage/specs'));
    const next = list.specs.find((x) => x.title === 'Contact page')!;
    // B3: proposed, never launched.
    expect(next).toMatchObject({ state: 'proposed', proposedBy: 'review' });
    expect(work.started.length).toBe(startedBefore);
    expect(next.request).toBe(nextRequest(answer));
    expect(next.request).toContain('LEARNINGS.md');
    // Written by the review in the spec's language: Pono adds nothing.
    const own = {
      ...answer.next,
      request:
        'Une page contact. Ajoute aussi les leçons à LEARNINGS.md et le changement à .pono/plan.yaml.',
    };
    expect(nextRequest({ ...answer, next: own })).toBe(own.request);
    const journal = await db.query(
      "select actor, data from journal where kind = 'spec.reviewed' and account_id = $1",
      [gil.account.id],
    );
    expect(journal.rows[0]).toMatchObject({
      actor: 'pono',
      data: { readable: true, lessons: 1, proposed: true },
    });
    expect(JSON.stringify(journal.rows[0].data)).not.toContain('Hours');
    // A second answer for the same review changes nothing.
    await reviewGiven(deps, { workId: r.workId, specId: s.id, answer, propose: true });
    const again = await json<{ specs: { title: string }[] }>(
      call(gil.cookie, '/v1/projects/garage/specs'),
    );
    expect(again.specs.filter((x) => x.title === 'Contact page')).toHaveLength(1);
    // Others never see it.
    const hal = await person('hal', 'harbour');
    expect((await call(hal.cookie, `/v1/specs/${s.id}`)).status).toBe(404);
  });

  it('a review in « signal » proposes nothing; an unreadable one says so (019: C3, C4)', async () => {
    const ivy = await person('ivy', 'inn');
    for (const [answer, propose, state] of [
      [
        {
          summary: 'Fine.',
          lessons: [],
          planChanges: [],
          next: { title: 'Rooms', request: 'Rooms page', criteria: ['Rooms show'], tasks: [] },
        },
        false,
        'done',
      ],
      [null, true, 'unreadable'],
    ] as [ReviewAnswer | null, boolean, string][]) {
      const s = await json<S>(
        call(ivy.cookie, '/v1/projects/inn/specs', { request: `Page ${state}`, launch: true }),
      );
      await workEnded(deps, work.end(s.lastWork!.id, state === 'done' ? 31 : 32));
      await json(call(ivy.cookie, `/v1/specs/${s.id}/decide`, { answer: 'yes' }));
      const r = work.reviews.at(-1)!;
      await reviewGiven(deps, { workId: r.workId, specId: s.id, answer, propose });
      const spec = (
        await json<{ spec: { review: { state: string; next: unknown } } }>(
          call(ivy.cookie, `/v1/specs/${s.id}`),
        )
      ).spec;
      expect(spec.review).toMatchObject({ state, next: null });
    }
    const list = await json<{ specs: { title: string }[] }>(
      call(ivy.cookie, '/v1/projects/inn/specs'),
    );
    expect(list.specs.map((x) => x.title)).not.toContain('Rooms');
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

  /** A spec being built, its last work, and what Pono planned. */
  const building = async (login: string, slug: string) => {
    deps.onWaiting = async ({ specId }) => void waitingCalls.push(specId);
    const who = await person(login, slug);
    const s = await json<S>(
      call(who.cookie, `/v1/projects/${slug}/specs`, { request: 'Menu page', launch: true }),
    );
    const read = async () => {
      const spec = (
        await json<{
          spec: S & { agent: string; quota: { until: string; resumesAt: string | null } | null };
        }>(call(who.cookie, `/v1/specs/${s.id}`))
      ).spec;
      const row = await withSystem(db, (c) =>
        c.query<{ resume_at: Date | null; resumes: number }>(
          'select resume_at, resumes from specs where id = $1',
          [s.id],
        ),
      );
      return { ...spec, ...row.rows[0]! };
    };
    return { ...who, id: s.id, read };
  };
  const later = (hours: number) => new Date(Date.now() + hours * 3_600_000);
  const setLimits = (...next: AgentLimit[]) =>
    void work.limits.splice(0, work.limits.length, ...next);

  it('at the usage limit, another free agent goes on at once on the same branch (037: C1, C7)', async () => {
    const s = await building('lia', 'lunch');
    const first = (await s.read()).lastWork!;
    const until = later(3);
    setLimits({ agent: 'claude', until }, { agent: 'codex', until: null });
    const told = waitingCalls.length;
    await workEnded(deps, work.limit(first.id, until, 41));
    const now = await s.read();
    // Cut work is never « to review »; its pull request is kept.
    expect(now).toMatchObject({
      state: 'in_progress',
      agent: 'codex',
      prNumber: 41,
      gate: null,
      quota: null,
      resumes: 1,
      resume_at: null,
    });
    expect(work.continued.at(-1)).toEqual({ workId: first.id, agent: 'codex' });
    expect(work.briefs.at(-1)).toMatchObject({ request: 'Menu page' });
    const prompt = work.started.at(-1)!.prompt;
    expect(prompt.split('\n')[0]).toBe('Menu page');
    expect(prompt).toContain('stopped by its usage limit');
    expect(prompt).not.toContain('still to be done');
    expect(waitingCalls).toHaveLength(told);
    // The next delivery goes to review, and the count starts over.
    await workEnded(deps, work.end(now.lastWork!.id, 41));
    expect(await s.read()).toMatchObject({ state: 'to_review', resumes: 0 });
    setLimits({ agent: 'claude', until: null });
  });

  it('when the trial ends in the middle, the agent the person linked goes on (076)', async () => {
    const s = await building('nil', 'supper');
    const first = (await s.read()).lastWork!;
    const told = waitingCalls.length;
    const cut = work.limit(first.id, null, 43);
    work.cut(first.id, 'trial_spent', 'opencode');
    await workEnded(deps, cut);
    expect(await s.read()).toMatchObject({
      state: 'in_progress',
      agent: 'claude',
      prNumber: 43,
      gate: null,
      resumes: 1,
    });
    expect(work.continued.at(-1)).toEqual({ workId: first.id, agent: 'claude' });
    expect(waitingCalls).toHaveLength(told);
  });

  it('with no free agent, waits for the full hour and starts again once (037: C2, C4, C5)', async () => {
    const s = await building('max', 'meals');
    const first = (await s.read()).lastWork!;
    const until = later(5);
    setLimits({ agent: 'claude', until }, { agent: 'codex', until: later(30) });
    const told = waitingCalls.length;
    const asked = wakes.length;
    await workEnded(deps, work.limit(first.id, until));
    const planned = await s.read();
    const at = planned.resume_at!;
    expect(at).toEqual(resumeHour(until, new Date()));
    expect([at.getUTCMinutes(), at.getUTCSeconds()]).toEqual([0, 0]);
    expect(planned.quota).toEqual({ until: until.toISOString(), resumesAt: at.toISOString() });
    expect(wakes.slice(asked)).toEqual([at]);
    expect(waitingCalls).toHaveLength(told);
    // Too early: nothing starts, the next hour is given back.
    const count = work.continued.length;
    expect(await resumeLimited(deps)).toEqual(at);
    expect(work.continued).toHaveLength(count);
    // The hour has come: two callers at once start it only once.
    setLimits({ agent: 'claude', until: null }, { agent: 'codex', until: later(30) });
    const after = new Date(+at + 1000);
    await Promise.all([resumeLimited(deps, after), resumeLimited(deps, after)]);
    expect(work.continued.slice(count)).toEqual([{ workId: first.id, agent: 'claude' }]);
    expect(await s.read()).toMatchObject({ state: 'in_progress', resume_at: null, resumes: 1 });
    await workEnded(deps, work.end((await s.read()).lastWork!.id, 42));
    setLimits({ agent: 'claude', until: null });
  });

  it('a relaunch still asks for what the cut work was asked, through several cuts (037: C1)', async () => {
    const s = await building('rio', 'rides');
    await workEnded(deps, work.end((await s.read()).lastWork!.id, 43));
    await call(s.cookie, `/v1/specs/${s.id}/decide`, {
      answer: 'change',
      comment: 'Look at the mechanic page too',
    });
    setLimits({ agent: 'claude', until: null }, { agent: 'codex', until: null });
    for (let cut = 0; cut < 2; cut += 1) {
      await workEnded(deps, work.limit((await s.read()).lastWork!.id, later(1)));
      const prompt = work.started.at(-1)!.prompt;
      expect(prompt.match(/Look at the mechanic page too/g)).toHaveLength(1);
      expect(prompt.match(/stopped by its usage limit/g)).toHaveLength(1);
    }
    setLimits({ agent: 'claude', until: null });
  });

  it('without a known date, or after five relaunches, the person decides (037: C5)', async () => {
    const s = await building('noa', 'notes');
    setLimits({ agent: 'claude', until: null });
    const told = waitingCalls.length;
    await workEnded(deps, work.limit((await s.read()).lastWork!.id, null));
    expect(await s.read()).toMatchObject({ gate: 'stuck', resume_at: null, resumes: 0 });
    expect(waitingCalls.slice(told)).toEqual([s.id]);

    await call(s.cookie, `/v1/specs/${s.id}/decide`, { answer: 'change', comment: 'go on' });
    setLimits({ agent: 'claude', until: null }, { agent: 'codex', until: null });
    for (let n = 1; n <= MAX_RESUMES; n += 1) {
      await workEnded(deps, work.limit((await s.read()).lastWork!.id, later(1)));
      expect((await s.read()).resumes).toBe(n);
    }
    expect(waitingCalls.slice(told)).toHaveLength(1);
    await workEnded(deps, work.limit((await s.read()).lastWork!.id, later(1)));
    expect(await s.read()).toMatchObject({ gate: 'stuck', resume_at: null, resumes: 5 });
    expect(waitingCalls.slice(told)).toHaveLength(2);
    setLimits({ agent: 'claude', until: null });
  });

  it('« change » while waiting cancels the plan and takes a free agent (037: C8)', async () => {
    const s = await building('oda', 'orders');
    const until = later(4);
    setLimits({ agent: 'claude', until });
    await workEnded(deps, work.limit((await s.read()).lastWork!.id, until));
    const planned = (await s.read()).resume_at!;
    expect(planned).not.toBeNull();
    setLimits({ agent: 'claude', until }, { agent: 'codex', until: null });
    const answer = await call(s.cookie, `/v1/specs/${s.id}/decide`, {
      answer: 'change',
      comment: 'Go on with the other one',
    });
    expect(answer.status).toBe(200);
    expect(work.continued.at(-1)!.agent).toBe('codex');
    expect(await s.read()).toMatchObject({ agent: 'codex', resume_at: null, resumes: 0 });
    const count = work.continued.length;
    await resumeLimited(deps, new Date(+planned + 1000));
    expect(work.continued).toHaveLength(count);
    setLimits({ agent: 'claude', until: null });
  });

  it('a relaunch that cannot start is tried again on the next hour (037: C2)', async () => {
    const s = await building('pia', 'plates');
    const until = later(2);
    setLimits({ agent: 'claude', until });
    await workEnded(deps, work.limit((await s.read()).lastWork!.id, until));
    const planned = (await s.read()).resume_at!;
    setLimits({ agent: 'claude', until: null });
    work.failStarts.push({ code: 'sandbox_not_running' });
    await resumeLimited(deps, new Date(+planned + 1000));
    const failed = await s.read();
    expect(failed).toMatchObject({ failure: 'sandbox_not_running', resumes: 1 });
    expect(failed.resume_at).not.toBeNull();
    await resumeLimited(deps, new Date(+failed.resume_at! + 1000));
    expect(await s.read()).toMatchObject({ failure: null, resume_at: null, resumes: 2 });
  });

  /** A project with settings, and a spec its review proposed (035). */
  const DEFAULT_RULES = { level: 'propose', fallback: true, startsAt: null, spent: false } as const;
  type Rules = Awaited<ReturnType<NonNullable<SpecsDeps['autonomy']>['rules']>>;
  const autonomous = async (login: string, set: Partial<Rules> & { opensAt?: Date }) => {
    const who = await person(login, `${login}-lab`);
    const rules: Partial<Rules> & { opensAt?: Date } = { ...set };
    deps.onWaiting = async ({ specId }) => void waitingCalls.push(specId);
    deps.autonomy = {
      rules: async (projectId, at) => {
        if (projectId !== who.projectId) return DEFAULT_RULES;
        const { opensAt, ...rest } = rules;
        const startsAt = opensAt ? (at < opensAt ? opensAt : at) : null;
        return { ...DEFAULT_RULES, startsAt, ...rest };
      },
    };
    const proposed = (request = 'Next page') =>
      proposeSpec(
        deps,
        { id: who.account.id, login },
        who.slug,
        { request, criteria: ['It shows'] },
        'review',
      );
    const read = async (id: string) =>
      (
        await json<{
          spec: S & {
            agent: string;
            accepting: boolean;
            autostart: { at: string | null; held: string | null } | null;
            quota: { until: string; resumesAt: string | null } | null;
          };
        }>(call(who.cookie, `/v1/specs/${id}`))
      ).spec;
    return { ...who, rules, proposed, read };
  };
  const past = new Date(Date.now() - 60_000);

  it('« propose » and « signal » never start what the review proposed (035: C1, C2)', async () => {
    for (const level of ['propose', 'signal'] as const) {
      const p = await autonomous(`auto-${level}`, { level, opensAt: past });
      const started = work.started.length;
      const told = waitingCalls.length;
      const spec = await p.proposed();
      expect(await p.read(spec.id)).toMatchObject({ gate: 'validate', autostart: null });
      expect(work.started).toHaveLength(started);
      expect(waitingCalls.slice(told)).toEqual([spec.id]);
    }
  });

  it('a repair of what broke online follows its own level, and says when it is refused (028: C6, C7)', async () => {
    const p = await autonomous('zoe', { level: 'build', opensAt: past });
    const gone: string[] = [];
    deps.onAbandoned = async (projectId) => void gone.push(projectId);
    const repair = (request: string) =>
      proposeSpec(
        deps,
        { id: p.account.id, login: 'zoe' },
        p.slug,
        { request, criteria: ['It works'] },
        'production',
      );
    p.rules.production = 'propose';
    const waits = await repair('Repair the menu');
    expect(await p.read(waits.id)).toMatchObject({
      proposedBy: 'production',
      gate: 'validate',
      autostart: null,
    });
    await call(p.cookie, `/v1/specs/${waits.id}/decide`, { answer: 'abandon' });
    expect(gone).toEqual([p.projectId]);
    Object.assign(p.rules, { level: 'signal', production: 'build' });
    const built = await repair('Repair the price');
    expect(await p.read(built.id)).toMatchObject({ state: 'in_progress', gate: null });
    delete deps.onAbandoned;
  });

  it('what a loop proposes follows the level of that loop, and only starts in a window (042: C5)', async () => {
    const p = await autonomous('loulou', { level: 'signal', opensAt: past });
    const ask = (request: string, level: 'propose' | 'build') =>
      proposeSpec(
        deps,
        { id: p.account.id, login: 'loulou' },
        p.slug,
        { request, criteria: ['It works'] },
        'loop',
        undefined,
        level,
      );
    const waits = await ask('Look at the visitors', 'propose');
    expect(await p.read(waits.id)).toMatchObject({
      proposedBy: 'loop',
      gate: 'validate',
      autostart: null,
    });
    await call(p.cookie, `/v1/specs/${waits.id}/decide`, { answer: 'abandon' });
    p.rules.level = 'propose';
    p.rules.opensAt = new Date(Date.now() + 3_600_000);
    const later = await ask('Look at the sales', 'build');
    expect((await p.read(later.id)).autostart!.at).toBe(p.rules.opensAt.toISOString());
    await call(p.cookie, `/v1/specs/${later.id}/decide`, { answer: 'abandon' });
    p.rules.spent = true;
    const broke = await ask('Look at the budget', 'build');
    expect((await p.read(broke.id)).autostart).toMatchObject({ at: null, held: 'budget' });
    await call(p.cookie, `/v1/specs/${broke.id}/decide`, { answer: 'abandon' });
    Object.assign(p.rules, { spent: false, opensAt: past });
    const now = await ask('Look at the orders', 'build');
    expect(await p.read(now.id)).toMatchObject({ state: 'in_progress', gate: null });
  });

  it('a try of a goal follows the level of that goal (043: G7)', async () => {
    const p = await autonomous('gaston', { level: 'signal', opensAt: past });
    const ask = (level: 'propose' | 'build') =>
      proposeSpec(
        deps,
        { id: p.account.id, login: 'gaston' },
        p.slug,
        { request: 'Reach 50 sign-ups', criteria: ['It works'] },
        'goal',
        undefined,
        level,
      );
    const waits = await ask('propose');
    expect(await p.read(waits.id)).toMatchObject({ proposedBy: 'goal', gate: 'validate' });
    await call(p.cookie, `/v1/specs/${waits.id}/decide`, { answer: 'abandon' });
    p.rules.level = 'propose';
    const now = await ask('build');
    expect(await p.read(now.id)).toMatchObject({ state: 'in_progress', gate: null });
    // Kept, its review writes the lessons and never the next try: the goal measures first (076).
    await workEnded(deps, work.end((await p.read(now.id)).lastWork!.id, 64));
    const verify = work.verifies.at(-1)!;
    await verdictGiven(deps, { workId: verify.workId, specId: now.id, items: [] });
    await call(p.cookie, `/v1/specs/${now.id}/decide`, { answer: 'yes' });
    expect(work.reviews.at(-1)).toMatchObject({ specId: now.id, propose: false });
  });

  it('« build » inside a window starts at once and stops at « to review », never merged (035: C2)', async () => {
    const p = await autonomous('uma', { level: 'build', opensAt: past });
    const told = waitingCalls.length;
    const merges = work.merges.length;
    const spec = await p.proposed();
    const now = await p.read(spec.id);
    expect(now).toMatchObject({ state: 'in_progress', gate: null, autostart: null });
    expect(waitingCalls).toHaveLength(told);
    await workEnded(deps, work.end(now.lastWork!.id, 61));
    const verify = work.verifies.at(-1)!;
    await verdictGiven(deps, { workId: verify.workId, specId: spec.id, items: [] });
    expect(await p.read(spec.id)).toMatchObject({ state: 'to_review', gate: 'review' });
    expect(work.merges).toHaveLength(merges);
    // Pono's own launch is never written as the person's « yes ».
    const decided = await db.query('select 1 from decisions where spec_id = $1', [spec.id]);
    expect(decided.rowCount).toBe(0);
    const journal = await db.query(
      "select actor from journal where kind = 'spec.autostarted' and account_id = $1",
      [p.account.id],
    );
    expect(journal.rows).toEqual([{ actor: 'pono' }]);
  });

  describe('puts a good spec in test without asking (057)', () => {
    const LEVELS: Record<string, StepLevel> = { look: 'block', safety: 'block' };
    const grave = { title: 'Leak', why: 'Anyone reads it.', file: 'a.ts', severity: 'high' };
    let pr = 5700;
    beforeEach(() => {
      Object.assign(LEVELS, { look: 'block', safety: 'block' });
      Object.assign(work.checks, { cannot: false, dependencies: '[]', host: 'success' });
      work.answerMerge({ merged: true });
      deps.steps = {
        levels: async () => ({ ...LEVELS }),
        sessions: [{ id: 'safety', dependencies: true, project: false }],
        prompt: (step, spec) => `${step} of ${spec.title}`,
        known: ({ dependencies }) => (dependencies === null ? null : []),
        read: (text) => (text.startsWith('[') ? (JSON.parse(text) as StepFinding[]) : null),
        together: (known, said) => [...known, ...said],
        redGoesBack: async () => true,
        correction: () => 'Correct it.',
      };
    });
    afterAll(() => {
      delete deps.steps;
      Object.assign(work.checks, { cannot: false, dependencies: '[]', host: 'success' });
      work.answerMerge({ merged: true });
    });

    /** A spec from `origin`, built and read: `mark` for its criterion, `found` by the safety step. */
    let n = 0;
    const built = async (
      set: {
        origin?: Parameters<typeof proposeSpec>[4];
        mark?: 'pass' | 'fail' | 'unclear';
        found?: string | null;
        level?: Rules['level'];
      } = {},
    ) => {
      n += 1;
      const p = await autonomous(`auto${n}`, { level: set.level ?? 'test', opensAt: past });
      const spec = await proposeSpec(
        deps,
        { id: p.account.id, login: p.account.login },
        p.slug,
        { request: 'Next page', criteria: ['It shows'] },
        set.origin ?? 'review',
        set.origin === 'member' ? p.account.id : undefined,
      );
      if ((await p.read(spec.id)).gate === 'validate')
        await call(p.cookie, `/v1/specs/${spec.id}/decide`, { answer: 'yes' });
      const before = { told: waitingCalls.length, merges: work.merges.length };
      const finish = async (
        mark: 'pass' | 'fail' | 'unclear' = set.mark ?? 'pass',
        found: string | null = set.found === undefined ? '[]' : set.found,
      ) => {
        pr += 1;
        await workEnded(deps, work.end((await p.read(spec.id)).lastWork!.id, pr));
        if (LEVELS.look !== 'off')
          await verdictGiven(deps, {
            workId: work.verifies.at(-1)!.workId,
            specId: spec.id,
            items: [{ criterion: 1, verdict: mark, reason: 'Seen.' }],
          });
        if (LEVELS.safety !== 'off' && !work.checks.cannot)
          await stepAnswered(deps, {
            workId: work.sessions.at(-1)!.workId,
            specId: spec.id,
            step: 'safety',
            text: found,
          });
      };
      await finish();
      return {
        ...p,
        id: spec.id,
        finish,
        spec: () => p.read(spec.id),
        told: () => waitingCalls.slice(before.told).filter((id) => id === spec.id).length,
        merged: () => work.merges.length - before.merges,
        by: async () =>
          (
            await db.query('select gate, answer, actor, source from decisions where spec_id = $1', [
              spec.id,
            ])
          ).rows,
        green: async () =>
          checksPassed(deps, {
            fullName: `me/${p.slug}`,
            branch: (await p.read(spec.id)).branch,
          }),
      };
    };

    it('all is good: it reaches staging, and the history says who did it (C1, C7)', async () => {
      const s = await built();
      expect(await s.spec()).toMatchObject({ state: 'on_staging', gate: null, accepting: false });
      expect([s.told(), s.merged()]).toEqual([0, 1]);
      expect(await s.by()).toEqual([
        { gate: 'review', answer: 'yes', actor: 'pono', source: 'pono' },
      ]);
      expect(work.reviews.at(-1)!.specId).toBe(s.id);
      // The checks a person turned off are not asked for.
      LEVELS.look = 'off';
      LEVELS.safety = 'off';
      expect(await (await built()).spec()).toMatchObject({ state: 'on_staging' });
    });

    it('any doubt leaves it to the person (C2)', async () => {
      const waits = async (s: Awaited<ReturnType<typeof built>>) => {
        expect(await s.spec()).toMatchObject({ state: 'to_review', accepting: false });
        expect([s.told(), s.merged()]).toEqual([1, 0]);
      };
      // A doubt goes back to the agent first (070), then the loop leaves it to her.
      const doubt = await built({ mark: 'unclear' });
      await doubt.finish();
      expect(await doubt.spec()).toMatchObject({ state: 'in_progress' });
      await doubt.finish();
      await waits(doubt);
      await waits(await built({ found: null }));
      LEVELS.safety = LEVELS.look = 'warn';
      await waits(await built({ mark: 'fail' }));
      await waits(await built({ found: JSON.stringify([grave]) }));
      work.checks.dependencies = null;
      await waits(await built());
      work.checks.dependencies = '[]';
      work.checks.cannot = true;
      await waits(await built());
      work.checks.cannot = false;
      for (const host of ['failure', 'none'] as const) {
        work.checks.host = host;
        await waits(await built());
      }
    });

    it('waits for the end of the code host’s checks, then goes on once (C3)', async () => {
      work.checks.host = 'pending';
      const s = await built();
      expect(await s.spec()).toMatchObject({ state: 'to_review', accepting: true });
      expect([s.told(), s.merged()]).toEqual([0, 0]);
      expect(wakes.at(-1)!.getMinutes()).toBe(0);
      // Still running for another part of the checks: it keeps waiting, with nothing said.
      await s.green();
      expect(await s.spec()).toMatchObject({ accepting: true });
      work.checks.host = 'success';
      await Promise.all([s.green(), s.green()]);
      expect(await s.spec()).toMatchObject({ state: 'on_staging', accepting: false });
      expect([s.told(), s.merged()]).toEqual([0, 1]);
      // No word at the full hour: the person decides, told once.
      work.checks.host = 'pending';
      const late = await built();
      const hour = wakes.at(-1)!;
      expect(+(await wakeSpecs(deps, new Date(+hour - 1000)))!).toBeLessThanOrEqual(+hour);
      expect(late.told()).toBe(0);
      await wakeSpecs(deps, new Date(+hour + 1000));
      await wakeSpecs(deps, new Date(+hour + 2000));
      expect(await late.spec()).toMatchObject({ state: 'to_review', accepting: false });
      expect([late.told(), late.merged()]).toEqual([1, 0]);
    });

    it('what comes from outside always waits for the person (C4)', async () => {
      for (const origin of ['issue', 'bell', 'member', 'production', 'loop', 'goal'] as const) {
        const s = await built({ origin });
        expect([origin, (await s.spec()).state, s.merged()]).toEqual([origin, 'to_review', 0]);
      }
      for (const origin of ['console', 'assistant', 'routine', 'check'] as const) {
        const s = await built({ origin });
        expect([origin, (await s.spec()).state]).toEqual([origin, 'on_staging']);
      }
    });

    it('a conflict goes to the agent, then everything is read again (C5)', async () => {
      work.answerMerge({ merged: false, reason: 'conflict' });
      const s = await built();
      expect(await s.spec()).toMatchObject({ state: 'in_progress', verdict: null });
      expect([s.told(), await s.by()]).toEqual([0, []]);
      work.answerMerge({ merged: true });
      await s.finish();
      expect(await s.spec()).toMatchObject({ state: 'on_staging' });
      // Refused for another reason: the person reads which one.
      work.answerMerge({ merged: false, reason: 'merge_failed' });
      const refused = await built();
      expect(await refused.spec()).toMatchObject({
        state: 'to_review',
        failure: 'merge_failed',
        accepting: false,
      });
      expect([refused.told(), await refused.by()]).toEqual([1, []]);
    });

    it('the person answers first: her word stands, nothing is done twice (C6)', async () => {
      work.checks.host = 'pending';
      const s = await built();
      await call(s.cookie, `/v1/specs/${s.id}/decide`, { answer: 'yes' });
      work.checks.host = 'success';
      await s.green();
      expect(await s.spec()).toMatchObject({ state: 'on_staging' });
      expect(s.merged()).toBe(1);
      expect((await s.by()).map((d) => d.source)).toEqual(['console']);
    });

    it('another level behaves as before, at once when it changes (C8)', async () => {
      expect(await (await built({ level: 'build' })).spec()).toMatchObject({ state: 'to_review' });
      work.checks.host = 'pending';
      const s = await built();
      expect(await s.spec()).toMatchObject({ accepting: true });
      s.rules.level = 'propose';
      await replanSpecs(deps, s.projectId);
      expect(await s.spec()).toMatchObject({ state: 'to_review', accepting: false });
      expect(s.told()).toBe(1);
    });
  });

  it('« build » outside a window plans one start, with one alarm (035: C4, C5, C8)', async () => {
    const opensAt = later(5);
    const p = await autonomous('vic', { level: 'build', opensAt });
    const told = waitingCalls.length;
    const asked = wakes.length;
    const started = work.started.length;
    const spec = await p.proposed();
    expect((await p.read(spec.id)).autostart).toEqual({ at: opensAt.toISOString(), held: null });
    expect(wakes.slice(asked)).toEqual([opensAt]);
    expect(waitingCalls).toHaveLength(told);
    // Too early: nothing starts, and the same hour is given back.
    expect(await wakeSpecs(deps)).toEqual(opensAt);
    expect(work.started).toHaveLength(started);
    // The hour comes: two callers at once start it once.
    const at = new Date(+opensAt + 1000);
    p.rules.opensAt = past;
    await Promise.all([wakeSpecs(deps, at), wakeSpecs(deps, at)]);
    expect(work.started).toHaveLength(started + 1);
    expect(await p.read(spec.id)).toMatchObject({ state: 'in_progress', autostart: null });
  });

  it('the person’s « yes » starts a planned spec at once, whatever the hour or budget (035: C5)', async () => {
    const p = await autonomous('wes', { level: 'build', opensAt: later(5) });
    const spec = await p.proposed();
    p.rules.spent = true;
    const answer = await call(p.cookie, `/v1/specs/${spec.id}/decide`, { answer: 'yes' });
    expect(answer.status).toBe(200);
    expect(await p.read(spec.id)).toMatchObject({ state: 'in_progress', autostart: null });
  });

  it('without a window or a budget left, the person decides and reads why (035: C5, C6)', async () => {
    const p = await autonomous('xia', { level: 'build' });
    const told = waitingCalls.length;
    const started = work.started.length;
    const spec = await p.proposed();
    expect(await p.read(spec.id)).toMatchObject({
      gate: 'validate',
      autostart: { at: null, held: 'no_window' },
    });
    p.rules.opensAt = past;
    p.rules.spent = true;
    await replanSpecs(deps, p.projectId);
    expect((await p.read(spec.id)).autostart).toEqual({ at: null, held: 'budget' });
    expect(work.started).toHaveLength(started);
    expect(waitingCalls.slice(told)).toEqual([spec.id]);
    // The settings change again: a plan, then none.
    Object.assign(p.rules, { spent: false, opensAt: later(3) });
    await replanSpecs(deps, p.projectId);
    expect((await p.read(spec.id)).autostart?.at).toBe(p.rules.opensAt.toISOString());
    p.rules.level = 'propose';
    await replanSpecs(deps, p.projectId);
    expect(await p.read(spec.id)).toMatchObject({ gate: 'validate', autostart: null });
    expect(work.started).toHaveLength(started);
  });

  it('a routine prepares one spec at a time, by the same rules, never as a « yes » (036: C3, C4)', async () => {
    const p = await autonomous('rob', { level: 'signal', opensAt: past });
    const prepare = (request: string) =>
      proposeSpec(
        deps,
        { id: p.account.id, login: 'rob' },
        p.slug,
        { request, launch: true },
        'routine',
      );
    await expect(prepare('Not wanted')).rejects.toMatchObject({ code: 'autonomy_signal' });
    p.rules.level = 'propose';
    const told = waitingCalls.length;
    const started = work.started.length;
    const both = await Promise.allSettled([prepare('Prices'), prepare('Prices again')]);
    expect(both.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(both.find((r) => r.status === 'rejected')).toMatchObject({
      reason: { code: 'spec_active' },
    });
    const id = both.flatMap((r) => (r.status === 'fulfilled' ? [r.value.id] : []))[0]!;
    // « launch » is ignored: it waits for the person, told once.
    expect(await p.read(id)).toMatchObject({ gate: 'validate', proposedBy: 'routine' });
    expect(work.started).toHaveLength(started);
    expect(waitingCalls.slice(told)).toEqual([id]);
    p.rules.level = 'build';
    await replanSpecs(deps, p.projectId);
    expect(await p.read(id)).toMatchObject({ state: 'in_progress' });
    const decided = await db.query('select 1 from decisions where spec_id = $1', [id]);
    expect(decided.rowCount).toBe(0);
  });

  it('kept behind another spec past its window, waits for the next one (035: C4)', async () => {
    const p = await autonomous('yan', { level: 'build', opensAt: past });
    const first = await json<S>(
      call(p.cookie, `/v1/projects/${p.slug}/specs`, { request: 'Hers first', launch: true }),
    );
    const spec = await p.proposed();
    expect(await p.read(spec.id)).toMatchObject({ state: 'validated', gate: 'queued' });
    p.rules.opensAt = later(4);
    await workEnded(deps, work.end(first.lastWork!.id, 62));
    await call(p.cookie, `/v1/specs/${first.id}/decide`, { answer: 'yes' });
    expect(await p.read(spec.id)).toMatchObject({
      state: 'proposed',
      autostart: { at: p.rules.opensAt.toISOString(), held: null },
    });
  });

  it('a refused backup agent: the same agent goes on at the full hour (035: C7)', async () => {
    const p = await autonomous('zed', { fallback: false });
    const s = await json<S>(
      call(p.cookie, `/v1/projects/${p.slug}/specs`, { request: 'Menu page', launch: true }),
    );
    const until = later(3);
    setLimits({ agent: 'claude', until }, { agent: 'codex', until: null });
    const continued = work.continued.length;
    await workEnded(deps, work.limit(s.lastWork!.id, until));
    expect(work.continued).toHaveLength(continued);
    const at = resumeHour(until, new Date());
    expect((await p.read(s.id)).quota?.resumesAt).toBe(at.toISOString());
    // Codex stays free: still not used.
    await resumeLimited(deps, new Date(+at + 1000));
    expect(work.continued).toHaveLength(continued);
    setLimits({ agent: 'claude', until: null }, { agent: 'codex', until: null });
    const again = new Date((await p.read(s.id)).quota!.resumesAt!);
    await resumeLimited(deps, new Date(+again + 1000));
    expect(work.continued.at(-1)).toMatchObject({ agent: 'claude' });
    setLimits({ agent: 'claude', until: null });
    delete deps.autonomy;
  });

  type P = S & { independent: boolean; askWaiting: boolean; catchingUp: boolean };
  const read = async (cookie: string, id: string) =>
    (await json<{ spec: P }>(call(cookie, `/v1/specs/${id}`))).spec;
  const launch = (cookie: string, slug: string, request: string, extra = {}) =>
    json<P>(call(cookie, `/v1/projects/${slug}/specs`, { request, launch: true, ...extra }));

  it('an independent spec is built while another is read; an ordinary one waits (038: C1)', async () => {
    const p = await person('par', 'duo');
    const a = await launch(p.cookie, 'duo', 'Alpha page');
    const b = await launch(p.cookie, 'duo', 'Beta page');
    const c = await launch(p.cookie, 'duo', 'Gamma page', { independent: true });
    expect([b.state, c.state]).toEqual(['validated', 'validated']);
    await workEnded(deps, work.end(a.lastWork!.id, 1));
    expect((await read(p.cookie, a.id)).state).toBe('to_review');
    expect((await read(p.cookie, b.id)).state).toBe('validated');
    expect((await read(p.cookie, c.id)).state).toBe('in_progress');
    // The person says the other one need not wait either: it goes when the agent is free.
    const freed = await json<P>(
      call(p.cookie, `/v1/specs/${b.id}/independent`, { independent: true }),
    );
    expect(freed).toMatchObject({ state: 'validated', independent: true });
    await workEnded(deps, work.end((await read(p.cookie, c.id)).lastWork!.id, 2));
    expect((await read(p.cookie, b.id)).state).toBe('in_progress');
    expect((await call(p.cookie, `/v1/specs/${a.id}/independent`, {})).status).toBe(409);
  });

  it('« change » while the agent is busy is kept, and goes before the next spec (038: C3)', async () => {
    const p = await person('chg', 'keep');
    const a = await launch(p.cookie, 'keep', 'Alpha page');
    const b = await launch(p.cookie, 'keep', 'Beta page', { independent: true });
    await launch(p.cookie, 'keep', 'Gamma page', { independent: true });
    await workEnded(deps, work.end(a.lastWork!.id, 1));
    const asked = await json<P>(
      call(p.cookie, `/v1/specs/${a.id}/decide`, { answer: 'change', comment: 'Bigger title' }),
    );
    expect(asked).toMatchObject({ state: 'in_progress', gate: 'queued', askWaiting: true });
    await workEnded(deps, work.end((await read(p.cookie, b.id)).lastWork!.id, 2));
    expect(work.started.at(-1)).toMatchObject({ specId: a.id, prompt: 'Bigger title' });
    expect(await read(p.cookie, a.id)).toMatchObject({ askWaiting: false, gate: null });
    expect((await read(p.cookie, b.id)).state).toBe('to_review');
  });

  it('a kept « change » that cannot start comes back to the person; abandoned, it is dropped (038: C3)', async () => {
    const p = await person('fai', 'back');
    const a = await launch(p.cookie, 'back', 'Alpha page');
    const b = await launch(p.cookie, 'back', 'Beta page', { independent: true });
    await workEnded(deps, work.end(a.lastWork!.id, 1));
    const change = { answer: 'change', comment: 'Bigger title' };
    await call(p.cookie, `/v1/specs/${a.id}/decide`, change);
    work.failStarts.push({ code: 'sandbox_not_running' });
    await workEnded(deps, work.end((await read(p.cookie, b.id)).lastWork!.id, 2));
    expect(await read(p.cookie, a.id)).toMatchObject({
      state: 'to_review',
      failure: 'sandbox_not_running',
      askWaiting: false,
    });
    // Another work began first: kept, not failed.
    // (Tried twice: at the answer, then by the queue.)
    work.failStarts.push({ code: 'work_busy' }, { code: 'work_busy' });
    expect(await json<P>(call(p.cookie, `/v1/specs/${a.id}/decide`, change))).toMatchObject({
      askWaiting: true,
      failure: null,
    });
    expect(
      await json<P>(call(p.cookie, `/v1/specs/${a.id}/decide`, { answer: 'abandon' })),
    ).toMatchObject({ state: 'abandoned', askWaiting: false });
  });

  it('a red CI, a verifier and a review that come during a work are done after it (038: C4)', async () => {
    const p = await person('due', 'later');
    const a = await launch(p.cookie, 'later', 'Alpha page', { criteria: ['It shows'] });
    const b = await launch(p.cookie, 'later', 'Beta page', { independent: true });
    const c = await launch(p.cookie, 'later', 'Gamma page', { independent: true });
    // Another work begins just before the verifier: it cannot run, and is not lost.
    const { verify, review } = work.port;
    const taken = async () => {
      work.busy.add(p.projectId);
      return null as unknown as { workId: string };
    };
    work.port.verify = taken;
    await workEnded(deps, work.end(a.lastWork!.id, 1));
    work.port.verify = verify;
    const verifies = work.verifies.length;
    expect((await read(p.cookie, b.id)).state).toBe('validated');
    work.busy.delete(p.projectId);
    await resumeQueues(deps);
    expect(work.verifies.slice(verifies).map((v) => v.specId)).toEqual([a.id]);
    // The queue went on to the next spec; its red CI and its merge come while the agent works.
    expect((await read(p.cookie, b.id)).state).toBe('in_progress');
    await workEnded(deps, work.end((await read(p.cookie, b.id)).lastWork!.id, 2));
    expect((await read(p.cookie, c.id)).state).toBe('in_progress');
    await checksFailed(deps, {
      fullName: 'me/later',
      branch: b.branch,
      failed: ['lint'],
      retries: 2,
    });
    expect((await read(p.cookie, b.id)).state).toBe('to_review');
    work.port.review = taken;
    await call(p.cookie, `/v1/specs/${a.id}/decide`, { answer: 'yes' });
    work.port.review = review;
    const reviews = work.reviews.length;
    await workEnded(deps, work.end((await read(p.cookie, c.id)).lastWork!.id, 3));
    // The red CI first, then the review.
    expect(work.started.at(-1)).toMatchObject({ specId: b.id, prompt: ciPrompt(['lint']) });
    expect(work.reviews).toHaveLength(reviews);
    await workEnded(deps, work.end((await read(p.cookie, b.id)).lastWork!.id, 2));
    expect(work.reviews.slice(reviews).map((r) => r.specId)).toEqual([a.id]);
    // It knows the specs still open, so it proposes none of them again.
    expect(work.reviews.at(-1)!.open).toEqual(['002 Beta page', '003 Gamma page']);
  });

  it('a look cut by a restart while it is prepared is done again, and only once (076)', async () => {
    const p = await person('cut', 'cut');
    const a = await launch(p.cookie, 'cut', 'Alpha page', { criteria: ['It shows'] });
    const { verify } = work.port;
    const verifies = work.verifies.length;
    let left: string[] = [];
    work.port.verify = async (who, input) => {
      // Asked again while it is prepared: nothing starts twice.
      await resumeQueues(deps);
      left = await withSystem(db, async (c) => {
        const found = await c.query<{ steps_left: string[] }>(
          'select steps_left from specs where id = $1',
          [a.id],
        );
        return found.rows[0]!.steps_left;
      });
      return verify!(who, input);
    };
    await workEnded(deps, work.end(a.lastWork!.id, 1));
    work.port.verify = verify;
    // What a restart reads in the database: the look is still to do.
    expect(left[0]).toBe('look');
    expect(work.verifies.slice(verifies).map((v) => v.specId)).toEqual([a.id]);
  });

  it('a conflict with staging goes to the agent, then back to review for a new « yes » (038: C5)', async () => {
    const p = await person('con', 'cross');
    const a = await launch(p.cookie, 'cross', 'Alpha page');
    await workEnded(deps, work.end(a.lastWork!.id, 1));
    work.answerMerge({ merged: false, reason: 'conflict' });
    const crossed = await json<P>(call(p.cookie, `/v1/specs/${a.id}/decide`, { answer: 'yes' }));
    work.answerMerge({ merged: true });
    expect(crossed).toMatchObject({ state: 'in_progress', catchingUp: true, failure: null });
    expect(work.started.at(-1)!.prompt).toContain('git merge origin/staging');
    await workEnded(deps, work.end(crossed.lastWork!.id, 1));
    expect(await read(p.cookie, a.id)).toMatchObject({ state: 'to_review', catchingUp: false });
    expect(
      await json<P>(call(p.cookie, `/v1/specs/${a.id}/decide`, { answer: 'yes' })),
    ).toMatchObject({ state: 'on_staging' });
  });

  it('words said while the agent works go at its next turn, once, before any reading (053: C5)', async () => {
    const p = await person('say', 'talk');
    const a = await launch(p.cookie, 'talk', 'Alpha page', { criteria: ['The page is there'] });
    const say = (comment: string) =>
      call(p.cookie, `/v1/specs/${a.id}/decide`, { answer: 'change', comment });
    expect((await say('In blue')).status).toBe(200);
    expect(await json<P>(say('And a menu'))).toMatchObject({ gate: 'queued', askWaiting: true });
    // « yes » means nothing yet, and nobody else may speak.
    const yes = await call(p.cookie, `/v1/specs/${a.id}/decide`, { answer: 'yes' });
    expect(yes.status).toBe(409);
    const verified = work.verifies.length;
    const told = waitingCalls.length;
    const started = work.started.length;
    await workEnded(deps, work.end(a.lastWork!.id, 71));
    expect(work.started.slice(started)).toMatchObject([
      { specId: a.id, prompt: 'In blue\n\nAnd a menu' },
    ]);
    expect(work.verifies).toHaveLength(verified);
    expect(waitingCalls).toHaveLength(told);
    const now = await read(p.cookie, a.id);
    expect(now).toMatchObject({
      state: 'in_progress',
      gate: null,
      askWaiting: false,
      prNumber: 71,
    });
    await workEnded(deps, work.end(now.lastWork!.id, 71));
    expect(await read(p.cookie, a.id)).toMatchObject({ state: 'to_review', prNumber: 71 });
    expect(work.verifies).toHaveLength(verified + 1);
  });

  it('a remark on its pull request goes to the agent, on the same branch (049: C3)', async () => {
    const p = await person('rem', 'remarks');
    const a = await launch(p.cookie, 'remarks', 'Alpha page');
    const remark = (text: string, prNumber = 81) =>
      remarkReceived(deps, { fullName: 'me/remarks', prNumber, text, by: 'lea' });
    expect(await remark('Rename it')).toBeNull(); // no pull request yet
    await workEnded(deps, work.end(a.lastWork!.id, 81));
    expect(await remark('Rename it', 82)).toBeNull();
    const started = work.started.length;
    expect(await remark('Rename it')).toEqual({ specId: a.id });
    // Said while it works: kept for its next turn, together.
    await remark('In blue');
    await remark('And bigger');
    expect(work.started.slice(started)).toMatchObject([{ specId: a.id, prompt: 'Rename it' }]);
    const now = await read(p.cookie, a.id);
    expect(now).toMatchObject({ state: 'in_progress', askWaiting: true });
    await workEnded(deps, work.end(now.lastWork!.id, 81));
    expect(work.started.at(-1)).toMatchObject({ specId: a.id, prompt: 'In blue\n\nAnd bigger' });
    await workEnded(deps, work.end((await read(p.cookie, a.id)).lastWork!.id, 81));
    // It never stands for the person's word: the spec waits for them.
    expect(await read(p.cookie, a.id)).toMatchObject({ state: 'to_review', gate: 'review' });
    await call(p.cookie, `/v1/specs/${a.id}/decide`, { answer: 'yes' });
    expect(await remark('Too late')).toBeNull();
  });

  it('the answers of the person wake the agent, unless it works or the spec is over (049: C9)', async () => {
    const p = await person('ans', 'answers');
    const a = await launch(p.cookie, 'answers', 'Alpha page');
    expect(await requestsAnswered(deps, a.id)).toBe(false); // it works: it reads them itself
    await workEnded(deps, work.end(a.lastWork!.id, 91));
    expect(await requestsAnswered(deps, a.id)).toBe(true);
    expect(work.started.at(-1)!.prompt).toContain('connected_tools');
    await workEnded(deps, work.end((await read(p.cookie, a.id)).lastWork!.id, 91));
    await call(p.cookie, `/v1/specs/${a.id}/decide`, { answer: 'yes' });
    expect(await requestsAnswered(deps, a.id)).toBe(false);
  });

  it('an issue and a check follow the level of the project, a bell its own (049: C1, C5; 051: C4)', async () => {
    const p = await person('out', 'outside');
    const made = (from: 'issue' | 'bell' | 'check', level?: 'propose' | 'build') =>
      proposeSpec(
        deps,
        { id: p.account.id, login: 'out' },
        'outside',
        { request: `From ${from}`, title: `A ${from}` },
        from,
        undefined,
        level,
      );
    expect(await made('issue')).toMatchObject({ state: 'proposed', proposedBy: 'issue' });
    expect(await made('check')).toMatchObject({ state: 'proposed', proposedBy: 'check' });
    expect(await made('bell')).toMatchObject({ state: 'proposed', proposedBy: 'bell' });
    expect((await made('bell', 'build')).autostart).toMatchObject({ held: 'no_window' });
  });

  it('a date the person cut starts nothing, and starts again once listened to (056: C3)', async () => {
    const p = await autonomous('cut', { listens: { plan: false } });
    deps.onWaiting = async () => undefined;
    const a = await launch(p.cookie, p.slug, 'Alpha page');
    const b = await launch(p.cookie, p.slug, 'Beta page', { independent: true });
    const at = new Date(Date.now() + 2 * 3_600_000).toISOString();
    await call(p.cookie, `/v1/specs/${b.id}/start-on`, { at });
    const dated = () => p.read(b.id) as Promise<S & { dateOff?: boolean }>;
    expect(await dated()).toMatchObject({ dateOff: true });
    await workEnded(deps, work.end(a.lastWork!.id, 85));
    // Its hour is past: the spec stays planned, and the alarm does not ring for it again.
    await db.query("update specs set not_before = now() - interval '1 hour' where id = $1", [b.id]);
    await wakeSpecs(deps);
    await pump(deps, p.projectId);
    expect(await dated()).toMatchObject({ state: 'validated', dateOff: true });
    p.rules.listens = { plan: true };
    await replanSpecs(deps, p.projectId);
    expect(await dated()).toMatchObject({ state: 'in_progress', dateOff: false });
  });

  it('the agent put first starts, when it is connected (056: C7)', async () => {
    const agents = work.port.agents;
    const p = await autonomous('first', { first: 'codex' });
    const agentOf = async (request: string) => (await p.read((await p.proposed(request)).id)).agent;
    expect(await agentOf('Alpha page')).toBe('claude');
    work.port.agents = async () => ['claude', 'codex'] as never;
    expect(await agentOf('Beta page')).toBe('codex');
    const list = await json<{ agents: string[] }>(
      app.request(`/v1/projects/${p.slug}/specs`, {
        headers: { cookie: p.cookie, origin: PUBLIC },
      }),
    );
    expect(list.agents).toEqual(['codex', 'claude']);
    work.port.agents = agents;
  });

  it('a chosen date holds a spec, not the others, and starts it once (053: C6)', async () => {
    const p = await person('dat', 'agenda');
    const a = await launch(p.cookie, 'agenda', 'Alpha page');
    const b = await launch(p.cookie, 'agenda', 'Beta page', { independent: true });
    const c = await launch(p.cookie, 'agenda', 'Gamma page', { independent: true });
    const startOn = (cookie: string, id: string, at: unknown) =>
      call(cookie, `/v1/specs/${id}/start-on`, { at });
    const soon = new Date(Date.now() + 5 * 3_600_000);
    const hour = new Date(Math.ceil(+soon / 3_600_000) * 3_600_000);
    const dated = await json<P & { notBefore: string }>(
      startOn(p.cookie, b.id, soon.toISOString()),
    );
    expect(dated).toMatchObject({ state: 'validated', notBefore: hour.toISOString() });
    expect(+wakes.at(-1)!).toBe(+hour);
    for (const wrong of ['2020-01-01T00:00:00Z', '2099-01-01T00:00:00Z', 'soon', undefined])
      expect((await startOn(p.cookie, b.id, wrong)).status).toBe(400);
    expect((await startOn(p.cookie, a.id, soon.toISOString())).status).toBe(409);
    const other = await person('not', 'other-agenda');
    expect((await startOn(other.cookie, b.id, null)).status).toBe(404);

    // Its turn comes before its date: the next one goes.
    await workEnded(deps, work.end(a.lastWork!.id, 81));
    expect((await read(p.cookie, c.id)).state).toBe('in_progress');
    await workEnded(deps, work.end((await read(p.cookie, c.id)).lastWork!.id, 82));
    expect((await read(p.cookie, b.id)).state).toBe('validated');
    const started = work.started.length;
    expect(+(await wakeSpecs(deps))!).toBeLessThanOrEqual(+hour);
    expect(work.started).toHaveLength(started);
    const at = new Date(+hour + 1000);
    await Promise.all([wakeSpecs(deps, at), wakeSpecs(deps, at)]);
    expect(work.started.slice(started).filter((w) => w.specId === b.id)).toHaveLength(1);

    // « Now » takes the date away.
    const q = await person('now', 'at-once');
    const first = await launch(q.cookie, 'at-once', 'Alpha page');
    const second = await launch(q.cookie, 'at-once', 'Beta page', { independent: true });
    await startOn(q.cookie, second.id, soon.toISOString());
    await workEnded(deps, work.end(first.lastWork!.id, 83));
    expect((await read(q.cookie, second.id)).state).toBe('validated');
    await call(q.cookie, `/v1/specs/${second.id}/first`, {});
    expect((await read(q.cookie, second.id)).state).toBe('in_progress');
  });

  it('gives the files of a pull request to its owner only (053: C7)', async () => {
    const p = await person('fil', 'code');
    const a = await launch(p.cookie, 'code', 'Alpha page');
    expect(await json(call(p.cookie, `/v1/specs/${a.id}/files`))).toEqual({
      files: [],
      more: false,
    });
    await workEnded(deps, work.end(a.lastWork!.id, 91));
    expect(await json(call(p.cookie, `/v1/specs/${a.id}/files`))).toMatchObject({
      files: [{ path: 'src/a.ts', added: 2, removed: 1 }],
    });
    const other = await person('spy', 'other-code');
    expect((await call(other.cookie, `/v1/specs/${a.id}/files`)).status).toBe(404);
  });

  it('two pumps at once start one spec only (038: C2)', async () => {
    const p = await person('two', 'once');
    const a = await launch(p.cookie, 'once', 'Alpha page');
    const b = await launch(p.cookie, 'once', 'Beta page', { independent: true });
    const c = await launch(p.cookie, 'once', 'Gamma page', { independent: true });
    const ended = work.end(a.lastWork!.id, 1);
    await Promise.all([workEnded(deps, ended), pump(deps, p.projectId), pump(deps, p.projectId)]);
    const states = [(await read(p.cookie, b.id)).state, (await read(p.cookie, c.id)).state];
    expect(states.sort()).toEqual(['in_progress', 'validated']);
  });

  it('a routine adds an independent spec only, up to three to review (038: C7, C8)', async () => {
    const p = await person('rou', 'many');
    const me = { id: p.account.id, login: 'rou' };
    const from = (request: string, extra = {}) =>
      proposeSpec(deps, me, 'many', { request, ...extra }, 'routine');
    for (const [n, name] of ['Alpha', 'Beta', 'Gamma'].entries()) {
      const s = await launch(p.cookie, 'many', `${name} page`, { independent: true });
      await workEnded(deps, work.end(s.lastWork!.id, n + 1));
      if (n === 0) await expect(from('Delta page')).rejects.toMatchObject({ code: 'spec_active' });
    }
    await expect(from('Delta page', { independent: true })).rejects.toMatchObject({
      code: 'spec_active',
    });
    // The person has no such limit.
    const own = await launch(p.cookie, 'many', 'Delta page', { independent: true });
    expect(own.state).toBe('in_progress');
    await workEnded(deps, work.end(own.lastWork!.id, 4));
    const list = await json<{ specs: P[] }>(call(p.cookie, '/v1/projects/many/specs'));
    for (const s of list.specs.slice(0, 2))
      await call(p.cookie, `/v1/specs/${s.id}/decide`, { answer: 'abandon' });
    await expect(from('Epsilon page')).rejects.toMatchObject({ code: 'spec_active' });
    expect(await from('Epsilon page', { independent: true })).toMatchObject({
      state: 'proposed',
      independent: true,
    });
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
