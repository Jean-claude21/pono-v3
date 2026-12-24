import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import type {
  PeopleResponse,
  SharedProjectResponse,
  SharedProjectsResponse,
  SharedRoadmapResponse,
  SharedSpec,
  SharedSpecResponse,
} from '@pono/contracts';
import { INBOX_MIGRATIONS, mailOf, waitingFor } from '@pono/inbox';
import { planFiles } from '@pono/plan';
import {
  createDatabase,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  withAccount,
  type Database,
} from '@pono/platform';
import { projectsRoutes, PROJECTS_MIGRATIONS } from '@pono/projects';
import { RELEASES_MIGRATIONS } from '@pono/releases';
import { ROADMAP_MIGRATIONS } from '@pono/roadmap';
import { SECRETS_MIGRATIONS } from '@pono/secrets';
import { replanSpecs, SPECS_MIGRATIONS, specsRoutes, type SpecsDeps } from '@pono/specs';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import { TOOLS_MIGRATIONS } from '@pono/tools';
import { WORK_MIGRATIONS, workRoutes } from '@pono/work';
import { MAX_INVITES, MEMBERS_MIGRATIONS, membersRoutes, type MembersDeps } from './index.ts';

const serverUrl = process.env.PONO_TEST_DATABASE_URL;
const ORIGIN = 'https://pono.test';
/** Values of the owner no member may ever read (C4). */
const HIDDEN =
  /SEALED|codex|claude|code\.example|ana\/cafe|"quota"(?!:null)|budget|MAIL_API_KEY|autostart":\{/;

const PLAN = `version: 1
project: cafe
phases:
  - id: p1
    title: Ouvrir
    exit: Le café a sa page.
    specs:
      - { id: "001", name: Contact, state: todo }
`;

