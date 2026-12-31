import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import { INSTRUCTIONS_MIGRATIONS } from '@pono/instructions';
import { LOOPS_MIGRATIONS } from '@pono/loops';
import {
  createDatabase,
  PLATFORM_MIGRATIONS,
  runMigrations,
  withAccount,
  type Database,
} from '@pono/platform';
import { PROJECTS_MIGRATIONS } from '@pono/projects';
import { SPECS_MIGRATIONS } from '@pono/specs';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import { WORK_MIGRATIONS } from '@pono/work';
import { callTool, type ConnectorDeps } from './tools.ts';

const adminUrl = process.env.PONO_TEST_DATABASE_URL;

describe.skipIf(!adminUrl)('instructions in the chat (073 C11)', () => {
  let test: TestDatabase;
  let db: Database;
  let deps: ConnectorDeps;
  let ana: { id: string; login: string };

  const say = async (args: Record<string, unknown> = {}) => {
    const result = await callTool(deps, ana, 'instructions', {
      project: 'shop',
      language: 'en',
      ...args,
    });
    return { text: (result.content[0] as { text: string }).text, isError: result.isError === true };
  };
  const mail = {
    action: 'keep',
    said: 'Follow my mail, and propose a correction',
    kind: 'watch',
    when: 'Someone reports a problem',
    does: 'Read the new messages and propose a correction',
    tool: 'Mail',
  };
  const idOf = (text: string) => /\[id ([0-9a-f-]{36})\]/.exec(text)![1]!;

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      PROJECTS_MIGRATIONS,
      WORK_MIGRATIONS,
      SPECS_MIGRATIONS,
      LOOPS_MIGRATIONS,
      INSTRUCTIONS_MIGRATIONS,
    ]);
    const { account } = await signIn(
      db,
      { provider: 'fake', subject: 'ana', login: 'ana', name: null, email: null },
      { adminLogins: [] },
    );
    ana = { id: account.id, login: 'ana' };
    await withAccount(db, ana.id, (c) =>
      c.query("insert into projects (account_id, slug, name, state) values ($1, $2, $2, 'ready')", [
        ana.id,
        'shop',
      ]),
    );
    deps = {
      db,
      publicUrl: 'https://pono.test',
      instructions: {
        db,
        around: async () => ({
          live: true,
          read: [],
          measures: [],
          tools: [{ name: 'Mail', kind: null }],
          chosen: [],
          linked: [],
        }),
        now: () => new Date('2026-12-31T10:00:00Z'),
      },
    } as unknown as ConnectorDeps;
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('keeps on the word of the person, once they said which messages', async () => {
    const which = await say(mail);
    expect(which).toMatchObject({ isError: true });
    expect(which.text).toContain('which messages Pono may read');
    const question = { question: 'Which?', options: ['One folder', 'All'] };
    expect((await say({ ...mail, id: idOf(which.text), ...question })).text).toContain('ask the');
    const kept = await say({ ...mail, id: idOf(which.text), ...question, answer: 'One folder' });
    expect(kept.isError).toBe(false);
    expect(kept.text).toContain('Kept.');
    expect(kept.text).toContain(mail.said);
    // The same one, not a second.
    expect(kept.text.match(/\[id /g)).toHaveLength(1);
  });

  it('pauses, resumes and removes it, and refuses what it cannot act on', async () => {
    const id = idOf((await say()).text);
    expect((await say({ action: 'pause', id })).text).toContain('Paused.');
    expect((await say({ action: 'resume', id })).isError).toBe(false);
    expect((await say({ action: 'remove', id })).text).not.toContain('[id ');
    expect((await say({ action: 'pause', id })).isError).toBe(true);
    expect((await say({ ...mail, tool: undefined })).text).toContain('cannot act on that reading');
    expect((await say()).text).not.toContain('[id ');
  });
});
