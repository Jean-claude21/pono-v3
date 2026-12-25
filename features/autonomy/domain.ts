import type { AutonomySettings, AutonomyWindow } from '@pono/contracts';

/** Without a choice of the person, nothing changes: Pono proposes, and starts nothing by itself. */
export const DEFAULTS: AutonomySettings = {
  level: 'propose',
  production: 'propose',
  windows: [],
  timeZone: 'UTC',
  weeklyMinutes: null,
  fallback: true,
  listens: { plan: true, figure: true },
  first: null,
};

const STEP = 15 * 60_000;
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** The local weekday (1 Monday … 7 Sunday) and hour, whatever the clock changes. */
function clock(timeZone: string): (at: Date) => { day: number; hour: number } {
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    hour: '2-digit',
    hourCycle: 'h23',
  });
  return (at) => {
    const parts = format.formatToParts(at);
    const part = (type: string) => parts.find((p) => p.type === type)!.value;
    return { day: DAYS.indexOf(part('weekday')) + 1, hour: Number(part('hour')) };
  };
}

/**
 * A window belongs to the day it starts on. Ending before it starts, it passes midnight; ending at
 * the hour it starts, it lasts a whole day.
 */
function holds(window: AutonomyWindow, { day, hour }: { day: number; hour: number }): boolean {
  if (window.from < window.to)
    return window.days.includes(day) && hour >= window.from && hour < window.to;
  const before = day === 1 ? 7 : day - 1;
  return (
    (window.days.includes(day) && hour >= window.from) ||
    (window.days.includes(before) && hour < window.to)
  );
}

/** `at` when it is inside a window, else the start of the next one; null without any window. */
export function startIn(
  settings: Pick<AutonomySettings, 'windows' | 'timeZone'>,
  at: Date,
): Date | null {
  if (!settings.windows.length) return null;
  const local = clock(settings.timeZone);
  const open = (time: Date) => settings.windows.some((w) => holds(w, local(time)));
  if (open(at)) return at;
  // Local hours fall on quarters of an hour in every time zone; a week and a day covers any window.
  const first = Math.ceil(+at / STEP) * STEP;
  for (let n = 0; n <= 8 * 96; n += 1) {
    const time = new Date(first + n * STEP);
    if (open(time)) return time;
  }
  return null;
}
