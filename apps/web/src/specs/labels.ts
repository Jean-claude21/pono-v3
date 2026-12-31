import { zone } from '@/shell/zone.ts';
import type { SpecResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { WORK_FAILURE } from '@/works/labels.ts';

export type SpecState = SpecResponse['state'];
export type Gate = NonNullable<SpecResponse['gate']>;

export const SPEC_STATE_LABEL: Record<SpecState, () => string> = {
  proposed: m.spec_state_proposed,
  validated: m.spec_state_validated,
  in_progress: m.spec_state_in_progress,
  to_review: m.spec_state_to_review,
  on_staging: m.spec_state_on_staging,
  abandoned: m.spec_state_abandoned,
};

export const GATE_NOTE: Record<Gate, () => string> = {
  validate: m.spec_gate_validate,
  review: m.spec_gate_review,
  stuck: m.spec_gate_stuck,
  queued: m.spec_gate_queued,
};

export const decisionLabel = (gate: string, answer: string, source?: string): string =>
  source === 'pono'
    ? m.spec_decision_test_pono()
    : answer === 'abandon'
      ? m.spec_decision_abandon()
      : answer === 'change'
        ? m.spec_decision_change()
        : gate === 'review'
          ? m.spec_decision_review_yes()
          : m.spec_decision_validate_yes();

export function specStateClass(state: SpecState): string {
  if (state === 'on_staging') return 'state ok';
  if (state === 'abandoned') return 'state idle';
  if (state === 'in_progress') return 'state';
  return 'state wait';
}

/** Why a work stopped before its end, what it did being kept (064). */
const CUT: Record<string, () => string> = {
  trial_spent: m.included_spent,
  agent_silent: m.work_failure_agent_silent,
  agent_exited: m.work_failure_agent_exited,
};

/** Why a step did not go through, in the person's words. */
export const SPEC_FAILURE: Record<string, () => string> = {
  not_mergeable: m.spec_failure_not_mergeable,
  conflict: m.spec_failure_conflict,
  ci_red: m.spec_failure_ci_red,
  ...CUT,
};
export const specFailure = (code: string) => (SPEC_FAILURE[code] ?? m.spec_failure_start)();

/**
 * The gates that wait for the person (shown under « To decide »); not a spec Pono starts again by
 * itself once the usage limit lifts (spec 037).
 */
export const needsPerson = (spec: SpecResponse) =>
  (spec.gate === 'validate' && !spec.autostart?.at) ||
  (spec.gate === 'review' && !spec.accepting) ||
  (spec.gate === 'stuck' && !spec.quota?.resumesAt);

export const dayAndHour = (at: string) => ({
  day: new Date(at).toLocaleDateString(getLocale(), { weekday: 'long', timeZone: zone() }),
  hour: new Date(at).toLocaleTimeString(getLocale(), {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: zone(),
  }),
});

/** A day the person chose, up to a year ahead: the weekday alone would not say which. */
const dated = (at: string) => ({
  ...dayAndHour(at),
  day: new Date(at).toLocaleDateString(getLocale(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: zone(),
  }),
});

/** The agent's usage limit was reached: when Pono starts it again (037), else when it lifts (017). */
export function quotaNote({ until, resumesAt }: NonNullable<SpecResponse['quota']>): string {
  if (resumesAt) return m.spec_gate_quota_planned(dayAndHour(resumesAt));
  return until ? m.spec_gate_quota(dayAndHour(until)) : m.spec_gate_quota_unknown();
}

/** What the person reads about a spec's gate: the usage limit first, when it is the reason. */
export function gateNote(
  spec: Pick<SpecResponse, 'gate' | 'quota'> &
    Partial<
      Pick<
        SpecResponse,
        | 'proposedBy'
        | 'proposer'
        | 'autostart'
        | 'state'
        | 'independent'
        | 'askWaiting'
        | 'catchingUp'
        | 'notBefore'
        | 'accepting'
        | 'dateOff'
        | 'failure'
        | 'lastWork'
      >
    >,
): string | null {
  if (spec.catchingUp) return m.spec_catching_up();
  if (spec.accepting) return m.spec_gate_accepting();
  if (spec.askWaiting) return m.spec_gate_asked();
  if (spec.quota) return quotaNote(spec.quota);
  // The reason first: « nothing was pushed » says nothing of an agent its provider refused.
  if (spec.gate === 'stuck' && spec.lastWork?.failure)
    return m.spec_gate_stopped({
      why: (WORK_FAILURE[spec.lastWork.failure] ?? WORK_FAILURE.agent_error!)(),
    });
  if (spec.gate === 'review' && spec.failure && CUT[spec.failure]) return m.spec_gate_cut();
  if (spec.gate === 'queued' && spec.notBefore && spec.dateOff) return m.spec_gate_date_off();
  if (spec.gate === 'queued' && spec.notBefore) return m.spec_gate_dated(dated(spec.notBefore));
  if (spec.gate === 'queued' && spec.independent) return m.spec_gate_queued_independent();
  if (spec.gate === 'validate' && spec.autostart?.at)
    return m.spec_autostart_at(dayAndHour(spec.autostart.at));
  if (spec.gate === 'validate' && spec.autostart?.held)
    return spec.autostart.held === 'budget' ? m.spec_held_budget() : m.spec_held_no_window();
  if (spec.gate === 'validate' && spec.proposedBy === 'member')
    return spec.proposer
      ? m.spec_gate_validate_member({ login: spec.proposer })
      : m.spec_gate_validate_former();
  if (spec.gate === 'validate' && spec.proposedBy === 'routine')
    return m.spec_gate_validate_routine();
  if (spec.gate === 'validate' && spec.proposedBy === 'production')
    return m.spec_gate_validate_production();
  if (spec.gate === 'validate' && spec.proposedBy === 'loop') return m.spec_gate_validate_loop();
  if (spec.gate === 'validate' && spec.proposedBy === 'instruction')
    return m.spec_gate_validate_instruction();
  if (spec.gate === 'validate' && spec.proposedBy === 'goal') return m.spec_gate_validate_goal();
  if (spec.gate === 'validate' && spec.proposedBy === 'issue') return m.spec_gate_validate_issue();
  if (spec.gate === 'validate' && spec.proposedBy === 'bell') return m.spec_gate_validate_bell();
  if (spec.gate === 'validate' && spec.proposedBy === 'check') return m.spec_gate_validate_check();
  if (spec.gate === 'validate' && spec.proposedBy === 'review')
    return m.spec_gate_validate_review();
  return spec.gate ? GATE_NOTE[spec.gate]() : null;
}
