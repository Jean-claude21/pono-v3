import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import { AUTONOMY_MIGRATIONS } from '@pono/autonomy';
import { BENCH_MIGRATIONS } from '@pono/bench';
import { CONNECTOR_MIGRATIONS } from '@pono/connector';
import { IMAGES_MIGRATIONS } from '@pono/images';
import { INBOX_MIGRATIONS } from '@pono/inbox';
import { KEYS_MIGRATIONS } from '@pono/keys';
import { MEMBERS_MIGRATIONS } from '@pono/members';
import { METHODS_MIGRATIONS } from '@pono/methods';
import { MONITORING_MIGRATIONS } from '@pono/monitoring';
import {
  createDatabase,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  withSystem,
  type Database,
} from '@pono/platform';
import { PROJECTS_MIGRATIONS } from '@pono/projects';
import { ROADMAP_MIGRATIONS } from '@pono/roadmap';
import { SECRETS_MIGRATIONS } from '@pono/secrets';
import { SPECS_MIGRATIONS } from '@pono/specs';
import { LOAD_MIGRATIONS } from '@pono/load';
import { STEPS_MIGRATIONS } from '@pono/steps';
import { TOOLS_MIGRATIONS } from '@pono/tools';
import { LIBRARY_MIGRATIONS } from '@pono/library';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import { WORK_MIGRATIONS } from '@pono/work';
import { RELEASES_MIGRATIONS } from '@pono/releases';
import { GOALS_MIGRATIONS } from '@pono/goals';
import { BELLS_MIGRATIONS } from '@pono/bells';
import { INSTRUCTIONS_MIGRATIONS } from '@pono/instructions';
import { LOOPS_MIGRATIONS } from '@pono/loops';
import { MEASURES_MIGRATIONS } from '@pono/measures';
import { SIGNALS_MIGRATIONS } from '@pono/signals';
import {
  accountData,
  confirmsLogin,
  COPIED,
  copyName,
  dataByLink,
  dataLink,
  deleteAccount,
  PRIVACY_MIGRATIONS,
  privacyRoutes,
  pruneJournal,
  resetPruneClock,
  SECRET_COLUMN,
  SKIPPED,
  type PrivacyDeps,
} from './index.ts';

const PUBLIC = 'https://pono.test';

describe('the copy and the confirmation (031)', () => {
  it('names the copy by login and day, and reads the login written by the person', () => {
    expect(copyName('Ana', new Date('2026-12-21T10:00:00Z'))).toBe('pono-Ana-2026-12-21.json');
    expect(copyName('a/b"c', new Date('2026-12-21T10:00:00Z'))).toBe('pono-a-b-c-2026-12-21.json');
    expect(confirmsLogin(' ana ', 'Ana')).toBe(true);
    expect(confirmsLogin('anna', 'Ana')).toBe(false);
    expect(confirmsLogin(undefined, 'Ana')).toBe(false);
  });
  it('never names a column that would carry a secret', () => {
    for (const part of COPIED)
      for (const column of part.columns) expect(column, part.table).not.toMatch(SECRET_COLUMN);
  });
});

const adminUrl = process.env.PONO_TEST_DATABASE_URL;