describe.skipIf(!serverUrl)('several people on one project (039)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  let specs: SpecsDeps;
  let deps: MembersDeps;
  const started: string[] = [];
  const told: string[] = [];

  interface Who {
    id: string;
    login: string;
    cookie: string;
  }
  let ana: Who;
  let ben: Who;
  let cleo: Who;
  let cafe: string;
  let bar: string;

  const ask = async <T = { error?: { code: string } }>(
    who: Who,
    method: string,
    path: string,
    body?: unknown,
  ) => {
    const response = await app.request(`${ORIGIN}${path}`, {
      method,
      headers: { cookie: who.cookie, origin: ORIGIN, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    let json: unknown = null;
    try {
      json = JSON.parse(text);
    } catch {
      // An image or an empty answer.
    }
    return {
      status: response.status,
      text,
      json: json as T,
      code: /"code":"(\w+)"/.exec(text)?.[1],
    };
  };

  async function person(login: string): Promise<Who> {
    const { token, account } = await signIn(
      db,
      { provider: 'fake', subject: login, login, name: null, email: `${login}@example.test` },
      { adminLogins: [] },
    );
    await db.query("update accounts set terms_version = '2026-12-17' where id = $1", [account.id]);
    return { id: account.id, login, cookie: `pono_session=${token}` };
  }
  async function project(who: Who, slug: string): Promise<string> {
    const made = await db.query<{ id: string }>(
      `insert into projects (account_id, slug, name, idea, state)
       values ($1, $2, $3, 'Un lieu', 'ready') returning id`,
      [who.id, slug, slug === 'cafe' ? 'Café' : 'Bar'],
    );
    await db.query(
      `insert into project_resources (project_id, account_id, step, external_id, url, sealed)
       values ($1, $2, 'repository', $3, 'https://code.example/ana/cafe', 'SEALED')`,
      [made.rows[0]!.id, who.id, `ana/${slug}`],
    );
    return made.rows[0]!.id;
  }
  const link = async (role: string, slug = 'cafe') => {
    const made = await ask<{ url: string }>(ana, 'POST', `/v1/projects/${slug}/people/invites`, {
      role,
    });
    expect(made.status, made.text).toBe(201);
    return made.json.url.split('/invite/')[1]!;
  };
  const join = async (who: Who, role: string) => {
    const token = await link(role);
    expect((await ask(who, 'POST', `/v1/invites/${token}/accept`, {})).status).toBe(200);
  };
  const spec = async (projectId: string, title: string, state = 'to_review') => {
    const made = await db.query<{ id: string }>(
      `insert into specs (project_id, account_id, number, branch, title, request, criteria, agent, state, position, pr_number, pr_url, failure)
       values ($1, $2, '001', '001-x', $3, 'Une page', '["On la voit"]', 'codex', $4, 1, 4,
         'https://code.example/ana/cafe/pull/4', 'quota') returning id`,
      [projectId, ana.id, title, state],
    );
    return made.rows[0]!.id;
  };
  const verified = async (projectId: string, specId: string) => {
    const work = await db.query<{ id: string }>(
      `insert into works (project_id, account_id, spec_id, agent, request, state, kind, ended_at)
       values ($1, $2, $3, 'codex', 'x', 'done', 'verify', now()) returning id`,
      [projectId, ana.id, specId],
    );
    const id = work.rows[0]!.id;
    await db.query(
      `insert into proofs (work_id, account_id, spec_id, n, mime, bytes) values ($1, $2, $3, 1, 'image/png', 'IMG')`,
      [id, ana.id, specId],
    );
    await db.query(
      `insert into verdicts (spec_id, account_id, work_id, state, items) values ($1, $2, $3, 'done',
         '[{"criterion":1,"verdict":"pass","reason":"vue","proofs":[]}]')`,
      [specId, ana.id, id],
    );
    return id;
  };

  beforeAll(async () => {
    test = await createTestDatabase(serverUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      PROJECTS_MIGRATIONS,
      WORK_MIGRATIONS,
      SPECS_MIGRATIONS,
      ROADMAP_MIGRATIONS,
      INBOX_MIGRATIONS,
      SECRETS_MIGRATIONS,
      TOOLS_MIGRATIONS,
      RELEASES_MIGRATIONS,
      MEMBERS_MIGRATIONS,
    ]);
    specs = {
      db,
      onWaiting: async ({ specId }) => told.push(specId),
      // The owner lets Pono build by itself, right now: a member's request must still wait (C5).
      autonomy: {
        rules: async (_id, at) => ({ level: 'build', fallback: true, startsAt: at, spent: false }),
      },
      work: {
        nextBranch: async (_p, _r, taken) => `${String(taken.length + 1).padStart(3, '0')}-x`,
        agents: async () => ['claude'],
        limits: async () => [{ agent: 'claude', until: null }],
        busy: async () => false,
        start: async (_person, _slug, _input, s) => {
          started.push(s.id);
          return { id: '00000000-0000-4000-8000-000000000001' };
        },
        continue: async () => ({ id: 'x' }),
        merge: async () => ({ merged: true }),
        checks: async () => ({ state: 'none', url: null }),
        files: async () => ({ files: [], more: false }),
        works: async () => [],
      },
    };
    deps = {
      db,
      publicUrl: ORIGIN,
      specs,
      roadmap: {
        db,
        specs,
        files: async () => planFiles('staging', { '.pono/plan.yaml': PLAN }),
      },
    };
    app = new Hono();
    app.route('/', membersRoutes({ deps }));
    // The owner's own routes, as they are (C3).
    app.route('/', specsRoutes({ db, deps: specs, publicUrl: ORIGIN }));
    app.route('/', projectsRoutes({ db, deps: undefined, publicUrl: ORIGIN }));
    app.route('/', workRoutes({ db, deps: undefined, publicUrl: ORIGIN }));
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    [ana, ben, cleo] = [await person('ana'), await person('ben'), await person('cleo')];
    cafe = await project(ana, 'cafe');
    bar = await project(ana, 'bar');
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('opens a link once, for seven days, never for the owner, and can cancel it (C1)', async () => {
    const token = await link('reader');
    const kept = await db.query<{ t: string }>(
      'select row_to_json(i)::text as t from project_invites i',
    );
    expect(kept.rows[0]!.t).not.toContain(token);
    expect((await ask(ben, 'GET', `/v1/invites/${token}`)).json).toEqual({
      project: 'Café',
      owner: 'ana',
      role: 'reader',
      own: false,
    });
    expect((await ask(ana, 'POST', `/v1/invites/${token}/accept`, {})).code).toBe('invite_own');
    // Two people at once: one passes.
    const both = await Promise.all(
      [ben, cleo].map((who) => ask(who, 'POST', `/v1/invites/${token}/accept`, {})),
    );
    expect(both.map((r) => r.status).sort()).toEqual([200, 404]);
    await db.query('delete from project_members');

    const late = await link('reader');
    await db.query("update project_invites set expires_at = now() - interval '1 second'");
    expect((await ask(ben, 'GET', `/v1/invites/${late}`)).status).toBe(404);
    expect((await ask(ben, 'POST', `/v1/invites/${late}/accept`, {})).status).toBe(404);

    const cancelled = await link('reader');
    const { invites } = (await ask<PeopleResponse>(ana, 'GET', '/v1/projects/cafe/people')).json;
    expect(invites).toHaveLength(1);
    const at = `/v1/projects/cafe/people/invites/${invites[0]!.id}`;
    expect((await ask(ben, 'DELETE', at)).status).toBe(404);
    expect((await ask(ana, 'DELETE', at)).status).toBe(204);
    expect((await ask(ben, 'GET', `/v1/invites/${cancelled}`)).status).toBe(404);
    expect((await ask(ben, 'GET', '/v1/invites/nope')).status).toBe(404);
    expect(
      (await ask(ana, 'POST', '/v1/projects/cafe/people/invites', { role: 'admin' })).code,
    ).toBe('role_invalid');
    for (let i = 0; i < MAX_INVITES; i += 1) await link('reader');
    expect(
      (await ask(ana, 'POST', '/v1/projects/cafe/people/invites', { role: 'reader' })).code,
    ).toBe('too_many_invites');
    await db.query('delete from project_invites');
  });

  it('shows a reader the project, nothing hidden, and lets them write nothing (C2, C4, C7)', async () => {
    const mine = await spec(cafe, 'Page contact');
    const work = await verified(cafe, mine);
    const other = await spec(bar, 'Carte du bar');
    const otherWork = await verified(bar, other);
    await join(ben, 'reader');

    const list = await ask<SharedProjectsResponse>(ben, 'GET', '/v1/shared');
    expect(list.json.projects).toEqual([
      { id: cafe, name: 'Café', idea: 'Un lieu', owner: 'ana', role: 'reader' },
    ]);
    const sheet = await ask<SharedProjectResponse>(ben, 'GET', `/v1/shared/${cafe}`);
    expect(sheet.json.specs).toMatchObject([
      { title: 'Page contact', state: 'to_review', waitsForOwner: true, proposer: null },
    ]);
    const read = await ask<SharedSpecResponse>(ben, 'GET', `/v1/shared/${cafe}/specs/${mine}`);
    expect(read.json.spec).toMatchObject({
      criteria: ['On la voit'],
      verdict: { items: [{ verdict: 'pass', reason: 'vue' }], workId: work },
    });
    const map = await ask<SharedRoadmapResponse>(ben, 'GET', `/v1/shared/${cafe}/roadmap`);
    expect(map.json.readable).toBe(true);
    expect(map.json.roadmap!.phases[0]!.specs[0]!.pono?.id).toBe(mine);
    for (const answer of [list, sheet, read, map]) {
      expect(answer.status).toBe(200);
      expect(answer.text).not.toMatch(HIDDEN);
    }
    const proof = `/works/${work}/proofs/1`;
    expect((await ask(ben, 'GET', `/v1/shared/${cafe}${proof}`)).text).toBe('IMG');

    // The owner's other project stays closed, by its own door or through this one (C7).
    expect((await ask(ben, 'GET', `/v1/shared/${bar}`)).status).toBe(404);
    expect((await ask(ben, 'GET', `/v1/shared/${cafe}/specs/${other}`)).status).toBe(404);
    expect((await ask(ben, 'GET', `/v1/shared/${cafe}/works/${otherWork}/proofs/1`)).status).toBe(
      404,
    );
    expect((await ask(cleo, 'GET', `/v1/shared/${cafe}`)).status).toBe(404);
    expect((await ask(cleo, 'GET', `/v1/shared/${cafe}${proof}`)).status).toBe(404);

    const refused = await ask(ben, 'POST', `/v1/shared/${cafe}/specs`, { request: 'Un menu' });
    expect([refused.status, refused.code]).toEqual([403, 'member_reads_only']);
  });

  it('answers a member on no route of the owner, and row security agrees (C3, C8)', async () => {
    const mine = (
      await db.query<{ id: string }>('select id from specs where project_id = $1', [cafe])
    ).rows[0]!.id;
    const work = (
      await db.query<{ id: string }>('select id from works where project_id = $1', [cafe])
    ).rows[0]!.id;
    const closed: [string, string, unknown?][] = [
      ['GET', '/v1/projects/cafe'],
      ['GET', '/v1/projects/cafe/specs'],
      ['POST', '/v1/projects/cafe/specs', { request: 'Un menu', launch: true }],
      ['GET', '/v1/projects/cafe/people'],
      ['POST', '/v1/projects/cafe/people/invites', { role: 'contributor' }],
      ['PUT', `/v1/projects/cafe/people/${ben.id}`, { role: 'contributor' }],
      ['GET', `/v1/specs/${mine}`],
      ['POST', `/v1/specs/${mine}/decide`, { answer: 'yes' }],
      ['GET', `/v1/works/${work}/proofs/1`],
    ];
    for (const [method, path, body] of closed)
      expect((await ask(ben, method, path, body)).status, path).toBe(404);

    // A role under row security, as in production: the member sees their row, and cannot raise it.
    await db.query(
      'create role member_probe; grant all on all tables in schema public to member_probe',
    );
    try {
      const as = (id: string, sql: string) =>
        withAccount(db, id, async (c) => {
          await c.query('set local role member_probe');
          return c.query(sql);
        });
      expect((await as(ben.id, 'select 1 from project_members')).rowCount).toBe(1);
      expect((await as(cleo.id, 'select 1 from project_members')).rowCount).toBe(0);
      expect((await as(ben.id, 'select 1 from projects')).rowCount).toBe(0);
      expect((await as(ben.id, 'select 1 from project_invites')).rowCount).toBe(0);
      expect((await as(ben.id, "update project_members set role = 'contributor'")).rowCount).toBe(
        0,
      );
      await expect(
        as(
          ben.id,
          `insert into project_members (project_id, account_id, member_id, role)
           values ('${bar}', '${ana.id}', '${ben.id}', 'contributor')`,
        ),
      ).rejects.toThrow(/row-level security/);
    } finally {
      await db.query('drop owned by member_probe; drop role member_probe');
    }
  });

  it("keeps a contributor's request for the owner's yes, whatever the level (C2, C5)", async () => {
    expect(
      (await ask(ana, 'PUT', `/v1/projects/cafe/people/${ben.id}`, { role: 'contributor' })).status,
    ).toBe(204);
    const at = `/v1/shared/${cafe}/specs`;
    // Neither an agent nor a launch may be slipped in.
    for (const extra of [{ launch: true }, { agent: 'codex' }, { independent: true }])
      expect((await ask(ben, 'POST', at, { request: 'Un menu', ...extra })).code).toBe(
        'invalid_spec',
      );
    const made = await ask<SharedSpec>(ben, 'POST', at, {
      request: 'Un menu du jour',
      criteria: ['Le menu se voit'],
    });
    expect(made.status).toBe(201);
    expect(made.json).toMatchObject({ state: 'proposed', proposer: 'ben', waitsForOwner: true });
    expect(told).toEqual([made.json.id]);
    // The owner changes the settings: what waited is planned again, not this.
    await replanSpecs(specs, cafe);
    expect(started).toEqual([]);

    const [waits] = (await waitingFor({ db }, ana.id)).filter((w) => w.from !== undefined);
    expect(waits).toMatchObject({ kind: 'validate', from: 'ben' });
    expect(mailOf(waits!, ORIGIN).text).toMatch(/ben propose cette spec[\s\S]*ben proposes/);

    for (let i = 0; i < 4; i += 1)
      expect((await ask(ben, 'POST', at, { request: `Demande ${i}` })).status).toBe(201);
    expect((await ask(ben, 'POST', at, { request: 'Encore' })).code).toBe('too_many_proposals');

    // What was open is done: nothing holds the queue.
    await db.query(
      "update specs set state = 'on_staging' where project_id = $1 and state = 'to_review'",
      [cafe],
    );
    expect(started).toEqual([]);
    const yes = await ask<{ state: string }>(ana, 'POST', `/v1/specs/${made.json.id}/decide`, {
      answer: 'yes',
    });
    expect(yes.status).toBe(200);
    expect(started).toEqual([made.json.id]);
  });

  it('closes an access at once, and keeps proposals without the name of an account gone (C6)', async () => {
    const token = await link('reader');
    await ask(cleo, 'POST', `/v1/invites/${token}/accept`, {});
    expect((await ask(cleo, 'POST', `/v1/shared/${cafe}/leave`, {})).status).toBe(204);
    expect((await ask(cleo, 'GET', `/v1/shared/${cafe}`)).status).toBe(404);

    expect((await ask(ana, 'DELETE', `/v1/projects/cafe/people/${ben.id}`)).status).toBe(204);
    for (const path of ['', '/roadmap'])
      expect((await ask(ben, 'GET', `/v1/shared/${cafe}${path}`)).status).toBe(404);
    expect((await ask(ben, 'POST', `/v1/shared/${cafe}/specs`, { request: 'Encore' })).status).toBe(
      404,
    );
    const names = async () =>
      (
        await ask<{ specs: { proposedBy: string; proposer: string | null }[] }>(
          ana,
          'GET',
          '/v1/projects/cafe/specs',
        )
      ).json.specs
        .filter((s) => s.proposedBy === 'member')
        .map((s) => s.proposer);
    expect(new Set(await names())).toEqual(new Set(['ben']));
    await db.query('delete from accounts where id = $1', [ben.id]);
    expect(await names()).toEqual([null, null, null, null, null]);
    const journal = await db.query<{ t: string }>(
      "select row_to_json(j)::text as t from journal j where account_id = $1 and kind like '%member%'",
      [ana.id],
    );
    expect(journal.rows.length).toBeGreaterThan(3);
    for (const row of journal.rows) expect(row.t).not.toContain('ben');
  });
});
