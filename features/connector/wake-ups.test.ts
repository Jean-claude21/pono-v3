import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import { BELLS_MIGRATIONS, createBellsMemory } from '@pono/bells';
import {
  createDatabase,
  PLATFORM_MIGRATIONS,
  runMigrations,
  withSystem,
  type Database,
} from '@pono/platform';
import { PROJECTS_MIGRATIONS } from '@pono/projects';
import { SECRETS_MIGRATIONS } from '@pono/secrets';
import { SPECS_MIGRATIONS } from '@pono/specs';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import { answeredSpecs, TOOLS_MIGRATIONS } from '@pono/tools';
import { WORK_MIGRATIONS } from '@pono/work';
import { callTool, type ConnectorDeps } from './tools.ts';

const adminUrl = process.env.PONO_TEST_DATABASE_URL;

describe.skipIf(!adminUrl)('what wakes Pono, in the chat (049)', () => {
  let test: TestDatabase;
  let db: Database;
  let deps: ConnectorDeps;
  let ana: { id: string; login: string };
  let project: string;

  const say = async (args: Record<string, unknown> = {}) => {
    const result = await callTool(deps, ana, 'wake_ups', { project: 'shop', ...args });
    return { text: (result.content[0] as { text: string }).text, isError: result.isError === true };
  };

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
      TOOLS_MIGRATIONS,
      BELLS_MIGRATIONS,
    ]);
    const { account } = await signIn(
      db,
      { provider: 'fake', subject: 'ana', login: 'ana', name: null, email: null },
      { adminLogins: [] },
    );
    ana = { id: account.id, login: 'ana' };
    project = await withSystem(db, async (c) => {
      const { rows } = await c.query<{ id: string }>(
        `insert into projects (account_id, slug, name, state) values ($1, 'shop', 'Shop', 'ready') returning id`,
        [ana.id],
      );
      return rows[0]!.id;
    });
    deps = {
      db,
      publicUrl: 'https://pono.test',
      bells: {
        db,
        publicUrl: 'https://pono.test',
        memory: createBellsMemory(),
        pass: (context) => `pass-${context.length}`,
        level: async () => 'propose',
        propose: async () => ({ id: '', number: '001' }),
        remark: async () => null,
      },
    };
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('makes, changes, hushes and removes a bell like the console (C11)', async () => {
    expect((await say()).text).toContain('No bell yet');
    const made = await say({ action: 'write', name: 'Watch', ask: 'Find why it is slow' });
    expect(made.text).toMatch(/https:\/\/pono\.test\/webhooks\/bells\/[0-9a-f-]{36}\/pass-41/);
    const id = /\[id ([0-9a-f-]{36})\]/.exec(made.text)![1]!;
    // The address is said once, when asked for: the list never repeats it.
    expect((await say()).text).not.toContain('/webhooks/');
    expect((await say({ action: 'write', id, level: 'signal' })).text).toMatch(
      /never rang; signal: "Find why it is slow"/,
    );
    expect((await say({ action: 'pause', id })).text).toContain('] off; signal');
    expect((await say({ action: 'resume', id })).text).toContain('never rang');
    expect((await say({ action: 'address', id })).text).toContain('no longer rings');
    expect((await say({ action: 'remove', id })).isError).toBe(true);
    expect((await say({ action: 'write', name: 'x' })).text).toContain('Not done: a bell needs');
    expect((await say({ action: 'pause' })).isError).toBe(true);
  });

  it('knows which spec has answers its agent has not read (C9)', async () => {
    const [spec, other] = await withSystem(db, async (c) => {
      const { rows } = await c.query<{ id: string }>(
        `insert into specs (project_id, account_id, number, branch, title, request, agent, state, position)
         select $1, $2, '00' || n, 'b' || n, 'x', 'x', 'claude', 'to_review', n
         from generate_series(1, 2) n returning id`,
        [project, ana.id],
      );
      for (const [at, id] of [
        ['2026-12-24T10:00:00Z', rows[0]!.id],
        ['2026-12-24T12:00:00Z', rows[1]!.id],
      ])
        await c.query(
          `insert into works (project_id, account_id, agent, request, state, created_at, spec_id)
           values ($1, $2, 'claude', 'x', 'done', $3, $4)`,
          [project, ana.id, at, id],
        );
      return rows.map((r) => r.id);
    });
    const ask = (gesture: string, at: string, state: string) =>
      withSystem(db, (c) =>
        c.query(
          `insert into tool_asks (project_id, account_id, server, gesture, kind, arguments, fingerprint, state, asked_at)
           values ($1, $2, 'Tickets', $3, 'write', '{}', $3, $4, $5)`,
          [project, ana.id, gesture, state, at],
        ),
      );
    const answered = () => answeredSpecs(db, { projectId: project });
    const settle = (gesture: string, state: string) =>
      withSystem(db, (c) =>
        c.query('update tool_asks set state = $2 where gesture = $1', [gesture, state]),
      );
    await ask('open', '2026-12-24T10:10:00Z', 'waiting');
    await ask('close', '2026-12-24T10:11:00Z', 'waiting');
    await settle('open', 'done');
    expect(await answered()).toEqual([]);
    await settle('close', 'refused');
    expect(await answered()).toEqual([spec]);
    expect(await answeredSpecs(db, { specId: spec! })).toEqual([spec]);
    expect(await answeredSpecs(db, { specId: other! })).toEqual([]);
    // Refusals alone wake nobody, nor what the agent has read.
    await settle('open', 'refused');
    expect(await answered()).toEqual([]);
    await settle('open', 'failed');
    await withSystem(db, (c) => c.query('update tool_asks set told_at = now()'));
    expect(await answered()).toEqual([]);
  });
});
