import type { ProjectReleasesResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { problemText } from '@/tools/labels.ts';

export type Release = ProjectReleasesResponse['releases'][number];
type State = Release['state'];

export const RELEASE_LABEL: Record<State, () => string> = {
  starting: m.release_state_starting,
  building: m.release_state_building,
  checking: m.release_state_checking,
  live: m.release_state_live,
  failed: m.release_state_failed,
  replaced: m.release_state_replaced,
};
const TONE: Record<State, string> = {
  starting: 'state',
  building: 'state',
  checking: 'state',
  live: 'state ok',
  failed: 'state bad',
  replaced: 'state idle',
};
export const releaseClass = (state: State) => TONE[state];
export const isMoving = (state: State | undefined) =>
  state === 'starting' || state === 'building' || state === 'checking';

const FAILURE: Record<string, () => string> = {
  release_build: m.release_failure_build,
  release_no_answer: m.release_failure_no_answer,
  release_timeout: m.release_failure_timeout,
  release_no_hosting: m.release_failure_no_hosting,
  site_address_insecure: m.release_failure_address,
  site_no_address: m.release_failure_address,
  code_host_failed: m.release_failure_code_host,
};
/** Why a release failed, in the person's words. */
export const failureText = (code: string | null): string =>
  code?.startsWith('tool_')
    ? problemText(code)
    : (FAILURE[code ?? ''] ?? m.release_failure_other)();

/** What the agent can repair: the application itself, not an account or a key. */
export const isRepairable = (code: string | null) =>
  code === 'release_build' || code === 'release_no_answer';

const PROBLEM: Record<string, () => string> = {
  agent_not_connected: m.release_problem_agent,
  release_not_removed: m.release_problem_not_removed,
};
/** Why an action was refused. */
export const actionText = (code: string): string =>
  PROBLEM[code]?.() ??
  (code in FAILURE || code.startsWith('tool_') ? failureText(code) : m.release_problem_other());
