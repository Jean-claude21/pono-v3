import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkFeedback, createGate, PER_MINUTE } from '../src/features/feedback/domain.ts';
import { countProblems, keepFeedback } from '../src/features/feedback/store.ts';
import { testDb } from '../src/platform/db.ts';

const said = { kind: 'problem', words: ' The video stops ', page: '/lessons?id=4' };

describe('feedback', () => {
  it('keeps the kind, the words and the page, never its parameters', () => {
    expect(checkFeedback({ ...said, email: 'a@b.fr' })).toEqual({
      kind: 'problem',
      words: 'The video stops',
      page: '/lessons',
    });
    expect(checkFeedback({ ...said, page: 'https://else.test' })?.page).toBe('/');
  });

  it('refuses what says nothing, and what a robot filled', () => {
    for (const wrong of [{ words: ' a ' }, { kind: 'spam' }, { website: 'x' }, { words: 4 }])
      expect(checkFeedback({ ...said, ...wrong })).toBeNull();
    expect(checkFeedback(null)).toBeNull();
    expect(checkFeedback({ ...said, words: 'x'.repeat(2001) })).toBeNull();
  });

  it('lets a few through in a minute', () => {
    const gate = createGate();
    const passed = Array.from({ length: PER_MINUTE + 5 }, () => gate(1_000_000)).filter(Boolean);
    expect(passed).toHaveLength(PER_MINUTE);
    expect(gate(1_060_000)).toBe(true);
  });
});

describe.skipIf(!process.env.TEST_DATABASE_URL)('feedback, on a real Postgres', () => {
  let db: Awaited<ReturnType<typeof testDb>>;
  beforeAll(async () => {
    db = await testDb();
  });
  afterAll(async () => {
    await db?.drop();
  });

  it('counts the problems of a period, and forgets after twelve months', async () => {
    const keep = (kind: 'problem' | 'idea') => keepFeedback(db!, { ...said, kind });
    await keep('problem');
    await keep('idea');
    await db!.query("update feedback set created_at = now() - interval '13 months'");
    await keep('problem');
    await keep('idea');
    expect(await db!.query('select kind from feedback')).toHaveLength(2);
    const day = 86_400_000;
    const now = Date.now();
    expect(await countProblems(db!, { from: new Date(now - day), to: new Date(now + day) })).toBe(
      1,
    );
    expect(
      await countProblems(db!, { from: new Date(now - 2 * day), to: new Date(now - day) }),
    ).toBe(0);
  });
});
