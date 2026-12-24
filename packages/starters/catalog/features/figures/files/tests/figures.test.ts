import { describe, expect, it, vi } from 'vitest';
import { figures as declared } from '@/figures.ts';
import { answerFigures, type Figure, type Period } from '@/platform/figures.ts';

const PERIODS = 'from=2026-12-01T00:00:00Z&middle=2026-12-08T00:00:00Z&to=2026-12-15T00:00:00Z';
const ask = (query = PERIODS, pass = 'Bearer pass') =>
  new Request(`https://site.example/api/figures?${query}`, { headers: { authorization: pass } });

const figure = (key: string, read: Figure['read']): Figure => ({
  key,
  name: { fr: key, en: key },
  unit: 'count',
  better: 'up',
  read,
});

describe('the application’s own figures', () => {
  it('says nothing and reads nothing without the pass', async () => {
    const read = vi.fn(async () => 1);
    const list = [figure('a', read)];
    expect((await answerFigures(ask(), list, '')).status).toBe(404);
    expect((await answerFigures(ask(PERIODS, 'Bearer other'), list, 'pass')).status).toBe(401);
    expect((await answerFigures(ask(PERIODS, ''), list, 'pass')).status).toBe(401);
    expect(read).not.toHaveBeenCalled();
  });

  it('refuses days it cannot understand', async () => {
    const wrong = [
      '',
      'from=x&middle=y&to=z',
      PERIODS.replace('2026-12-01', '2026-12-09'),
      PERIODS.replace('2026-12-01', '2020-12-01'),
    ];
    for (const query of wrong)
      expect((await answerFigures(ask(query), [], 'pass')).status).toBe(400);
  });

  it('gives both periods, and leaves unknown the one that fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const seen: Period[] = [];
    const answer = await answerFigures(
      ask(),
      [
        figure('a', async (period) => {
          seen.push(period);
          return seen.length;
        }),
        figure('b', async () => {
          throw new Error('no table');
        }),
      ],
      'pass',
    );
    expect(await answer.json()).toEqual({
      figures: [
        { key: 'a', name: { fr: 'a', en: 'a' }, unit: 'count', better: 'up', now: 1, before: 2 },
        {
          key: 'b',
          name: { fr: 'b', en: 'b' },
          unit: 'count',
          better: 'up',
          now: null,
          before: null,
        },
      ],
    });
    expect(seen.map((p) => p.from.toISOString().slice(0, 10))).toEqual([
      '2026-12-08',
      '2026-12-01',
    ]);
    expect(answer.headers.get('cache-control')).toBe('no-store');
  });

  it('declares figures Pono can show', () => {
    expect(declared.length).toBeLessThanOrEqual(20);
    expect(new Set(declared.map((f) => f.key)).size).toBe(declared.length);
    for (const { key, name, unit, currency } of declared) {
      expect(key).toMatch(/^[a-z][a-z0-9_]{0,39}$/);
      for (const text of [name.fr, name.en]) {
        expect(text.trim()).not.toBe('');
        expect(text.length).toBeLessThanOrEqual(60);
      }
      if (unit === 'money') expect(currency).toMatch(/^[A-Z]{3}$/);
    }
  });
});
