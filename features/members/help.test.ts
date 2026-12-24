import { Hono } from 'hono';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import type {
  AdminHelpResponse,
  HelpResponse,
  HelpThreadResponse,
  HelpWorksResponse,
  SharedProjectResponse,
} from '@pono/contracts';
import { INBOX_MIGRATIONS } from '@pono/inbox';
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
import { SPECS_MIGRATIONS } from '@pono/specs';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import { TOOLS_MIGRATIONS } from '@pono/tools';
import { WORK_MIGRATIONS, workRoutes } from '@pono/work';
import { cleanThread } from './help.ts';
import { MEMBERS_MIGRATIONS, membersRoutes, type MembersDeps } from './index.ts';

const serverUrl = process.env.PONO_TEST_DATABASE_URL;
const ORIGIN = 'https://pono.test';

it('hides from a thread what could open something (C5)', () => {
  for (const secret of [
    'MAIL_API_KEY=abc.def/ghi',
    'postgres://user:pass@host/db',
    'https://x.test/cb?code=12ab',
    'ghs_abcdef123456',
    'lea@example.test',
  ])
    expect(cleanThread(`avant ${secret} après`)).toMatch(/^avant .*\[(…|e-mail)\].* après$/);
  expect(cleanThread('npm run build a échoué en 12 s')).toBe('npm run build a échoué en 12 s');
});

