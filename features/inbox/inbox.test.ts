import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import type { WaitingResponse } from '@pono/contracts';
import { PROJECTS_MIGRATIONS } from '@pono/projects';
import {
  createDatabase,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  type Database,
} from '@pono/platform';
import { SECRETS_MIGRATIONS } from '@pono/secrets';
import { SPECS_MIGRATIONS } from '@pono/specs';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import { WORK_MIGRATIONS } from '@pono/work';
import {
  INBOX_MIGRATIONS,
  inboxRoutes,
  mailOf,
  notifyWaiting,
  releaseKey,
  signalKey,
  goalKey,
  loopKey,
  waitingFor,
  type InboxDeps,
  type Waiting,
} from './index.ts';

const PUBLIC = 'https://pono.test';

describe('the « À décider » e-mail (027: C5)', () => {
  it('says the wait in French then English, with one link to where the person decides', () => {
    const item: Waiting = {
      kind: 'review',
      project: { slug: 'atelier', name: 'Atelier <vélo>' },
      subject: '007 « Prise en charge »',
      verdict: { pass: 3, fail: 1, total: 5 },
      since: new Date('2026-12-21T01:00:00Z'),
      resumesAt: null,
      held: null,
      path: '/projects/atelier/specs/abc',
      key: 'spec:abc:review:1',
    };
    const mail = mailOf(item, `${PUBLIC}/`);
    expect(mail.subject).toBe('À décider · Atelier <vélo> · une spec à relire / a spec to review');
    const fr = mail.text.indexOf('La PR attend ta relecture');
    const en = mail.text.indexOf('The pull request waits for your review');
    expect(fr).toBeGreaterThan(-1);
    expect(en).toBeGreaterThan(fr);
    expect(mail.text).toContain('Vérificateur : 3 critère(s) sur 5 réussi(s).');
    expect(mail.text).toContain('Verifier: 3 of 5 criteria passed.');
    expect(mail.text).toContain(`Ouvrir dans Pono : ${PUBLIC}/projects/atelier/specs/abc`);
    expect(mail.html).toContain('Atelier &lt;vélo&gt;');
    expect(mail.html).not.toContain('<vélo>');

    const limit = mailOf(
      { ...item, kind: 'limit', verdict: null, resumesAt: new Date('2026-12-21T05:34:00Z') },
      PUBLIC,
    ).text;
    expect(limit).toContain('Relance-le avec « changer »');
    expect(limit).toMatch(/à partir du 21 décembre à 05:34 UTC/);
    expect(limit).toMatch(/from December 21 at 05:34 UTC/);
  });
});

const adminUrl = process.env.PONO_TEST_DATABASE_URL;

