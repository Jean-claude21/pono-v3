import { zone } from '@/shell/zone.ts';
import type { WorkResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';

export type WorkState = WorkResponse['state'];

export const WORK_STATE_LABEL: Record<WorkState, () => string> = {
  starting: m.work_state_starting,
  running: m.work_state_running,
  done: m.work_state_done,
  stopped: m.work_state_stopped,
  interrupted: m.work_state_interrupted,
  waiting_quota: m.work_state_waiting_quota,
  failed: m.work_state_failed,
};

export const isLive = (state: WorkState) => state === 'starting' || state === 'running';

export function workStateClass(state: WorkState): string {
  if (state === 'done') return 'state ok';
  if (state === 'failed' || state === 'interrupted') return 'state bad';
  if (state === 'stopped') return 'state idle';
  return 'state';
}

/** Why a work ended early, in the person's words. */
export const WORK_FAILURE: Record<string, () => string> = {
  agent_exited: m.work_failure_agent_exited,
  agent_lost: m.work_failure_agent_lost,
  agent_silent: m.work_failure_agent_silent,
  sandbox_unreachable: m.work_failure_sandbox_unreachable,
  sandbox_stopped: m.work_failure_sandbox_stopped,
  agent_token_rejected: m.work_failure_agent_token_rejected,
  agent_error: m.work_failure_agent_error,
  trial_spent: m.included_spent,
  bridge_unreachable: m.work_failure_bridge_unreachable,
};

/** Error codes the work routes answer with. */
export const WORK_PROBLEM: Record<string, () => string> = {
  work_busy: m.works_error_busy,
  agent_not_connected: m.works_error_not_connected,
  trial_spent: m.included_spent,
  trial_busy: m.included_busy,
  agent_unavailable: m.works_error_not_connected,
  invalid_work: m.works_error_invalid,
  work_not_running: m.works_error_not_running,
  sandbox_busy: m.sandbox_error_busy,
  sandbox_unconfigured: m.sandbox_error_unconfigured,
  environment_failed: m.sandbox_error_environment,
  bridge_unreachable: m.work_failure_bridge_unreachable,
  database_branches_full: m.works_error_branches_full,
  database_failed: m.works_error_database,
  git_failed: m.works_error_git,
  download_incomplete: m.works_error_git,
  host_failed: m.project_error_host_failed,
  sandbox_not_running: m.sandbox_error_preview,
  preview_unavailable: m.sandbox_error_preview,
  preview_other_spec: m.preview_error_other_spec,
};

export const workProblem = (code: string | null | undefined) =>
  (WORK_PROBLEM[code ?? ''] ?? WORK_PROBLEM.host_failed!)();

/** The written rule's lines, as the feed explains a refusal. */
export const RULE_LABEL: Record<string, () => string> = {
  git_push: m.work_rule_git_push,
  external_fetch: m.work_rule_external_fetch,
  remove_outside: m.work_rule_remove_outside,
  workflows: m.work_rule_workflows,
};

export const dateTime = (iso: string) =>
  new Intl.DateTimeFormat(getLocale(), {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: zone(),
  }).format(new Date(iso));

export const clock = (iso: string) =>
  new Intl.DateTimeFormat(getLocale(), {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone: zone(),
  }).format(new Date(iso));

/** « 3 min », « 45 s »: from launch to end (or now). */
export function duration(fromIso: string, toIso: string | null): string {
  const seconds = Math.max(
    0,
    Math.round(((toIso ? Date.parse(toIso) : Date.now()) - Date.parse(fromIso)) / 1000),
  );
  const unit = seconds >= 60 ? 'minute' : 'second';
  return new Intl.NumberFormat(getLocale(), {
    style: 'unit',
    unit,
    unitDisplay: 'short',
  }).format(unit === 'minute' ? Math.round(seconds / 60) : seconds);
}

/** The kinds of secret the push checks name. */
export const SECRET_LABEL: Record<string, () => string> = {
  model_token: m.secret_model_token,
  pono_pass: m.secret_pono_pass,
  code_host_token: m.secret_code_host_token,
  private_key: m.secret_private_key,
  database_url: m.secret_database_url,
  cloud_key: m.secret_cloud_key,
  chat_token: m.secret_chat_token,
  jwt: m.secret_jwt,
  known_secret: m.secret_known_secret,
};