describe.skipIf(!serverUrl)('help from who runs Pono (040)', () => {
  interface Who {
    id: string;
    cookie: string;
  }
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  let deps: MembersDeps;
  let ana: Who;
  let ben: Who;
  let ops: Who;
  let cafe: string;
  let bar: string;
  let work: string;
  let elsewhere: string;
  const sent: { to: string; subject: string; text: string }[] = [];
  const failures: string[] = [];

  const ask = async <T = unknown>(who: Who, method: string, path: string, body?: unknown) => {
    const response = await app.request(`${ORIGIN}${path}`, {
      method,
      headers: { cookie: who.cookie, origin: ORIGIN, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    return {
      status: response.status,
      text,
      json: (text.startsWith('{') ? JSON.parse(text) : null) as T,
      code: /"code":"(\w+)"/.exec(text)?.[1],
    };
  };
  const person = async (login: string): Promise<Who> => {
    const { token, account } = await signIn(
      db,
      { provider: 'fake', subject: login, login, name: null, email: `${login}@example.test` },
      { adminLogins: ['ops'] },
    );
    await db.query("update accounts set terms_version = '2026-12-17' where id = $1", [account.id]);
    return { id: account.id, cookie: `pono_session=${token}` };
  };
  const project = async (slug: string) => {
    const made = await db.query<{ id: string }>(
      `insert into projects (account_id, slug, name, idea, state) values ($1, $2, $2, 'Un lieu', 'ready') returning id`,
      [ana.id, slug],
    );
    const id = made.rows[0]!.id;
    await db.query(
      `insert into project_resources (project_id, account_id, step, external_id, url, sealed)
       values ($1, $2, 'repository', 'ana/x', 'https://code.example/ana/x', 'SEALED')`,
      [id, ana.id],
    );
    const ran = await db.query<{ id: string }>(
      `insert into works (project_id, account_id, agent, request, state, kind, ended_at, failure)
       values ($1, $2, 'claude', 'Une page', 'failed', 'build', now(), 'agent_exit') returning id`,
      [id, ana.id],
    );
    return { id, work: ran.rows[0]!.id };
  };
  const open = (days = 3) =>
    ask(ana, 'POST', '/v1/projects/cafe/help', { reason: 'La page ne vient pas', days });
  /** Everything the operator may open on a project. */
  const doors = (id: string, workId: string) =>
    ['', '/roadmap', '/works', `/works/${workId}`].map((path) => `/v1/shared/${id}${path}`);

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
    deps = {
      db,
      publicUrl: ORIGIN,
      roadmap: { db },
      mailer: { send: async (mail) => void sent.push(mail) },
      onFailure: (code) => void failures.push(code),
    };
    app = new Hono();
    app.route('/', membersRoutes({ deps }));
    app.route('/', projectsRoutes({ db, deps: undefined, publicUrl: ORIGIN }));
    app.route('/', workRoutes({ db, deps: undefined, publicUrl: ORIGIN }));
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    [ana, ben, ops] = [await person('ana'), await person('ben'), await person('ops')];
    ({ id: cafe, work } = await project('cafe'));
    ({ id: bar, work: elsewhere } = await project('bar'));
    const say = (seq: number, item: unknown) =>
      db.query(
        'insert into work_events (work_id, account_id, seq, at, item) values ($1, $2, $3, now(), $4)',
        [work, ana.id, seq, JSON.stringify(item)],
      );
    // A token cut in two by the stream.
    await say(1, { kind: 'message', text: 'Le jeton ghs_abc' });
    await say(2, { kind: 'message', text: 'def123456 est refusé' });
    await say(3, { kind: 'tool', id: 't', title: 'MAIL_API_KEY=abcd npm start', status: 'failed' });
    await say(4, { kind: 'stderr', text: 'postgres://u:motdepasse@h/db' });
  });
  beforeEach(async () => {
    await db.query('delete from project_help');
    sent.length = 0;
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('shows nothing before, this project alone after, and nothing to anyone else (C1, C2)', async () => {
    for (const path of [...doors(cafe, work), ...doors(bar, elsewhere)])
      expect((await ask(ops, 'GET', path)).status, path).toBe(404);
    expect((await ask<AdminHelpResponse>(ops, 'GET', '/v1/admin/help')).json.requests).toEqual([]);

    expect((await open()).status).toBe(204);
    for (const path of doors(cafe, work)) {
      expect((await ask(ops, 'GET', path)).status, path).toBe(200);
      expect((await ask(ben, 'GET', path)).status, path).toBe(404);
    }
    for (const path of [...doors(bar, elsewhere), `/v1/shared/${cafe}/works/${elsewhere}`])
      expect((await ask(ops, 'GET', path)).status, path).toBe(404);
    expect((await ask(ben, 'GET', '/v1/admin/help')).status).toBe(403);
    expect(
      (await ask<AdminHelpResponse>(ops, 'GET', '/v1/admin/help')).json.requests,
    ).toMatchObject([{ project: cafe, owner: 'ana', reason: 'La page ne vient pas' }]);
    const read = await ask<SharedProjectResponse>(ops, 'GET', `/v1/shared/${cafe}`);
    expect(read.json.project.role).toBe('operator');
    expect(read.json.help?.reason).toBe('La page ne vient pas');
  });

  it('closes by itself, and at once when the owner says so (C3)', async () => {
    await open(1);
    await db.query("update project_help set expires_at = now() - interval '1 second'");
    for (const path of doors(cafe, work)) expect((await ask(ops, 'GET', path)).status).toBe(404);
    expect((await ask<HelpResponse>(ana, 'GET', '/v1/projects/cafe/help')).json.help).toMatchObject(
      { open: false },
    );

    // An ended request leaves its place to a new one; an open one does not.
    expect((await open()).status).toBe(204);
    expect((await open()).code).toBe('help_open');
    expect((await ask(ana, 'DELETE', '/v1/projects/cafe/help')).status).toBe(204);
    for (const path of doors(cafe, work)) expect((await ask(ops, 'GET', path)).status).toBe(404);
    expect((await ask(ops, 'PUT', `/v1/shared/${cafe}/help`, { answer: 'Trop tard' })).status).toBe(
      404,
    );
    expect((await ask(ana, 'DELETE', '/v1/projects/cafe/help')).status).toBe(404);
  });

  it('lets the operator answer, and change nothing (C4, C7)', async () => {
    await db.query('alter table journal disable trigger all');
    await db.query('delete from journal');
    await db.query('alter table journal enable trigger all');
    await open();
    expect(sent.map((s) => s.to)).toEqual(['ops@example.test']);
    expect(sent[0]!.text).toContain(`${ORIGIN}/shared/${cafe}`);
    for (const [method, path, body] of [
      ['POST', `/v1/shared/${cafe}/specs`, { request: 'Autre chose' }],
      ['POST', `/v1/shared/${cafe}/leave`, {}],
      ['GET', '/v1/projects/cafe/help', undefined],
      ['POST', '/v1/projects/cafe/help', { reason: 'Encore', days: 7 }],
      ['DELETE', '/v1/projects/cafe/help', undefined],
      ['GET', '/v1/projects/cafe/people', undefined],
      ['GET', '/v1/projects/cafe/works', undefined],
      ['GET', `/v1/works/${work}`, undefined],
      ['POST', `/v1/works/${work}/cancel`, {}],
    ] as const)
      expect((await ask(ops, method, path, body)).status, path).toBeGreaterThanOrEqual(400);
    // Row security says the same: as the operator, the owner's rows do not exist.
    await db.query('create role help_probe; grant select on project_help to help_probe');
    try {
      const as = (id: string) =>
        withAccount(db, id, async (c) => {
          await c.query('set local role help_probe');
          return c.query('select 1 from project_help');
        });
      expect((await as(ops.id)).rowCount).toBe(0);
      expect((await as(ana.id)).rowCount).toBe(1);
    } finally {
      await db.query('drop owned by help_probe; drop role help_probe');
    }

    const answer = 'Relance la spec : le service répond de nouveau.';
    expect((await ask(ops, 'PUT', `/v1/shared/${cafe}/help`, { answer })).status).toBe(204);
    expect(sent.at(-1)).toMatchObject({ to: 'ana@example.test' });
    expect(sent.at(-1)!.text).toContain(answer);
    const { json } = await ask<HelpResponse>(ana, 'GET', '/v1/projects/cafe/help');
    expect(json.help).toMatchObject({ answer, answeredBy: 'ops', open: true });

    // No mailer, or one that fails: the request stands.
    await ask(ana, 'DELETE', '/v1/projects/cafe/help');
    const { mailer } = deps;
    deps.mailer = {
      send: async () => {
        throw new Error('down');
      },
    };
    expect((await open()).status).toBe(204);
    expect(failures).toEqual(['help_mail_failed']);
    deps.mailer = null;
    await ask(ana, 'DELETE', '/v1/projects/cafe/help');
    expect((await open()).status).toBe(204);
    deps.mailer = mailer!;
    // Each request writes to people: five a day.
    for (let i = 0; i < 2; i += 1) {
      await ask(ana, 'DELETE', '/v1/projects/cafe/help');
      expect((await open()).status).toBe(204);
    }
    await ask(ana, 'DELETE', '/v1/projects/cafe/help');
    expect((await open()).code).toBe('too_many_help');
    await db.query('alter table journal disable trigger all');
    await db.query('delete from journal');
    await db.query('alter table journal enable trigger all');
  });

  it('hides keys, accounts and the repository, and writes down every look (C5, C6)', async () => {
    await open();
    for (const path of doors(cafe, work)) {
      const { text } = await ask(ops, 'GET', path);
      expect(text, path).not.toMatch(/SEALED|code\.example|abcd|motdepasse|def123456|prUrl/);
    }
    const thread = await ask<HelpThreadResponse>(ops, 'GET', `/v1/shared/${cafe}/works/${work}`);
    expect(thread.json.items.map((i) => i.item)).toMatchObject([
      { kind: 'message', text: 'Le jeton […] est refusé' },
      { kind: 'tool', title: 'MAIL_API_KEY=[…] npm start' },
      { kind: 'stderr' },
    ]);
    const works = await ask<HelpWorksResponse>(ops, 'GET', `/v1/shared/${cafe}/works`);
    expect(works.json.works).toMatchObject([{ id: work, state: 'failed', failure: 'agent_exit' }]);

    const { looks } = (await ask<HelpResponse>(ana, 'GET', '/v1/projects/cafe/help')).json;
    expect(looks.map((l) => l.what).reverse()).toEqual([
      'project',
      'plan',
      'works',
      'work',
      'work',
      'works',
    ]);
    expect(looks.every((l) => l.by === 'ops')).toBe(true);
    expect(looks.find((l) => l.what === 'work')!.ref).toBe('Une page');
  });
});
