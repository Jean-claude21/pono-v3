import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import { PROJECTS_MIGRATIONS } from '@pono/projects';
import {
  createDatabase,
  createVault,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  withAccount,
  withSystem,
  type Database,
} from '@pono/platform';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import type { SecretsResponse } from '@pono/contracts';
import {
  checkHost,
  checkName,
  checkValue,
  developmentSecrets,
  envCheckCommand,
  envFile,
  envMismatches,
  requestSecret,
  SECRET_LIMIT,
  secretValues,
  secretsNote,
  SECRETS_MIGRATIONS,
  secretsRoutes,
  type SecretsDeps,
} from './index.ts';

describe('secret names, values, services and the sh file (021)', () => {
  it('takes upper-case names and refuses those of the sandbox, Pono and the agents (C2)', () => {
    expect(checkName(' MAIL_API_KEY ')).toEqual({ ok: true, name: 'MAIL_API_KEY' });
    for (const bad of ['mail_key', '1KEY', 'K', 'MAIL-KEY', 'A B', 'KEY;rm', ''])
      expect(checkName(bad), bad).toEqual({ ok: false, code: 'secret_name_invalid' });
    for (const reserved of [
      'PATH',
      'HOME',
      'DATABASE_URL',
      'PONO_X',
      'ANTHROPIC_API_KEY',
      'OPENAI_BASE_URL',
      'CODEX_HOME',
      'NODE_OPTIONS',
    ])
      expect(checkName(reserved), reserved).toEqual({ ok: false, code: 'secret_name_reserved' });
  });

  it('refuses an empty, too long or NUL value (C2)', () => {
    expect(checkValue('re_123')).toEqual({ ok: true });
    expect(checkValue('  ')).toEqual({ ok: false, code: 'secret_value_empty' });
    expect(checkValue('x'.repeat(8 * 1024 + 1))).toEqual({
      ok: false,
      code: 'secret_value_too_long',
    });
    expect(checkValue('a\0b')).toEqual({ ok: false, code: 'secret_value_invalid' });
  });

  it('takes a public host name, from an address too, and refuses private ones', () => {
    expect(checkHost('')).toEqual({ ok: true, host: null });
    expect(checkHost('API.Mail.Example')).toEqual({ ok: true, host: 'api.mail.example' });
    expect(checkHost('https://api.example.com/v1/send')).toEqual({
      ok: true,
      host: 'api.example.com',
    });
    for (const bad of [
      'localhost',
      '127.0.0.1',
      '10.0.0.2',
      'db.internal',
      'printer.local',
      'a',
      'x y.com',
      'evil.com;rm',
    ])
      expect(checkHost(bad).ok, bad).toBe(false);
  });

  it('writes every value single-quoted and reads back each length (C4)', () => {
    const file = envFile({ B: "it's", A: 'a&b' });
    expect(file).toContain(`export A='a&b'`);
    expect(file).toContain(`export B='it'\\''s'`);
    expect(file.indexOf('export A')).toBeLessThan(file.indexOf('export B'));
    expect(envCheckCommand('~/pono/app.env', ['A', 'bad name'])).not.toContain('bad name');
    expect(envMismatches('A 3\nB 4\napp-env-ok\n', { A: 'a&b', B: "it's" })).toEqual([]);
    expect(envMismatches('A 1\napp-env-ok\n', { A: 'a&b', B: 'x' })).toEqual(['A', 'B']);
  });

  it('names the secrets to the agent, never their values', () => {
    const note = secretsNote(['MAIL_API_KEY'], '~/pono/app.env');
    expect(note).toContain('MAIL_API_KEY');
    expect(note).toContain('request_secret');
    expect(secretsNote([], '~/pono/app.env')).toContain('no application secret');
  });

  // The file as sh reads it: run where a POSIX shell exists (CI, Git Bash).
  const sh = (() => {
    try {
      execFileSync('sh', ['-c', 'true']);
      return true;
    } catch {
      return false;
    }
  })();
  it.skipIf(!sh)(
    'a value with &, $, quotes, back-slashes and new lines arrives whole in sh (C4)',
    () => {
      const variables = {
        DB_LIKE: 'postgres://u:p@h/db?sslmode=require&channel_binding=require',
        TRICKY: `it's "$HOME" \`whoami\` \\n $(id) ;|& é`,
        MULTI: '-----BEGIN KEY-----\nabc\n-----END KEY-----\n',
      };
      const dir = mkdtempSync(join(tmpdir(), 'pono-env-'));
      try {
        const path = join(dir, 'app.env').replace(/\\/g, '/');
        writeFileSync(path, envFile(variables));
        const out = execFileSync('sh', [
          '-c',
          envCheckCommand(path, Object.keys(variables)),
        ]).toString();
        expect(out).toContain('app-env-ok');
        expect(envMismatches(out, variables)).toEqual([]);
        const tricky = execFileSync('sh', ['-c', `. ${path} && printf %s "$TRICKY"`]).toString();
        expect(tricky).toBe(variables.TRICKY);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
  );
});

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';

describe.skipIf(!adminUrl)('secrets on a real Postgres (021)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  let deps: SecretsDeps;
  const changes: string[] = [];

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      PROJECTS_MIGRATIONS,
      SECRETS_MIGRATIONS,
    ]);
    deps = {
      db,
      vault: createVault(randomBytes(32).toString('base64')),
      onChanged: async (p) => {
        changes.push(p.projectId);
      },
    };
    app = new Hono();
    app.route('/', secretsRoutes({ deps, publicUrl: PUBLIC }));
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
    const project = await db.query<{ id: string }>(
      "insert into projects (account_id, slug, name, idea, state) values ($1, $2, $3, 'A shop', 'ready') returning id",
      [account.id, slug, slug],
    );
    return { cookie: `pono_session=${token}`, account, projectId: project.rows[0]!.id };
  }
  const call = (cookie: string, method: string, path: string, body?: unknown) =>
    app.request(path, {
      method,
      headers: { cookie, origin: PUBLIC, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

  it('keeps a secret sealed, lists names only, replaces and removes it (C1, C3)', async () => {
    const ana = await person('ana', 'bakery');
    const value = 're_live_' + randomBytes(12).toString('hex');
    const given = await call(ana.cookie, 'PUT', '/v1/projects/bakery/secrets/MAIL_API_KEY', {
      value,
      host: 'https://api.mail.example/v1',
    });
    expect(given.status).toBe(200);
    expect(JSON.stringify(await given.json())).not.toContain(value);
    const listed = (await (
      await call(ana.cookie, 'GET', '/v1/projects/bakery/secrets')
    ).json()) as SecretsResponse;
    expect(listed.secrets).toEqual([
      expect.objectContaining({
        name: 'MAIL_API_KEY',
        scope: 'development',
        host: 'api.mail.example',
      }),
    ]);
    expect(JSON.stringify(listed)).not.toContain(value);
    const stored = await withSystem(db, (c) =>
      c.query<{ sealed: string }>('select sealed from app_secrets'),
    );
    expect(stored.rows[0]!.sealed).not.toContain(value);
    expect(changes).toContain(ana.projectId);

    // Replaced: the new value only; a production value of the same name stays apart.
    await call(ana.cookie, 'PUT', '/v1/projects/bakery/secrets/MAIL_API_KEY', {
      value: 'second-value-1',
    });
    await call(ana.cookie, 'PUT', '/v1/projects/bakery/secrets/MAIL_API_KEY', {
      value: 'production-value-1',
      scope: 'production',
    });
    const dev = await developmentSecrets(deps, ana.account.id, ana.projectId);
    expect(dev.variables).toEqual({ MAIL_API_KEY: 'second-value-1' });
    expect(dev.hosts).toEqual([]);
    expect((await secretValues(deps, ana.account.id, ana.projectId)).sort()).toEqual([
      'production-value-1',
      'second-value-1',
    ]);

    const removed = await call(
      ana.cookie,
      'DELETE',
      '/v1/projects/bakery/secrets/MAIL_API_KEY?scope=production',
    );
    expect(removed.status).toBe(204);
    expect(await secretValues(deps, ana.account.id, ana.projectId)).toEqual(['second-value-1']);

    // The journal names the secret and its scope, never a value.
    const journal = await withSystem(db, (c) =>
      c.query<{ kind: string; data: unknown }>(
        "select kind, data from journal where kind like 'secret.%' order by id",
      ),
    );
    expect(journal.rows.map((r) => r.kind)).toEqual([
      'secret.given',
      'secret.replaced',
      'secret.given',
      'secret.removed',
    ]);
    const text = JSON.stringify(journal.rows);
    for (const v of [value, 'second-value-1', 'production-value-1']) expect(text).not.toContain(v);
  });

  it('refuses bad names, values, services and more than the limit, with a precise code (C2)', async () => {
    const bea = await person('bea', 'florist');
    const code = async (name: string, body: unknown) =>
      (
        (await (
          await call(bea.cookie, 'PUT', `/v1/projects/florist/secrets/${name}`, body)
        ).json()) as {
          error: { code: string };
        }
      ).error.code;
    expect(await code('mail_key', { value: 'x' })).toBe('secret_name_invalid');
    expect(await code('DATABASE_URL', { value: 'x' })).toBe('secret_name_reserved');
    expect(await code('MAIL_KEY', { value: ' ' })).toBe('secret_value_empty');
    expect(await code('MAIL_KEY', { value: 'x'.repeat(9000) })).toBe('secret_value_too_long');
    expect(await code('MAIL_KEY', { value: 'x', scope: 'staging' })).toBe('secret_scope_invalid');
    expect(await code('MAIL_KEY', { value: 'x', host: 'localhost' })).toBe('secret_host_invalid');
    for (let i = 0; i < SECRET_LIMIT; i += 1)
      expect(
        (await call(bea.cookie, 'PUT', `/v1/projects/florist/secrets/KEY_${i}`, { value: 'v' }))
          .status,
      ).toBe(200);
    expect(await code('ONE_MORE', { value: 'v' })).toBe('secrets_full');
    // Replacing one at the limit is still allowed.
    expect(
      (await call(bea.cookie, 'PUT', '/v1/projects/florist/secrets/KEY_0', { value: 'w' })).status,
    ).toBe(200);
  });

  it("never shows a project's secrets to another account (C3, RLS)", async () => {
    const cleo = await person('cleo', 'garage');
    await call(cleo.cookie, 'PUT', '/v1/projects/garage/secrets/PAY_KEY', {
      value: 'cleo-secret-1',
    });
    const dan = await person('dan', 'dairy');
    expect((await call(dan.cookie, 'GET', '/v1/projects/garage/secrets')).status).toBe(404);
    expect((await call(dan.cookie, 'DELETE', '/v1/projects/garage/secrets/PAY_KEY')).status).toBe(
      404,
    );
    const seen = await withAccount(db, dan.account.id, async (c) => {
      await c.query(`set local role ${test.restrictedRole}`);
      const secrets = await c.query('select * from app_secrets');
      const requests = await c.query('select * from secret_requests');
      return secrets.rowCount! + requests.rowCount!;
    });
    expect(seen).toBe(0);
    // A sealed value copied onto another project does not open: the context binds it.
    await db.query(
      `insert into app_secrets (project_id, account_id, name, scope, sealed)
       select $1, $2, name, scope, sealed from app_secrets where project_id = $3`,
      [dan.projectId, dan.account.id, cleo.projectId],
    );
    expect(await developmentSecrets(deps, dan.account.id, dan.projectId)).toEqual({
      variables: {},
      hosts: [],
    });
  });

  it('records a request once, closes it when given, says when already given (C6)', async () => {
    const eva = await person('eva', 'potter');
    const project = { accountId: eva.account.id, projectId: eva.projectId, slug: 'potter' };
    // Asked by the agent, the inbox is told once (027, C2); asked in the chat, not.
    const asked: string[] = [];
    deps.onAsked = async (event) => {
      asked.push(event.secretRequestId);
    };
    const ask = () =>
      requestSecret(deps, project, {
        name: 'MAIL_API_KEY',
        reason: 'Pour envoyer les demandes du formulaire',
        host: 'api.mail.example',
        source: 'agent',
      });
    expect((await ask()).state).toBe('asked');
    expect((await ask()).state).toBe('already_asked');
    let listed = (await (
      await call(eva.cookie, 'GET', '/v1/projects/potter/secrets')
    ).json()) as SecretsResponse;
    expect(listed.requests).toEqual([
      expect.objectContaining({ name: 'MAIL_API_KEY', source: 'agent', host: 'api.mail.example' }),
    ]);
    await call(eva.cookie, 'PUT', '/v1/projects/potter/secrets/MAIL_API_KEY', {
      value: 'eva-mail-key-1',
      host: 'api.mail.example',
    });
    listed = (await (
      await call(eva.cookie, 'GET', '/v1/projects/potter/secrets')
    ).json()) as SecretsResponse;
    expect(listed.requests).toEqual([]);
    expect((await ask()).state).toBe('given');
    expect((await developmentSecrets(deps, eva.account.id, eva.projectId)).hosts).toEqual([
      'api.mail.example',
    ]);

    // A request can be dismissed without giving anything.
    expect(asked).toHaveLength(1);
    await requestSecret(deps, project, { name: 'PAY_KEY', source: 'assistant' });
    expect(asked).toHaveLength(1);
    delete deps.onAsked;
    listed = (await (
      await call(eva.cookie, 'GET', '/v1/projects/potter/secrets')
    ).json()) as SecretsResponse;
    const id = listed.requests[0]!.id;
    expect(
      (await call(eva.cookie, 'DELETE', `/v1/projects/potter/secrets/requests/${id}`)).status,
    ).toBe(204);
    listed = (await (
      await call(eva.cookie, 'GET', '/v1/projects/potter/secrets')
    ).json()) as SecretsResponse;
    expect(listed.requests).toEqual([]);
  });
});
