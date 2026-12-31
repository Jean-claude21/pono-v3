import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import type { MeasuresResponse } from '@pono/contracts';
import { GOALS_MIGRATIONS } from '@pono/goals';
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

describe.skipIf(!adminUrl)('goals in the chat (043)', () => {
  let test: TestDatabase;
  let db: Database;
  let deps: ConnectorDeps;
  let ana: { id: string; login: string };
  let tool: MeasuresResponse['tool'] = null;

  const say = async (args: Record<string, unknown>) => {
    const result = await callTool(deps, ana, 'goals', { project: 'shop', language: 'en', ...args });
    return {
      text: (result.content[0] as { text: string }).text,
      isError: result.isError === true,
      card: result.structuredContent,
    };
  };
  const wanted = {
    action: 'write',
    measure: 'sign-ups',
    target: 50,
    until: '2027-02-28',
    ask: 'keep the tone',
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
      GOALS_MIGRATIONS,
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
      goals: {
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
        onlineSince: async () => new Map(),
        now: () => new Date('2026-12-24T10:00:00Z'),
      },
    } as unknown as ConnectorDeps;
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('writes on the word of the person, reads the sentence back, and stops it (G1, G8)', async () => {
    const none = await say({});
    expect(none.text).toContain('no goal yet');
    expect(none.card).toMatchObject({ screen: 'goal', goal: null });
    const kept = await say(wanted);
    expect(kept.isError).toBe(false);
    expect(kept.text).toContain('reach 50 over 7 days');
    expect(kept.text).toContain('in at most 3 tries, propose one spec at a time: keep the tone');
    expect(kept.card).toMatchObject({ goal: { name: { en: 'Sign-ups' }, tries: 3, done: 0 } });
    const id = idOf(kept.text);
    expect((await say({ ...wanted, target: 60 })).text).toContain('runs already');
    const moved = await say({ action: 'limits', id, tries: 5, until: '2027-03-31' });
    expect(moved.text).toContain('in at most 5 tries');
    expect(moved.text).toContain('March 31, 2027');
    expect((await say({ action: 'stop', id })).text).toContain('Stopped');
    expect(await say({ action: 'stop', id })).toMatchObject({ isError: true });
    expect((await say({ action: 'seen', id: 'nothing' })).text).toContain('no such goal');
  });

  it('says what a change made worse, and keeps it on the word of the person (074)', async () => {
    const id = idOf((await say(wanted)).text);
    expect((await say({ action: 'keep', id })).text).toContain('no change of this goal waits');
    await withAccount(db, ana.id, async (c) => {
      await c.query(
        `update goals set least = '{"measure":"app:sign_ups","value":2,"name":{"fr":"Visites","en":"Visits"}}',
           guards = '[{"measure":"app:sign_ups","test":"above","value":3,"says":{"fr":"x","en":"At most 3"}}]'
         where id = $1`,
        [id],
      );
      await c.query(
        `insert into goal_attempts (goal_id, account_id, number, title, before_value, after_value, after_at, verdict)
         values ($1, $2, 1, 'A video on top', 9, 4, '2026-12-23', 'worse')`,
        [id, ana.id],
      );
    });
    const asked = await say({});
    expect(asked.text).toContain('Tell them what, then keep or undo on their word');
    expect(asked.text).toContain('does not prove the change is the cause');
    expect(asked.text).toContain('Must not get worse: "At most 3", 4 now (worse)');
    const kept = await say({ action: 'keep', id });
    expect(kept.isError).toBe(false);
    expect(kept.text).toContain('kept by the person');
    expect((await say({ action: 'undo', id })).isError).toBe(true);
    await say({ action: 'stop', id });
  });

  it('answers yes, the tool that is missing, or no with the nearest (G2)', async () => {
    const missing = await say({ ...wanted, measure: 'visitors' });
    expect(missing).toMatchObject({ isError: true });
    expect(missing.text).toContain('(Stats)');
    tool = { name: 'Stats', page: null } as MeasuresResponse['tool'];
    expect((await say({ ...wanted, measure: 'speed' })).text).toContain('Nearest: "Sign-ups"');
    tool = null;
    expect((await say({ ...wanted, project: 'draft' })).text).toContain('not online');
    expect((await say({ ...wanted, target: 0 })).text).toContain('makes no sense');
    expect((await say({ ...wanted, target: 4 })).text).toContain('there already');
    expect((await say({ ...wanted, until: '2026-12-24' })).text).toContain('after today');
    expect((await say({ ...wanted, until: undefined })).text).toContain('Not done');
  });
});
