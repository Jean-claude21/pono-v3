import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { alarm } from './alarm.ts';

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-22T01:20:00Z') });
});
afterEach(() => {
  vi.useRealTimers();
});

const at = (time: string) => new Date(`2026-12-22T${time}:00Z`);

it('keeps one timer, on the earliest hour, and none when nothing is planned (037: C3)', async () => {
  const run = vi.fn(async (): Promise<Date | null> => null);
  const clock = alarm(run, () => undefined);
  expect(vi.getTimerCount()).toBe(0);
  clock.wakeAt(at('06:00'));
  clock.wakeAt(at('03:00'));
  clock.wakeAt(at('05:00'));
  expect(vi.getTimerCount()).toBe(1);
  expect(clock.planned()).toEqual(at('03:00'));
  await vi.advanceTimersByTimeAsync(99 * 60_000);
  expect(run).not.toHaveBeenCalled();
  run.mockResolvedValueOnce(at('06:00'));
  await vi.advanceTimersByTimeAsync(60_000);
  expect(run).toHaveBeenCalledTimes(1);
  expect(clock.planned()).toEqual(at('06:00'));
  await vi.advanceTimersByTimeAsync(3 * 3_600_000);
  expect(run).toHaveBeenCalledTimes(2);
  expect(vi.getTimerCount()).toBe(0);
});

it('tries again an hour later when the run fails, and reaches far dates in steps', async () => {
  const failures: unknown[] = [];
  const run = vi.fn(async (): Promise<Date | null> => null);
  run.mockRejectedValueOnce(new Error('database asleep'));
  const clock = alarm(run, (error) => failures.push(error));
  await clock.ring();
  expect(failures).toHaveLength(1);
  expect(clock.planned()).toEqual(at('02:20'));
  await vi.advanceTimersByTimeAsync(3_600_000);
  expect(run).toHaveBeenCalledTimes(2);

  const far = new Date(Date.now() + 40 * 86_400_000);
  clock.wakeAt(far);
  await vi.advanceTimersByTimeAsync(39 * 86_400_000);
  expect(run).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(86_400_000);
  expect(run).toHaveBeenCalledTimes(3);
});
