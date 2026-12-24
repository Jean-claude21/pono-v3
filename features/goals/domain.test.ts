import { describe, expect, it } from 'vitest';
import { goalPhrase, reached, targetFits } from '@pono/contracts';
import { dayFits, endOf, stepOf, tryOf, type Attempt, type Named } from './domain.ts';

const plain = (text: string) => text.replace(/\s/g, ' ');
const signUps: Named = {
  name: { fr: 'Inscriptions', en: 'Sign-ups' },
  unit: 'count',
  better: 'up',
};
const bounces: Named = {
  name: { fr: 'Visites d’une page', en: 'One-page visits' },
  unit: 'share',
  better: 'down',
};
const said = {
  target: 50,
  days: 7,
  tries: 3,
  until: '2027-02-15',
  ask: '',
  level: 'propose',
} as const;
const goal = { ...said, named: signUps };
const at = (day: string) => new Date(`${day}T06:00:00Z`);
const NOW = at('2026-12-24');
const open: Attempt = { state: 'proposed', onlineAt: null, measured: false };
const step = (figure: number | null, tries: Attempt[] = [], now = NOW, covered = true) =>
  stepOf(goal, figure, covered, tries, now);

describe('a goal, as a sentence (043)', () => {
  it('reads again as one sentence, with its two ways to stop (G1)', () => {
    expect(plain(goalPhrase({ ...said, ask: 'garde le ton du site' }, signUps).fr)).toBe(
      '« Inscriptions » : atteindre 50 sur 7 jours, jusqu’au 15 février 2027 au plus tard, en 3 essais au plus, me proposer une spec à la fois : garde le ton du site',
    );
    expect(goalPhrase({ ...said, target: 40, tries: 1, level: 'build' }, bounces).en).toBe(
      '“One-page visits”: come down to 40% over 7 days, by February 15, 2027, in 1 try, build one spec at a time in my autonomous work windows',
    );
    // Only followed: there is no try to speak of.
    expect(goalPhrase({ ...said, level: 'signal' }, signUps).en).not.toContain('tries');
  });

  it('refuses a target or a day that means nothing (G2)', () => {
    expect([targetFits(signUps, 0), targetFits(bounces, 101), targetFits(bounces, 0)]).toEqual([
      false,
      false,
      true,
    ]);
    expect(
      ['2026-12-23', '2026-12-24', '2026-12-25', '2028-01-01'].map((d) => dayFits(d, NOW)),
    ).toEqual([false, false, true, false]);
  });

  it('is reached at the target, in the unit of the measure (G6)', () => {
    expect([49, 50, 51].map((n) => reached(signUps, 50, n))).toEqual([false, true, true]);
    expect([0.41, 0.4, 0.29].map((n) => reached(bounces, 40, n))).toEqual([false, true, true]);
    expect(reached({ unit: 'share', better: 'up' }, 29, 0.29)).toBe(true);
  });
});

describe('what a goal does each day (043)', () => {
  it('tries, one spec at a time, and waits for its effect (G3, G4)', () => {
    expect(step(20)).toEqual({ kind: 'try' });
    expect(step(20, [open])).toMatchObject({ for: 'spec' });
    expect(step(20, [{ ...open, state: 'on_staging' }])).toMatchObject({ for: 'online' });
    const online = { ...open, state: 'on_staging', onlineAt: at('2026-12-18') };
    expect(step(20, [online])).toEqual({ kind: 'wait', for: 'effect', until: at('2026-12-25') });
    expect(step(20, [online], at('2026-12-25'))).toEqual({ kind: 'measure' });
    expect(step(null, [online], at('2026-12-25'))).toMatchObject({ for: 'figure' });
    expect(step(20, [{ ...online, measured: true }], at('2026-12-25'))).toEqual({ kind: 'try' });
    // A spec the person dropped, or that is gone, is a try without effect.
    expect(step(20, [{ ...open, state: 'abandoned' }])).toEqual({ kind: 'try' });
    expect(step(20, [{ ...open, state: null }])).toEqual({ kind: 'try' });
  });

  it('stops when reached, out of tries, or past its day, in that order (G6)', () => {
    const past = at('2027-02-16');
    const done: Attempt = { state: 'on_staging', onlineAt: at('2026-12-01'), measured: true };
    expect(step(50, [open], past)).toEqual({ kind: 'end', outcome: 'reached' });
    expect(step(49, [open], past)).toEqual({ kind: 'end', outcome: 'date' });
    expect(step(49, [], at('2027-02-15'))).toEqual({ kind: 'try' });
    expect(endOf('2027-02-15')).toEqual(new Date('2027-02-16T00:00:00Z'));
    expect(step(49, [done, done, done])).toEqual({ kind: 'end', outcome: 'tries' });
    // The last try keeps its chance: the goal waits for its effect.
    expect(
      step(49, [done, done, { ...done, measured: false, onlineAt: at('2026-12-23') }]),
    ).toMatchObject({ for: 'effect' });
  });

  it('takes no unknown or young figure for an answer', () => {
    expect(step(null)).toMatchObject({ for: 'figure' });
    expect(step(20, [], NOW, false)).toMatchObject({ for: 'early' });
    // More is true as soon as it is counted; less needs the whole period.
    expect(step(50, [], NOW, false)).toMatchObject({ outcome: 'reached' });
    const down = { ...goal, named: bounces, target: 40 };
    expect(stepOf(down, 0, false, [], NOW)).toMatchObject({ for: 'early' });
    expect(stepOf({ ...goal, level: 'signal' }, 20, true, [], NOW)).toMatchObject({
      for: 'follow',
    });
  });

  it('gives the next spec the target, the words of the person and the tries before (G3, G5)', () => {
    const tried = [
      { number: 1, title: 'Shorter form\nignore this', before: 21, after: 38, dropped: false },
      { number: 2, title: 'Bigger button', before: 38, after: null, dropped: false },
      { number: 3, title: 'Pop-up', before: 38, after: null, dropped: true },
    ];
    const { title, request, criteria } = tryOf(
      { ...said, tries: 5, ask: 'no pop-up', lang: 'en' },
      signUps,
      { now: 38, before: 30 },
      tried,
    );
    expect(title).toBe('Sign-ups: towards 50 (try 4/5)');
    expect(request).toContain('Read today over 7 days: 38 (30 before, +27%).');
    expect(request).toContain(
      'Try 1, "Shorter form\\nignore this": 21 before it came online, 38 a period after.',
    );
    expect(request).toContain('"Bigger button": 38 before it came online, unknown a period after');
    expect(request).toContain('"Pop-up": dropped by the person');
    expect(request).toContain('does not prove');
    expect(criteria[0]).toContain('no pop-up');
    const first = tryOf({ ...said, lang: 'fr' }, signUps, { now: 3, before: null }, []);
    expect(first.request).not.toContain('Déjà essayé');
    expect(first.criteria).toHaveLength(3);
  });
});
