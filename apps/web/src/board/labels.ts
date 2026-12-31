import type { BoardCard, RoadmapResponse, RoadmapSpec } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { dayLabel } from '@/roadmap/labels.ts';
import { zone } from '@/shell/zone.ts';
import type { Column } from './columns.ts';

export const COLUMN_LABEL: Record<Column, () => string> = {
  decide: m.board_col_decide,
  doing: m.board_lane_doing,
  yes: m.board_col_yes,
  measure: m.board_col_measure,
};
export const COLUMN_NOTE: Record<Column, () => string> = {
  decide: m.board_col_decide_note,
  doing: m.board_col_doing_note,
  yes: m.board_col_yes_note,
  measure: m.board_col_measure_note,
};
export const COLUMN_TONE: Record<Column, string> = {
  decide: 'wait',
  doing: 'run',
  yes: 'near',
  measure: 'ok',
};
export const UNDER_LABEL = { next: m.board_next, kept: m.board_delivered } as const;

/** A card of the board, or a spec its plan alone knows: written there, not asked of the agent. */
export type Card = BoardCard & { plan?: RoadmapSpec };

type Kind = NonNullable<BoardCard['waiting']>['kind'];
export const WAIT_LABEL: Record<Kind, () => string> = {
  validate: m.inbox_kind_validate,
  review: m.inbox_kind_review,
  stuck: m.inbox_kind_stuck,
  limit: m.inbox_kind_limit,
  secret: m.inbox_kind_secret,
  release: m.inbox_kind_release,
  signal: m.inbox_kind_signal,
  loop: m.inbox_kind_loop,
  instruction: m.inbox_kind_instruction,
  goal: m.inbox_kind_goal,
  ask: m.inbox_kind_ask,
  ring: m.inbox_kind_ring,
};
export const FROM_LABEL: Record<NonNullable<BoardCard['by']>, () => string> = {
  person: m.board_from_person,
  review: m.board_from_review,
  routine: m.board_from_routine,
  production: m.board_from_production,
  member: m.board_from_member,
  loop: m.board_from_loop,
  instruction: m.board_from_instruction,
  goal: m.board_from_goal,
  issue: m.board_from_issue,
  bell: m.board_from_bell,
  check: m.board_from_check,
};

const format = (at: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(getLocale(), { ...options, timeZone: zone() }).format(new Date(at));
export const shortDate = (at: string) => format(at, { day: '2-digit', month: '2-digit' });
export const longDay = (at: string) => format(at, { day: 'numeric', month: 'long' });
export const moment = (at: string) =>
  format(at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const dayHour = (at: string) => ({
  day: format(at, { day: 'numeric', month: 'short' }),
  hour: format(at, { hour: '2-digit', minute: '2-digit' }),
});

export function startText({ start, plan }: Card): string {
  if (plan)
    return plan.notBefore
      ? m.board_plan_date({ date: dayLabel(plan.notBefore) })
      : m.board_in_plan();
  if (start?.cut) return m.board_cut();
  if (start?.at) return m.board_at(dayHour(start.at));
  if (start?.failure) return m.board_not_started();
  return start?.after ? m.board_after({ number: start.after }) : m.board_free();
}

export function stepText({ step, plan }: Card): string {
  if (plan) return m.board_plan_doing();
  if (step?.kind === 'verify') return m.board_verifying();
  if (step?.kind === 'asked') return m.board_asked();
  if (step?.kind === 'resumes' && step.at) return m.board_resumes(dayHour(step.at));
  return step?.text ?? m.board_building();
}

const PLAN_LANE = { todo: 'todo', decide: 'todo', doing: 'doing', done: 'done' } as const;

/** What the plan holds and Pono has no spec for (spec 053): a project's board shows it too. */
export function plannedCards(
  project: BoardCard['project'],
  map: RoadmapResponse['roadmap'],
): Card[] {
  return (map?.phases ?? [])
    .flatMap((phase) => phase.specs)
    .flatMap((spec): Card[] =>
      spec.pono || spec.column === 'abandoned'
        ? []
        : [
            {
              id: `plan:${spec.id}`,
              lane: PLAN_LANE[spec.column],
              project,
              number: spec.id,
              title: spec.name,
              specId: null,
              workId: null,
              path: `/projects/${project.slug}?tab=work&view=phases`,
              at: null,
              by: null,
              agent: null,
              start: null,
              step: null,
              waiting: null,
              online: false,
              measuring: false,
              effect: null,
              plan: spec,
            },
          ],
    );
}