describe.skipIf(!adminUrl)('what waits for the person, on a real Postgres (027)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  const sent: { to: string; subject: string }[] = [];
  let deps: InboxDeps;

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
      mailer: {
        send: async (message) => {
          sent.push({ to: message.to, subject: message.subject });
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

  async function person(login: string, email: string | null) {
    const { token, account } = await signIn(
      db,
      { provider: 'fake', subject: login, login, name: null, email },
      { adminLogins: [] },
    );
    await db.query("update accounts set terms_version = '2026-12-17' where id = $1", [account.id]);
    const project = await db.query<{ id: string }>(
      "insert into projects (account_id, slug, name, idea, state) values ($1, $2, $3, 'A shop', 'ready') returning id",
      [account.id, `${login}-shop`, `Shop of ${login}`],
    );
    return { cookie: `pono_session=${token}`, id: account.id, projectId: project.rows[0]!.id };
  }
  async function spec(
    who: { id: string; projectId: string },
    number: string,
    state: string,
    minutesAgo: number,
  ) {
    const found = await db.query<{ id: string }>(
      `insert into specs (project_id, account_id, number, branch, title, request, agent, state, position, updated_at)
       values ($1, $2, $3, $4, $5, 'x', 'codex', $6, 0, now() - make_interval(mins => $7)) returning id`,
      [who.projectId, who.id, number, `${number}-x`, `Spec ${number}`, state, minutesAgo],
    );
    return found.rows[0]!.id;
  }
  const list = async (cookie: string) =>
    (await (
      await app.request('/v1/me/waiting', { headers: { cookie, origin: PUBLIC } })
    ).json()) as WaitingResponse;

  it('lists specs to validate, to review, stuck and secrets asked, hers only, oldest first (C1)', async () => {
    const ana = await person('ana', 'ana@example.test');
    const bob = await person('bob', 'bob@example.test');
    const validate = await spec(ana, '002', 'proposed', 30);
    const review = await spec(ana, '003', 'to_review', 50);
    await db.query(
      `insert into verdicts (spec_id, account_id, state, items) values ($1, $2, 'done', $3)`,
      [
        review,
        ana.id,
        JSON.stringify([
          { criterion: 1, verdict: 'pass', reason: '' },
          { criterion: 2, verdict: 'unclear', reason: '' },
        ]),
      ],
    );
    const stuck = await spec(ana, '004', 'in_progress', 10);
    await db.query(
      `insert into works (project_id, account_id, agent, request, state, spec_id, kind, ended_at)
       values ($1, $2, 'codex', 'x', 'failed', $3, 'build', now() - interval '5 minutes')`,
      [ana.projectId, ana.id, stuck],
    );
    // At its usage limit without a planned relaunch: the person decides (027b). With and without a date.
    const quota = await spec(ana, '007', 'in_progress', 20);
    await db.query(
      `insert into works (project_id, account_id, agent, request, state, spec_id, kind, ended_at, resets_at)
       values ($1, $2, 'codex', 'x', 'waiting_quota', $3, 'build', now() - interval '15 minutes', '2026-12-21T05:34:00Z')`,
      [ana.projectId, ana.id, quota],
    );
    const undated = await spec(ana, '009', 'in_progress', 20);
    await db.query(
      `insert into works (project_id, account_id, agent, request, state, spec_id, kind, ended_at)
       values ($1, $2, 'codex', 'x', 'waiting_quota', $3, 'build', now() - interval '12 minutes')`,
      [ana.projectId, ana.id, undated],
    );
    // Not a wait: Pono planned the relaunch itself (037).
    const planned = await spec(ana, '010', 'in_progress', 20);
    await db.query("update specs set resume_at = '2026-12-21T06:00:00Z' where id = $1", [planned]);
    await db.query(
      `insert into works (project_id, account_id, agent, request, state, spec_id, kind, ended_at, resets_at)
       values ($1, $2, 'codex', 'x', 'waiting_quota', $3, 'build', now() - interval '11 minutes', '2026-12-21T05:34:00Z')`,
      [ana.projectId, ana.id, planned],
    );
    // Not a wait: Pono starts it itself in a window (035).
    const own = await spec(ana, '011', 'proposed', 70);
    await db.query("update specs set starts_at = now() + interval '3 hours' where id = $1", [own]);
    await db.query("update specs set held = 'budget' where id = $1", [validate]);
    // Not a wait: a delivered build whose check still runs.
    const checking = await spec(ana, '008', 'in_progress', 25);
    await db.query(
      `insert into works (project_id, account_id, agent, request, state, spec_id, kind, ended_at, created_at)
       values ($1, $2, 'codex', 'x', 'done', $3, 'build', now() - interval '20 minutes', now() - interval '25 minutes'),
              ($1, $2, 'claude', 'x', 'running', $3, 'verify', null, now() - interval '19 minutes')`,
      [ana.projectId, ana.id, checking],
    );
    // Not stuck either: queued behind another spec, no work yet.
    await spec(ana, '005', 'in_progress', 1);
    await spec(ana, '006', 'validated', 60);
    await db.query(
      `insert into secret_requests (project_id, account_id, name, scope, reason, source, created_at)
       values ($1, $2, 'MAIL_API_KEY', 'development', 'mail', 'agent', now() - interval '40 minutes')`,
      [ana.projectId, ana.id],
    );
    await spec(bob, '002', 'proposed', 90);

    const seen = await list(ana.cookie);
    expect(seen.items.map((i) => [i.kind, i.subject])).toEqual([
      ['review', '003 « Spec 003 »'],
      ['secret', 'MAIL_API_KEY'],
      ['validate', '002 « Spec 002 »'],
      ['limit', '007 « Spec 007 »'],
      ['limit', '009 « Spec 009 »'],
      ['stuck', '004 « Spec 004 »'],
    ]);
    expect(seen.items.map((i) => i.held)).toEqual([null, null, 'budget', null, null, null]);
    expect(seen.items.map((i) => i.resumesAt)).toEqual([
      null,
      null,
      null,
      '2026-12-21T05:34:00.000Z',
      null,
      null,
    ]);
    sent.length = 0;
    expect(await notifyWaiting(deps, { accountId: ana.id, specId: quota })).toBe('sent');
    expect(await notifyWaiting(deps, { accountId: ana.id, specId: quota })).toBe('skipped');
    expect(sent.map((s) => s.subject)).toEqual([
      'À décider · Shop of ana · agent à sa limite / agent at its limit',
    ]);
    expect(seen.items[0]).toMatchObject({
      verdict: { pass: 1, fail: 0, total: 2 },
      path: `/projects/ana-shop/specs/${review}`,
      project: { slug: 'ana-shop', name: 'Shop of ana' },
    });
    expect(seen.items.find((i) => i.kind === 'validate')!.path).toBe(
      `/projects/ana-shop/specs/${validate}`,
    );
    expect(seen.mail).toEqual({ enabled: true, available: true });
    expect((await list(bob.cookie)).items.map((i) => i.subject)).toEqual(['002 « Spec 002 »']);
    expect((await app.request('/v1/me/waiting', { headers: { origin: PUBLIC } })).status).toBe(401);
  });

  it('leaves out a good spec that only waits for the checks of the code host (057)', async () => {
    const pia = await person('pia', 'pia@example.test');
    const id = await spec(pia, '002', 'to_review', 5);
    expect((await list(pia.cookie)).items).toHaveLength(1);
    await db.query('update specs set accept_by = now() where id = $1', [id]);
    expect((await list(pia.cookie)).items).toEqual([]);
  });

  it('sends one e-mail per wait, none when off, without address or without mailer (C2, C4)', async () => {
    const cy = await person('cy', 'cy@example.test');
    const id = await spec(cy, '002', 'proposed', 5);
    expect(await notifyWaiting(deps, { accountId: cy.id, specId: id })).toBe('sent');
    expect(await notifyWaiting(deps, { accountId: cy.id, specId: id })).toBe('skipped');
    expect(sent.filter((m) => m.to === 'cy@example.test')).toHaveLength(1);
    expect(sent.at(-1)!.subject).toContain('Shop of cy');

    // Off: the switch is kept on the account.
    const off = await app.request('/v1/me/waiting/mail', {
      method: 'PUT',
      headers: { cookie: cy.cookie, origin: PUBLIC, 'content-type': 'application/json' },
      body: JSON.stringify({ enabled: false }),
    });
    expect(((await off.json()) as { mail: unknown }).mail).toEqual({
      enabled: false,
      available: true,
    });
    const other = await spec(cy, '003', 'proposed', 1);
    expect(await notifyWaiting(deps, { accountId: cy.id, specId: other })).toBe('skipped');

    // No address, no mailer, or a mailer that fails: nothing breaks.
    const dee = await person('dee', null);
    const hers = await spec(dee, '002', 'proposed', 1);
    expect(await notifyWaiting(deps, { accountId: dee.id, specId: hers })).toBe('skipped');
    expect((await list(dee.cookie)).mail).toEqual({ enabled: true, available: false });
    const eve = await person('eve', 'eve@example.test');
    const eves = await spec(eve, '002', 'proposed', 1);
    expect(
      await notifyWaiting({ ...deps, mailer: null }, { accountId: eve.id, specId: eves }),
    ).toBe('skipped');
    const failures: string[] = [];
    const failing: InboxDeps = {
      ...deps,
      mailer: {
        send: async () => {
          throw new Error('refused');
        },
      },
      onFailure: (code) => failures.push(code),
    };
    expect(await notifyWaiting(failing, { accountId: eve.id, specId: eves })).toBe('skipped');
    expect(failures).toEqual(['inbox_mail_failed']);
    // A spec that no longer waits sends nothing.
    const merged = await spec(eve, '003', 'on_staging', 1);
    expect(await notifyWaiting(deps, { accountId: eve.id, specId: merged })).toBe('skipped');
  });

  it('counts a failed test release among the waits, one e-mail for it (025: C9)', async () => {
    const fay = await person('fay', 'fay@example.test');
    const failed: Waiting = {
      kind: 'release',
      project: { slug: 'atelier', name: 'Atelier' },
      subject: 'atelier-test.example',
      verdict: null,
      since: new Date('2026-12-23T01:00:00Z'),
      resumesAt: null,
      held: null,
      path: '/projects/atelier?tab=publish',
      key: releaseKey('r1'),
    };
    const told: string[] = [];
    const with025: InboxDeps = {
      ...deps,
      others: async (id) => (id === fay.id ? [failed] : []),
      mailer: { send: async (m) => void told.push(`${m.to} ${m.text}`) },
    };
    expect(await waitingFor(with025, fay.id)).toEqual([failed]);
    expect(await waitingFor(with025, crypto.randomUUID())).toEqual([]);
    expect(await notifyWaiting(with025, { accountId: fay.id, releaseId: 'r1' })).toBe('sent');
    expect(await notifyWaiting(with025, { accountId: fay.id, releaseId: 'r1' })).toBe('skipped');
    expect(told).toHaveLength(1);
    expect(told[0]).toContain('La publication ne s’est pas terminée');
    expect(told[0]).toContain('/projects/atelier?tab=publish');
    // A problem online: told once, and again only when it comes back (028).
    const at = (since: string): InboxDeps => ({
      ...with025,
      others: async () => [
        {
          ...failed,
          kind: 'signal',
          key: signalKey('s1', new Date(since)),
          since: new Date(since),
        },
      ],
    });
    const event = { accountId: fay.id, signalId: 's1' };
    expect(await notifyWaiting(at('2026-12-23T02:00:00Z'), event)).toBe('sent');
    expect(await notifyWaiting(at('2026-12-23T02:00:00Z'), event)).toBe('skipped');
    expect(await notifyWaiting(at('2026-12-24T02:00:00Z'), event)).toBe('sent');
    expect(told.at(-1)).toContain('Ton application en ligne a un problème');
    // A loop that speaks: told once each time (042).
    const spoke = (since: string): InboxDeps => ({
      ...with025,
      others: async () => [
        { ...failed, kind: 'loop', subject: 'Visiteurs · 40', key: loopKey('l1', new Date(since)) },
      ],
    });
    const loop = { accountId: fay.id, loopId: 'l1' };
    expect(await notifyWaiting(spoke('2026-12-23T06:00:00Z'), loop)).toBe('sent');
    expect(await notifyWaiting(spoke('2026-12-23T06:00:00Z'), loop)).toBe('skipped');
    expect(await notifyWaiting(spoke('2026-12-24T06:00:00Z'), loop)).toBe('sent');
    expect(told.at(-1)).toContain('Visiteurs · 40');
    // A goal that ended: told once (043).
    const ended: InboxDeps = {
      ...with025,
      others: async () => [
        {
          ...failed,
          kind: 'goal',
          subject: 'Inscriptions · 52',
          key: goalKey('g1', new Date('2026-12-24T06:00:00Z')),
        },
      ],
    };
    const goal = { accountId: fay.id, goalId: 'g1' };
    expect(await notifyWaiting(ended, goal)).toBe('sent');
    expect(await notifyWaiting(ended, goal)).toBe('skipped');
    expect(told.at(-1)).toContain('Inscriptions · 52');
  });
});
