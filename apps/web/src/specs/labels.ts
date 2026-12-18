import type { SpecResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';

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

export function specStateClass(state: SpecState): string {
  if (state === 'on_staging') return 'state ok';
  if (state === 'abandoned') return 'state idle';
  if (state === 'in_progress') return 'state';
  return 'state wait';
}

/** Why a step did not go through, in the person's words. */
export const SPEC_FAILURE: Record<string, () => string> = {
  not_mergeable: m.spec_failure_not_mergeable,
  conflict: m.spec_failure_conflict,
};
export const specFailure = (code: string) => (SPEC_FAILURE[code] ?? m.spec_failure_start)();

/** The gates that wait for the person (shown under « To decide »). */
export const needsPerson = (spec: SpecResponse) =>
  spec.gate === 'validate' || spec.gate === 'review' || spec.gate === 'stuck';
