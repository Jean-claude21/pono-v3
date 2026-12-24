import { describe, expect, it } from 'vitest';
import {
  covers,
  findMeasure,
  lastReading,
  maySpeak,
  nextReading,
  phraseOf,
  readingOf,
  requestOf,
  resultOf,
  templatesOf,
  valueFits,
  type Named,
} from './domain.ts';

const plain = (text: string) => text.replace(/\s/g, ' ');
const visitors: Named = { name: { fr: 'Visiteurs', en: 'Visitors' }, unit: 'count', better: 'up' };
const loop = { test: 'falls', value: 20, days: 7, ask: '', level: 'propose' } as const;

describe('a loop, as a phrase (042)', () => {
  it('reads again as one sentence, in both languages (C1)', () => {
    const { fr, en } = phraseOf({ ...loop, ask: 'revoir l’accueil' }, visitors);
    expect(plain(fr)).toBe(
      'Quand « Visiteurs » baisse de plus de 20 % sur 7 jours, me proposer une spec : revoir l’accueil',
    );
    expect(en).toBe(
      'When “Visitors” falls by more than 20% over 7 days, propose a spec: revoir l’accueil',
    );
    const money: Named = { ...visitors, unit: 'money', currency: 'XOF' };
    const below = { ...loop, test: 'below', value: 50_000, level: 'signal' } as const;
    expect(plain(phraseOf(below, money).fr)).toContain('passe sous 50 000 F CFA');
    expect(phraseOf({ ...below, value: 40 }, { ...visitors, unit: 'share' }).en).toContain(
      'goes under 40%',
    );
  });

  it('is right at the limits (C3)', () => {
    const of = (
      test: 'below' | 'above' | 'falls' | 'rises',
      value: number,
      now: number,
      before = 100,
    ) => resultOf({ test, value }, 'count', now, before);
    expect([of('below', 5, 4), of('below', 5, 5)]).toEqual(['met', 'quiet']);
    expect([of('above', 5, 6), of('above', 5, 5)]).toEqual(['met', 'quiet']);
    expect([of('falls', 20, 79), of('falls', 20, 80)]).toEqual(['met', 'quiet']);
    expect([of('rises', 20, 121), of('rises', 20, 120)]).toEqual(['met', 'quiet']);
    // A share is said in percent.
    expect(resultOf({ test: 'above', value: 60 }, 'share', 0.61, null)).toBe('met');
  });

  it('says nothing of what is unknown, too small or too new (C3)', () => {
    const fall = { test: 'falls', value: 20 } as const;
    expect(resultOf(fall, 'count', null, 100)).toBe('unknown');
    expect(resultOf(fall, 'count', 1, null)).toBe('unknown');
    expect(resultOf(fall, 'count', 1, 9)).toBe('small');
    expect(resultOf(fall, 'share', 0.1, 0)).toBe('small');
    expect(resultOf(fall, 'share', 0.1, 0.4)).toBe('met');
    expect(resultOf({ test: 'below', value: 5 }, 'count', 0, 0, false)).toBe('early');
    const at = new Date('2026-12-24T06:00:00Z');
    const since = new Date('2026-12-15T06:00:00Z');
    expect(covers({ test: 'below', days: 7 }, since, at)).toBe(true);
    expect(covers({ test: 'falls', days: 7 }, since, at)).toBe(false);
    expect(covers({ test: 'below', days: 30 }, since, at)).toBe(false);
    expect(covers({ test: 'above', days: 30 }, since, at)).toBe(true);
    expect(covers({ test: 'falls', days: 30 }, null, at)).toBe(true);
  });

  it('refuses a value that means nothing', () => {
    expect(valueFits('falls', 100, 'count')).toBe(false);
    expect(valueFits('falls', 0, 'count')).toBe(false);
    expect(valueFits('rises', 200, 'count')).toBe(true);
    expect(valueFits('above', 101, 'share')).toBe(false);
    expect(valueFits('below', 0, 'count')).toBe(false);
    expect(valueFits('above', 0, 'count')).toBe(true);
  });

  it('speaks once, then when armed again or a period after the answer (C6)', () => {
    const now = new Date('2026-12-24T06:00:00Z');
    const ago = (days: number) => new Date(+now - days * 86_400_000);
    expect(maySpeak({ armed: true, days: 7 }, null, now)).toBe(true);
    expect(maySpeak({ armed: false, days: 7 }, null, now)).toBe(false);
    expect(maySpeak({ armed: false, days: 7 }, ago(6), now)).toBe(false);
    expect(maySpeak({ armed: false, days: 7 }, ago(7), now)).toBe(true);
  });

  it('is read once a day, at one full hour (C7)', () => {
    const iso = (at: string) =>
      [lastReading(new Date(at)), nextReading(new Date(at))].map((d) => d.toISOString());
    expect(iso('2026-12-24T05:59:59Z')).toEqual([
      '2026-12-23T06:00:00.000Z',
      '2026-12-24T06:00:00.000Z',
    ]);
    expect(iso('2026-12-24T06:00:00Z')).toEqual([
      '2026-12-24T06:00:00.000Z',
      '2026-12-25T06:00:00.000Z',
    ]);
  });

  it('asks a spec with the figures read and the words of the person (C4)', () => {
    const { title, request, criteria } = requestOf(
      { ...loop, ask: 'revoir l’accueil' },
      visitors,
      { now: 40, before: 120 },
      'fr',
    );
    expect(plain(title)).toBe('Visiteurs : baisse de plus de 20 %');
    expect(plain(request)).toContain('« Visiteurs » 40 (120 avant, -67 %)');
    expect(request).toContain('revoir l’accueil');
    expect(criteria).toHaveLength(3);
    expect(readingOf(visitors, null, 3).en).toBe('unknown (3 before)');
  });

  it('offers phrases on whatever is measured, and finds a figure by its name (C2, C8)', () => {
    const list = [
      { ...visitors, id: 'audience:x', source: 'audience' },
      {
        ...visitors,
        name: { fr: 'Paniers remplis', en: 'Filled baskets' },
        id: 'app:y',
        source: 'app',
      },
      {
        ...visitors,
        better: 'down' as const,
        name: { fr: 'Pannes', en: 'Faults' },
        id: 'pono:z',
        source: 'pono',
      },
    ];
    expect(templatesOf(list).map((t) => `${t.measure} ${t.test}`)).toEqual([
      'app:y falls',
      'app:y below',
      'audience:x falls',
      'audience:x below',
      'pono:z above',
    ]);
    expect(findMeasure(list, 'paniers REMPLIS').found?.id).toBe('app:y');
    expect(findMeasure(list, 'x').found?.id).toBe('audience:x');
    expect(findMeasure(list, 'baskets left')).toMatchObject({
      found: null,
      near: [{ id: 'app:y' }],
    });
    expect(findMeasure(list, 'vitesse')).toEqual({ found: null, near: [] });
    expect(findMeasure(list, '  ').found).toBeNull();
  });
});
