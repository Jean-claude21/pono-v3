import { zone } from '@/shell/zone.ts';
import type { RoadmapPhase, RoadmapResponse, RoadmapSpec } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';

export const VIEWS = ['phases', 'board', 'calendar', 'milestones', 'text'] as const;
export type View = (typeof VIEWS)[number];
export const asView = (value: unknown): View =>
  VIEWS.includes(value as View) ? (value as View) : 'phases';

export const VIEW_LABEL: Record<View, () => string> = {
  phases: m.roadmap_view_phases,
  board: m.roadmap_view_board,
  calendar: m.roadmap_view_calendar,
  milestones: m.roadmap_view_milestones,
  text: m.roadmap_view_text,
};

export type Column = RoadmapSpec['column'];
export const COLUMN_LABEL: Record<Column, () => string> = {
  todo: m.roadmap_col_todo,
  doing: m.roadmap_col_doing,
  decide: m.roadmap_col_decide,
  done: m.roadmap_col_done,
  abandoned: m.roadmap_col_abandoned,
};
/** The state dot of a column, from the console's state colours. */
export const COLUMN_CLASS: Record<Column, string> = {
  todo: 'state idle',
  doing: 'state',
  decide: 'state wait',
  done: 'state ok',
  abandoned: 'state idle',
};

export const PHASE_LABEL: Record<RoadmapPhase['status'], () => string> = {
  done: m.roadmap_phase_done,
  current: m.roadmap_phase_current,
  planned: m.roadmap_phase_planned,
};
export const PHASE_CLASS: Record<RoadmapPhase['status'], string> = {
  done: 'state ok',
  current: 'state',
  planned: 'state idle',
};

/** A plan day (`YYYY-MM-DD`) in the person's language: « 8 janvier », with the year when not this one. */
export function dayLabel(date: string, today = new Date()): string {
  const value = new Date(`${date}T00:00:00Z`);
  return new Intl.DateTimeFormat(getLocale(), {
    day: 'numeric',
    month: 'long',
    ...(value.getUTCFullYear() === today.getUTCFullYear() ? {} : { year: 'numeric' }),
    timeZone: 'UTC',
  }).format(value);
}
export const shortDay = (date: string) =>
  new Intl.DateTimeFormat(getLocale(), { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00Z`),
  );

/** Today as the plan writes days, in the person's own time zone. */
export function todayDay(now = new Date()): string {
  // The Swedish form of a date is `YYYY-MM-DD`.
  return new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeZone: zone() }).format(now);
}

/** The status line: « Phase 1 of 3 · title · 2 of 6 specs done · milestone on 8 January ». */
export function statusParts(map: NonNullable<RoadmapResponse['roadmap']>): {
  head: string;
  rest: string[];
} {
  const phase = map.current ? map.phases[map.current - 1]! : null;
  // An empty plan (a short brief, or an imported repository) has no phase yet, so none is finished.
  if (!map.phases.length) return { head: m.roadmap_where_empty(), rest: [] };
  const head = phase
    ? m.roadmap_where({ n: phase.number, m: map.phases.length, title: phase.title })
    : map.phases.length === 1
      ? m.roadmap_where_done_one()
      : m.roadmap_where_done({ m: map.phases.length });
  const rest = [m.roadmap_count({ done: map.specs.done, total: map.specs.total })];
  if (map.milestone) rest.push(m.roadmap_milestone_on({ date: dayLabel(map.milestone.date) }));
  return { head, rest };
}
