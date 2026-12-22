import { describe, expect, it } from 'vitest';
import type { AutonomyWindow } from '@pono/contracts';
import { startIn } from './domain.ts';

const EVERY = [1, 2, 3, 4, 5, 6, 7];
const next = (at: string, windows: AutonomyWindow[], timeZone = 'Europe/Paris') =>
  startIn({ windows, timeZone }, new Date(at))?.toISOString() ?? null;

describe('autonomous work windows (035: C4)', () => {
  // 22 December 2026 is a Tuesday; Paris is UTC+1.
  it('is open inside, waits for the start outside, closed at the end hour', () => {
    const w = [{ days: [2], from: 14, to: 16 }];
    expect(next('2026-12-22T13:20:07Z', w)).toBe('2026-12-22T13:20:07.000Z');
    expect(next('2026-12-22T10:20:07Z', w)).toBe('2026-12-22T13:00:00.000Z');
    expect(next('2026-12-22T15:00:00Z', w)).toBe('2026-12-29T13:00:00.000Z');
  });

  it('passes midnight, also from Sunday to Monday, and belongs to the day it starts on', () => {
    const sunday = [{ days: [7], from: 22, to: 3 }];
    expect(next('2026-12-28T01:30:00Z', sunday)).toBe('2026-12-28T01:30:00.000Z');
    expect(next('2026-12-28T02:00:00Z', sunday)).toBe('2027-01-03T21:00:00.000Z');
    expect(next('2026-12-27T01:00:00Z', sunday)).toBe('2026-12-27T21:00:00.000Z');
  });

  it('ending at its start hour, lasts a whole day', () => {
    const w = [{ days: [3], from: 9, to: 9 }];
    expect(next('2026-12-24T07:59:00Z', w)).toBe('2026-12-24T07:59:00.000Z');
    expect(next('2026-12-24T08:00:00Z', w)).toBe('2026-12-30T08:00:00.000Z');
  });

  it('takes the nearest of several windows, and gives none without any', () => {
    const w = [
      { days: [4], from: 8, to: 9 },
      { days: [2], from: 20, to: 21 },
    ];
    expect(next('2026-12-22T12:00:00Z', w)).toBe('2026-12-22T19:00:00.000Z');
    expect(next('2026-12-22T12:00:00Z', [])).toBeNull();
  });

  it('keeps the local hour across the clock changes', () => {
    const w = [{ days: EVERY, from: 8, to: 9 }];
    // Paris moves to summer time on 28 March 2027, back on 31 October 2027.
    expect(next('2027-03-27T12:00:00Z', w)).toBe('2027-03-28T06:00:00.000Z');
    expect(next('2027-10-30T12:00:00Z', w)).toBe('2027-10-31T07:00:00.000Z');
    // 02:00 does not exist on 28 March: the window opens at the first hour it holds.
    expect(next('2027-03-28T00:30:00Z', [{ days: [7], from: 2, to: 4 }])).toBe(
      '2027-03-28T01:00:00.000Z',
    );
  });

  it('starts on the local hour where the offset is not a full hour', () => {
    expect(next('2026-12-22T00:01:00Z', [{ days: EVERY, from: 9, to: 10 }], 'Asia/Kathmandu')).toBe(
      '2026-12-22T03:15:00.000Z',
    );
  });
});