describe.skipIf(!adminUrl)('the person’s rights on a real Postgres (031)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  const removed: { slug: string; repository: boolean }[] = [];
  let deps: PrivacyDeps;

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      KEYS_MIGRATIONS,
      METHODS_MIGRATIONS,
      PROJECTS_MIGRATIONS,
      WORK_MIGRATIONS,
      SPECS_MIGRATIONS,
      STEPS_MIGRATIONS,
      LOAD_MIGRATIONS,
      ROADMAP_MIGRATIONS,
      AUTONOMY_MIGRATIONS,
      INBOX_MIGRATIONS,
      IMAGES_MIGRATIONS,
      SECRETS_MIGRATIONS,
      TOOLS_MIGRATIONS,
      LIBRARY_MIGRATIONS,
      RELEASES_MIGRATIONS,
      SIGNALS_MIGRATIONS,
      MEASURES_MIGRATIONS,
      LOOPS_MIGRATIONS,
      INSTRUCTIONS_MIGRATIONS,
      BELLS_MIGRATIONS,
      GOALS_MIGRATIONS,
      MEMBERS_MIGRATIONS,
      CONNECTOR_MIGRATIONS,
      MONITORING_MIGRATIONS,
      BENCH_MIGRATIONS,
      PRIVACY_MIGRATIONS,
    ]);
    deps = {
      db,
      publicUrl: PUBLIC,
      // Stands for 022b's deleteProject: here, only the rows.
      removeProject: async (person, slug, repository) => {
        removed.push({ slug, repository });
        await db.query('delete from projects where account_id = $1 and slug = $2', [
          person.id,
          slug,
        ]);
        return { repositoryDeleted: repository };
      },
    };
    app = new Hono();
    app.route('/', privacyRoutes({ deps }));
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
      {
        provider: 'fake',
        subject: `${login}-id`,
        login,
        name: login,
        email: `${login}@example.test`,
      },
      { adminLogins: [] },
    );
    const project = await db.query<{ id: string }>(
      "insert into projects (account_id, slug, name, idea, state) values ($1, $2, $3, 'A shop', 'ready') returning id",
      [account.id, `${login}-shop`, `Shop of ${login}`],
    );
    const projectId = project.rows[0]!.id;
    // Values that must never leave: sealed keys and hashes.
    await db.query(
      "insert into agent_connections (account_id, agent, sealed) values ($1, 'claude', 'SEALED-AGENT')",
      [account.id],
    );
    await db.query(
      "insert into account_grants (account_id, provider, sealed) values ($1, 'code-host', 'SEALED-GRANT')",
      [account.id],
    );
    await db.query(
      `insert into app_secrets (project_id, account_id, name, scope, sealed)
       values ($1, $2, 'MAIL_API_KEY', 'development', 'SEALED-SECRET')`,
      [projectId, account.id],
    );
    await db.query(
      `insert into project_resources (project_id, account_id, step, external_id, sealed)
       values ($1, $2, 'database_production', 'db-1', 'SEALED-DATABASE')`,
      [projectId, account.id],
    );
    await db.query(
      "insert into calendars (project_id, account_id, token_hash, locale) values ($1, $2, $3, 'fr')",
      [projectId, account.id, `HASH-CALENDAR-${login}`],
    );
    await db.query(
      `insert into specs (project_id, account_id, number, branch, title, request, agent, state, position)
       values ($1, $2, '001', '001-contact', 'Contact page', 'A contact page', 'codex', 'proposed', 0)`,
      [projectId, account.id],
    );
    await db.query(
      "insert into journal (account_id, actor, kind, subject) values ($1, $2, 'project.created', $3)",
      [account.id, login, `${login}-shop`],
    );
    return { cookie: `pono_session=${token}`, id: account.id, login, projectId, token };
  }

  it('copies or skips with a reason every table that holds an account (C1)', async () => {
    const tables = await db.query<{ table_name: string }>(
      `select distinct table_name from information_schema.columns
       where table_schema = 'public' and column_name = 'account_id'`,
    );
    const known = new Set([...COPIED.map((p) => p.table), ...Object.keys(SKIPPED)]);
    expect(tables.rows.map((r) => r.table_name).filter((t) => !known.has(t))).toEqual([]);
    for (const part of COPIED) {
      const columns = await db.query<{ column_name: string }>(
        `select column_name from information_schema.columns where table_schema = 'public' and table_name = $1`,
        [part.table],
      );
      const present = new Set(columns.rows.map((r) => r.column_name));
      expect(
        [...part.columns, ...(part.sizes ?? [])].filter((c) => !present.has(c)),
        part.table,
      ).toEqual([]);
      // An image is never copied: only its size.
      expect(part.columns, part.table).not.toContain('bytes');
    }
  });

  it('gives her data, hers only, and never a sealed value or a hash (C1)', async () => {
    const ana = await person('ana');
    await person('bob');
    const copy = await accountData(deps, ana.id);
    const text = JSON.stringify(copy);
    expect(text).not.toMatch(/SEALED-|HASH-/);
    expect(text).not.toContain(ana.token);
    expect(text).not.toContain('bob');
    expect(copy.account).toMatchObject({ login: 'ana', email: 'ana@example.test' });
    expect((copy.projects as { slug: string }[]).map((p) => p.slug)).toEqual(['ana-shop']);
    expect((copy.specs as { title: string }[]).map((s) => s.title)).toEqual(['Contact page']);
    expect((copy.app_secrets as { name: string }[]).map((s) => s.name)).toEqual(['MAIL_API_KEY']);
    expect((copy.agents as { agent: string }[]).map((s) => s.agent)).toEqual(['claude']);
    expect((copy.journal as { kind: string }[]).map((s) => s.kind)).toContain('project.created');
    expect(copy.sessions).toHaveLength(1);

    const response = await app.request('/v1/me/data', { headers: { cookie: ana.cookie } });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-disposition')).toMatch(/pono-ana-\d{4}-\d{2}-\d{2}\.json/);
    expect(((await response.json()) as { account: { login: string } }).account.login).toBe('ana');
    expect((await app.request('/v1/me/data')).status).toBe(401);
  });

  it('gives a member what is theirs on a project of someone else, and nothing more (039)', async () => {
    const [owner, member] = [await person('gil'), await person('hana')];
    await db.query(
      `insert into project_members (project_id, account_id, member_id, role)
       values ($1, $2, $3, 'contributor')`,
      [owner.projectId, owner.id, member.id],
    );
    await db.query(
      `insert into specs (project_id, account_id, number, branch, title, request, agent, state, position, proposed_by, proposed_member)
       values ($1, $2, '002', '002-menu', 'Menu', 'A menu', 'codex', 'proposed', 1, 'member', $3)`,
      [owner.projectId, owner.id, member.id],
    );
    const copy = await accountData(deps, member.id);
    expect(copy.shared_with_me).toMatchObject([
      { project_id: owner.projectId, role: 'contributor' },
    ]);
    expect((copy.my_proposals as { title: string }[]).map((s) => s.title)).toEqual(['Menu']);
    expect((copy.specs as { title: string }[]).map((s) => s.title)).toEqual(['Contact page']);
    expect(copy.project_members).toEqual([]);
    expect((await accountData(deps, owner.id)).project_members).toHaveLength(1);
  });

  it('opens the chat link once, for ten minutes, for its account only (C2)', async () => {
    const cleo = await person('cleo');
    const link = await dataLink(deps, cleo.id);
    expect(link.startsWith(`${PUBLIC}/v1/data/`)).toBe(true);
    const token = link.split('/').pop()!;
    const first = await app.request(`/v1/data/${token}`);
    expect(first.status).toBe(200);
    expect(((await first.json()) as { account: { login: string } }).account.login).toBe('cleo');
    expect((await app.request(`/v1/data/${token}`)).status).toBe(404);
    const late = (await dataLink(deps, cleo.id)).split('/').pop()!;
    await db.query(
      "update data_links set expires_at = now() - interval '1 second' where used_at is null",
    );
    await expect(dataByLink(deps, late)).rejects.toMatchObject({ code: 'not_found' });
    expect((await app.request('/v1/data/not-a-token')).status).toBe(404);
  });

  it('deletes the account on her login, never while an agent works, repositories kept unless asked (C3, C4)', async () => {
    const dan = await person('dan');
    const eve = await person('eve');
    const wrong = await app.request('/v1/me/account', {
      method: 'DELETE',
      headers: { cookie: dan.cookie, 'content-type': 'application/json', origin: PUBLIC },
      body: JSON.stringify({ confirm: 'eve' }),
    });
    expect(wrong.status).toBe(400);
    expect(((await wrong.json()) as { error: { code: string } }).error.code).toBe(
      'confirmation_mismatch',
    );
    await db.query(
      `insert into works (project_id, account_id, agent, request, state, kind)
       values ($1, $2, 'codex', 'x', 'running', 'build')`,
      [dan.projectId, dan.id],
    );
    await expect(deleteAccount(deps, dan, { confirm: 'dan' })).rejects.toMatchObject({
      code: 'work_running',
    });
    await db.query("update works set state = 'done', ended_at = now() where account_id = $1", [
      dan.id,
    ]);

    const done = await app.request('/v1/me/account', {
      method: 'DELETE',
      headers: { cookie: dan.cookie, 'content-type': 'application/json', origin: PUBLIC },
      body: JSON.stringify({ confirm: 'Dan' }),
    });
    expect(done.status).toBe(200);
    expect(await done.json()).toEqual({ projects: 1, repositoriesDeleted: 0 });
    expect(done.headers.get('set-cookie')).toMatch(/pono_session=;/);
    expect(removed).toContainEqual({ slug: 'dan-shop', repository: false });
    for (const table of ['accounts', 'journal', 'agent_connections', 'account_grants', 'specs']) {
      const left = await db.query(
        `select 1 from ${table} where ${table === 'accounts' ? 'id' : 'account_id'} = $1`,
        [dan.id],
      );
      expect(left.rowCount, table).toBe(0);
    }
    expect((await app.request('/v1/me/data', { headers: { cookie: dan.cookie } })).status).toBe(
      401,
    );
    // The other account is untouched.
    expect((await accountData(deps, eve.id)).projects).toHaveLength(1);

    await deleteAccount(deps, eve, { confirm: 'eve', repositories: true });
    expect(removed).toContainEqual({ slug: 'eve-shop', repository: true });
  });

  it('keeps the journal twelve months, pruned at most once a day (C5)', async () => {
    const fay = await person('fay');
    await db.query(
      `insert into journal (account_id, actor, kind, at) values
         ($1, 'fay', 'old.line', now() - interval '13 months'),
         ($1, 'fay', 'recent.line', now() - interval '11 months')`,
      [fay.id],
    );
    resetPruneClock();
    const now = Date.now();
    expect(await pruneJournal(deps, now)).toBeGreaterThanOrEqual(1);
    const kinds = (
      await db.query<{ kind: string }>('select kind from journal where account_id = $1', [fay.id])
    ).rows.map((r) => r.kind);
    expect(kinds).toContain('recent.line');
    expect(kinds).not.toContain('old.line');
    // Still append-only for the rest: a recent line of a live account, any update, any scope.
    const system = (sql: string) => withSystem(db, (c) => c.query(sql, [fay.id]));
    await expect(system('delete from journal where account_id = $1')).rejects.toThrow(
      /append-only/,
    );
    await expect(
      system("update journal set kind = 'changed' where account_id = $1"),
    ).rejects.toThrow(/append-only/);
    await expect(
      db.query("delete from journal where account_id = $1 and kind = 'recent.line'", [fay.id]),
    ).rejects.toThrow(/append-only/);
    expect(await pruneJournal(deps, now + 60_000)).toBeNull();
    expect(await pruneJournal(deps, now + 25 * 60 * 60 * 1000)).toBe(0);
  });
});
