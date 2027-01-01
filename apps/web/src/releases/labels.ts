import type { LiveChecksResponse, ProjectReleasesResponse } from '@pono/contracts';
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
  release_database_failed: m.release_failure_database,
  release_not_merged: m.release_failure_not_merged,
  release_moved: m.release_failure_moved,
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
  trial_spent: m.included_spent,
  trial_busy: m.included_busy,
  release_not_removed: m.release_problem_not_removed,
  release_busy: m.release_problem_busy,
  release_not_ready: m.release_problem_not_ready,
  release_confirm: m.release_problem_not_ready,
  confirmation_mismatch: m.release_problem_name,
  domain_invalid: m.domain_problem_invalid,
  domain_unknown: m.domain_problem_unknown,
  domain_no_site: m.domain_problem_no_site,
  domain_after_back: m.domain_problem_after_back,
  domain_exists: m.domain_problem_exists,
  domain_used: m.domain_problem_used,
  domain_taken: m.domain_problem_taken,
  domain_later: m.domain_problem_later,
  domain_failed: m.domain_problem_failed,
};
/** Why an action was refused. */
export const actionText = (code: string): string =>
  PROBLEM[code]?.() ??
  (code in FAILURE || code.startsWith('tool_') ? failureText(code) : m.release_problem_other());

const DOMAIN_PROBLEM: Record<string, () => string> = {
  domain_taken: m.domain_problem_taken,
  domain_later: m.domain_wait_later,
  domain_certificate: m.domain_wait_certificate,
};
/** Why a domain whose records are right is not in service yet. */
export const domainProblem = (code: string): string =>
  (DOMAIN_PROBLEM[code] ?? m.domain_wait_failed)();

/** What Pono read for one record, and what is left to do. */
export function recordText(state: string, seen: readonly string[]): string {
  const read = seen.join(', ');
  if (state === 'ok') return m.domain_record_ok();
  if (state === 'extra') return m.domain_record_extra({ seen: read });
  return state === 'wrong' ? m.domain_record_wrong({ seen: read }) : m.domain_record_missing();
}

const SIGNAL_PROBLEM: Record<string, () => string> = {
  agent_not_connected: m.release_problem_agent,
  trial_spent: m.included_spent,
  trial_busy: m.included_busy,
  signal_closed: m.signals_problem_closed,
  measures_ready: m.measures_problem_ready,
  measures_no_tool: m.measures_problem_no_tool,
  figure_what: m.figures_problem_what,
  figure_asked: m.figures_problem_asked,
  signals_ready: m.signals_problem_ready,
};
/** Why asking for a repair was refused. */
export const signalProblem = (code: string): string =>
  (SIGNAL_PROBLEM[code] ?? m.release_problem_other)();

const LOOP_PROBLEM: Record<string, () => string> = {
  invalid_loop: m.loops_problem_invalid,
  loop_offline: m.loops_problem_offline,
  loop_measure: m.loops_problem_measure,
  loop_value: m.loops_value_wrong,
  loops_full: m.loops_problem_full,
  not_found: m.loops_problem_gone,
};
/** Why a loop was not kept (spec 042). */
export const loopProblem = (code: string): string =>
  (LOOP_PROBLEM[code] ?? m.release_problem_other)();

const GOAL_PROBLEM: Record<string, () => string> = {
  invalid_goal: m.loops_problem_invalid,
  goal_offline: m.loops_problem_offline,
  goal_measure: m.loops_problem_measure,
  goal_target: m.goals_problem_target,
  goal_day: m.goals_problem_day,
  goal_reached: m.goals_problem_reached,
  goal_running: m.goals_problem_running,
  goal_choice: m.goals_problem_choice,
  goal_counted: m.goals_problem_counted,
  agent_not_connected: m.goals_problem_agent,
  not_found: m.goals_problem_gone,
};
/** Why a goal was not kept or changed (spec 043). */
export const goalProblem = (code: string): string =>
  (GOAL_PROBLEM[code] ?? m.release_problem_other)();

/** Failures before anything moved at the host: the text already says that nothing went live. */
export const NOTHING_ONLINE: ReadonlySet<string> = new Set([
  'release_database_failed',
  'release_not_merged',
  'release_moved',
]);

type Check = LiveChecksResponse['checks'][number];
export const CHECK_LABEL: Record<Check['id'], () => string> = {
  test: m.release_check_test,
  ci: m.release_check_ci,
  keys: m.release_check_keys,
  migrations: m.release_check_migrations,
  load: m.release_check_load,
};
const WHY: Record<string, (items: { items: string }) => string> = {
  test_missing: () => m.release_why_test_missing(),
  test_moving: () => m.release_why_test_moving(),
  test_failed: () => m.release_why_test_failed(),
  test_behind: () => m.release_why_test_behind(),
  ci_failure: m.release_why_ci_failure,
  ci_pending: () => m.release_why_ci_pending(),
  ci_none: () => m.release_why_ci_none(),
  keys_missing: m.release_why_keys_missing,
  migrations_breaking: m.release_why_migrations_breaking,
  migrations_unread: () => m.release_why_migrations_unread(),
};
export const checkWhy = (reason: string, items: readonly string[]) =>
  reason === 'load_low'
    ? Number(items[0])
      ? m.release_why_load_low({ held: items[0]!, wanted: items[1]! })
      : m.release_why_load_none({ wanted: items[1]! })
    : (WHY[reason]?.({ items: items.join(', ') }) ?? '');
