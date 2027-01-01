import { describe, expect, it } from 'vitest';
import { headSaid, readOnPage, shareShots, type Taken } from './domain-journeys.ts';

const click: Taken = { failed: false, wanted: false };
const wanted: Taken = { failed: false, wanted: true };
const failed: Taken = { failed: true, wanted: true };

describe('the captures the verifier sees (076)', () => {
  it('gives every journey its share, whatever its place', () => {
    // As it happened: long journeys first, and nothing left for the last ones.
    const long = [...Array<Taken>(9).fill(click), wanted];
    const kept = shareShots([long, long, long, [click, wanted], [wanted]], 24);
    expect(kept.flat()).toHaveLength(24);
    expect(kept[3]).toEqual([0, 1]);
    expect(kept[4]).toEqual([0]);
    expect(kept.slice(0, 3).every((k) => k.length === 7 && k.includes(9))).toBe(true);
  });

  it('keeps first where a journey broke, then what was asked for, in the order taken', () => {
    expect(shareShots([[click, wanted, click, failed]], 2)).toEqual([[1, 3]]);
    expect(shareShots([[click, click]], 9)).toEqual([[0, 1]]);
    expect(shareShots([[click], [wanted], [wanted]], 2)).toEqual([[0], [0], []]);
  });

  it('says what no image shows, as quoted data', () => {
    const head = { lang: 'fr', title: 'A "b"', description: '', robots: 'noindex', alternates: [] };
    expect(headSaid(head)).toContain(JSON.stringify(head));
    expect(headSaid(null)).toBe('');
  });

  it('says what the browser read since the capture before', () => {
    const steps = [{ click: 'Send' }, { see: 'Received' }, { see: 'No e-mail' }, { shot: 'end' }];
    expect(readOnPage(steps, 0, 3)).toBe(
      '; the browser read on the page: « Received », « No e-mail »',
    );
    expect(readOnPage(steps, -1, 0)).toBe('');
  });
});
