import type { ProjectSummary } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';

type Step = NonNullable<ProjectSummary['failedStep']>;

export const STATE_LABEL: Record<ProjectSummary['state'], () => string> = {
  creating: m.project_state_creating,
  ready: m.project_state_ready,
  failed: m.project_state_failed,
};

export const STEP_LABEL: Record<Step, () => string> = {
  repository: m.project_step_repository,
  seed: m.project_step_seed,
  ci: m.project_step_ci,
  staging_branch: m.project_step_staging_branch,
  protection: m.project_step_protection,
  database_production: m.project_step_database_production,
  database_staging: m.project_step_database_staging,
};

/** Error codes the API answers with, in the person's words. */
export const PROJECT_PROBLEM: Record<string, () => string> = {
  repository_exists: m.project_error_repository_exists,
  repository_not_found: m.project_error_repository_not_found,
  repository_not_allowed: m.project_error_repository_not_allowed,
  repository_empty: m.project_error_repository_empty,
  invalid_repository: m.project_error_invalid_repository,
  repository_in_pono: m.project_error_repository_in_pono,
  project_exists: m.project_error_project_exists,
  reconnect_required: m.project_error_reconnect,
  hosts_unconfigured: m.project_error_unconfigured,
  invalid_project: m.project_error_invalid,
  release_not_removed: m.release_problem_not_removed,
  host_failed: m.project_error_host_failed,
  confirmation_mismatch: m.project_error_confirmation_mismatch,
  work_running: m.project_error_work_running,
  tool_place_missing: m.tool_error_place,
  tool_unknown: m.tool_error_failed,
  stack_database_missing: m.stack_error_database,
};

/** Database regions as people know them. */
export const REGION_LABEL: Record<string, () => string> = {
  'aws-eu-central-1': m.region_frankfurt,
};

export function stateClass(state: ProjectSummary['state']): string {
  return state === 'ready' ? 'state ok' : state === 'failed' ? 'state bad' : 'state';
}
