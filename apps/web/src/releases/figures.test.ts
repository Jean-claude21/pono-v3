import { describe, expect, it } from 'vitest';
import { changeOf, figure, partOf } from './figures.ts';

const plain = (text: string | null) => text?.replace(/\s/g, ' ');

describe('the figures shown (041)', () => {
  it('writes each unit, and nothing for what is unknown', () => {
    expect(plain(figure(1200, 'count', 'fr'))).toBe('1 200');
    expect(plain(figure(0.254, 'share', 'fr'))).toBe('25 %');
    expect(figure(75.4, 'seconds', 'en')).toBe('1 min 15 sec');
    expect(figure(0, 'count', 'en')).toBe('0');
    expect(figure(null, 'count', 'en')).toBeNull();
  });
  it('compares with what makes sense, and says which way is good', () => {
    const change = (
      now: number | null,
      before: number | null,
      unit: 'count' | 'share' | 'seconds' = 'count',
      better: 'up' | 'down' = 'up',
    ) => changeOf({ now, before, unit, better }, 'en');
    expect(change(15, 10)).toEqual({ text: '+50%', way: 'good' });
    // From two to three is one more, not « +50 % ».
    expect(change(3, 2)).toEqual({ text: '+1', way: 'good' });
    expect(change(3, 0)).toEqual({ text: '+3', way: 'good' });
    expect(change(0.5, 0.25, 'share', 'down')).toEqual({ text: '+25 pts', way: 'bad' });
    expect(change(2, 5, 'count', 'down').way).toBe('good');
    expect(change(4, 4)).toEqual({ text: '=', way: 'same' });
    expect(change(null, 3).text).toBeNull();
    expect(partOf(0, 0)).toBe('0%');
  });
});
