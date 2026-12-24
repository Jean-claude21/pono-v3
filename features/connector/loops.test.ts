import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import type { MeasuresResponse } from '@pono/contracts';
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

describe.skipIf(!adminUrl)('loops in the chat (042)', () => {
  let test: TestDatabase;
  let db: Database;
  let deps: ConnectorDeps;
  let ana: { id: string; login: string };
  let tool: MeasuresResponse['tool'] = null;

  const say = async (args: Record<string, unknown>) => {
    const result = await callTool(deps, ana, 'loops', { project: 'shop', language: 'en', ...args });
    return { text: (result.content[0] as { text: string }).text, isError: result.isError === true };
  };
  const wanted = {
    action: 'write',
    measure: 'sign-ups',
    test: 'below',
    value: 1,
    ask: 'review the form',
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
    ]);
    const { account } = await signIn(
      db,
      { provider: 'fake', subject: 'ana', login: 'ana', name: null, email: null },
      { adminLogins: [] },
    );
    ana = { id: account.id, login: 'ana' };
    for (const slug of ['shop', 'cafe', 'draft'])
      await withAccount(db, ana.id, (c) =>
        c.query(
          "insert into projects (account_id, slug, name, state) values ($1, $2, $2, 'ready')",
          [ana.id, slug],
        ),
      );
    deps = {
      db,
      publicUrl: 'https://pono.test',
      loops: {
        db,
        figures: async (_who: unknown, slug: string, days: number) =>
          ({
            days,
            live: slug !== 'draft',
            tool,
            measures:
              slug === 'cafe'
                ? []
                : [
                    {
                      key: 'sign_ups',
                      source: 'app',
                      name: { fr: 'Inscriptions', en: 'Sign-ups' },
                      unit: 'count',
                      better: 'up',
                      now: 4,
                      before: 2,
                    },
                  ],
            since: { audience: null, app: null },
            app: { ready: true, setupSpec: null, readAt: null, problem: null, empty: false },
          }) as unknown as MeasuresResponse,
        offered: [
          {
            measure: {
              key: 'visitors',
              name: { fr: 'Visiteurs', en: 'Visitors' },
              unit: 'count',
              better: 'up',
            },
            tools: ['Stats'],
          },
        ],
        propose: async () => ({ id: '' }),
        now: () => new Date('2026-12-24T10:00:00Z'),
      },
    } as unknown as ConnectorDeps;
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('writes on the word of the person, reads the sentence back, and changes it (C1, C9)', async () => {
    expect((await say({})).text).toContain('no loop yet');
    const kept = await say(wanted);
    expect(kept.isError).toBe(false);
    expect(kept.text).toContain(
      '"When “Sign-ups” goes under 1 over 7 days, propose a spec: review the form"',
    );
    expect(kept.text).toContain('"Sign-ups" (app:sign_ups)');
    const id = idOf(kept.text);
    const changed = await say({ ...wanted, id, value: 3, days: 30, level: 'signal', ask: '' });
    expect(changed.text).toContain('goes under 3 over 30 days, tell me');
    expect(idOf(changed.text)).toBe(id);
    expect((await say({ action: 'pause', id })).text).toContain('] paused');
    expect((await say({ action: 'resume', id })).text).not.toContain('] paused');
    expect((await say({ action: 'seen', id })).isError).toBe(false);
    expect((await say({ action: 'remove', id })).text).toContain('no loop yet');
    expect(await say({ action: 'pause', id })).toMatchObject({ isError: true });
    expect((await say({ action: 'pause' })).text).toContain('no such loop');
  });

  it('answers yes, the tool that is missing, or no with the nearest (C2)', async () => {
    const missing = await say({ ...wanted, measure: 'visitors' });
    expect(missing).toMatchObject({ isError: true });
    expect(missing.text).toContain('(Stats)');
    expect(missing.text).toContain('/projects/shop?tab=tools&view=tools');
    tool = { name: 'Stats', page: null } as MeasuresResponse['tool'];
    const none = await say({ ...wanted, measure: 'speed' });
    expect(none.text).toContain('nothing measures this. Nearest: "Sign-ups"');
    expect((await say({ ...wanted, project: 'draft' })).text).toContain('not online');
    expect((await say({ ...wanted, value: 0 })).text).toContain('makes no sense');
    expect((await say({ ...wanted, test: 'moves' })).text).toContain('needs a test');
    expect((await say({})).text).toContain('no loop yet');
    tool = null;
  });

  it('keeps it for other projects, and says for which it could not (C1)', async () => {
    const { text } = await say({ ...wanted, also: ['cafe', 'draft', 'nowhere'] });
    expect(text).toContain('Kept.');
    expect(text).toContain('Not kept for cafe: nothing measures this');
    expect(text).toContain('Not kept for draft: this project is not online');
    expect(text).toContain('Not kept for "nowhere": no such project');
  });
});
