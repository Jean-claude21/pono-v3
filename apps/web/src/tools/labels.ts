import type { ToolCategory } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';

export const CATEGORY_LABEL: Record<ToolCategory, () => string> = {
  hosting: m.tool_hosting,
  database: m.tool_database,
  email: m.tool_email,
  payment: m.tool_payment,
  errors: m.tool_errors,
  audience: m.tool_audience,
};

/** What an account of this category does for a project. */
export const CATEGORY_NOTE: Record<ToolCategory, () => string> = {
  hosting: m.tool_hosting_note,
  database: m.tool_database_note,
  email: m.tool_email_note,
  payment: m.tool_payment_note,
  errors: m.tool_errors_note,
  audience: m.tool_audience_note,
};

/** The same in a few words, for the default tools (spec 046). */
export const STACK_NOTE: Record<ToolCategory, () => string> = {
  hosting: m.stack_note_hosting,
  database: m.stack_note_database,
  email: m.stack_note_email,
  payment: m.stack_note_payment,
  errors: m.stack_note_errors,
  audience: m.stack_note_audience,
};

/** Where a tool puts things, in its own words. */
export const PLACE_LABEL: Record<ToolCategory, () => string> = {
  hosting: m.tool_place_hosting,
  database: m.tool_place_database,
  email: m.tool_place_email,
  payment: m.tool_account,
  errors: m.tool_place_errors,
  audience: m.tool_place_audience,
};

/** Error codes the API answers with, in the person's words. */
const PROBLEM: Record<string, () => string> = {
  tool_key_refused: m.tool_error_key_refused,
  tool_key_limited: m.tool_error_key_limited,
  tool_key_mode: m.tool_error_key_mode,
  tool_key_needed: m.tool_error_key_needed,
  tool_sign_in_ended: m.tool_error_sign_in_ended,
  tool_sign_in_refused: m.tool_error_sign_in_refused,
  tool_sign_in_unavailable: m.tool_error_sign_in_unavailable,
  servers_full: m.tool_error_servers_full,
  ask_decided: m.tool_error_ask_decided,
  tool_api_off: m.tool_error_api_off,
  tool_address_refused: m.tool_error_address,
  tool_unreachable: m.tool_error_unreachable,
  tool_other_account: m.tool_error_other_account,
  tool_in_use: m.tool_error_in_use,
  tool_place_missing: m.tool_error_place,
  tool_sender_refused: m.tool_error_sender,
  tool_site_exists: m.tool_error_site_exists,
  tools_full: m.tool_error_full,
  secrets_full: m.secrets_error_full,
  stack_link: m.stack_error_link,
  stack_account: m.stack_error_account,
  stack_place: m.stack_error_place,
  stack_sender: m.stack_error_sender,
};
/** Whether a page was reached with one of those codes (048b). */
export const isProblem = (code: string | null) => code !== null && Object.hasOwn(PROBLEM, code);
export const problemText = (code: string | null | undefined): string =>
  (PROBLEM[code ?? ''] ?? m.tool_error_failed)();

const BELL_PROBLEM: Record<string, () => string> = {
  invalid_bell: m.bells_problem_invalid,
  too_many_bells: m.bells_problem_full,
  not_found: m.bells_problem_gone,
  arrival_settled: m.bells_problem_settled,
  agent_not_connected: m.bells_problem_agent,
  trial_spent: m.included_spent,
  trial_busy: m.included_busy,
};
/** Why a bell or an arrival was left as it was (spec 049). */
export const bellProblem = (code: string): string =>
  (BELL_PROBLEM[code] ?? m.release_problem_other)();

/** A thing the agent reads at a tool: a message named after it, as the adapters name them. */
export function readLabel(what: string): string {
  const text = (m as unknown as Record<string, unknown>)[`tool_read_${what}`];
  return typeof text === 'function' ? (text as () => string)() : what;
}

/** What the page where a webhook is added asks for besides the address, when that needs saying. */
export function bellHelp(kind: string): string | null {
  const text = (m as unknown as Record<string, unknown>)[`tool_bell_${kind.replace('-', '_')}`];
  return typeof text === 'function' ? (text as () => string)() : null;
}

/** What Pono does at this kind of tool when a project chooses it, when that needs saying. */
export function planHelp(kind: string): string | null {
  const text = (m as unknown as Record<string, unknown>)[`tool_plan_${kind.replace('-', '_')}`];
  return typeof text === 'function' ? (text as () => string)() : null;
}

/** The name of a place; one where something new is made says so. */
export const placeName = ({ name, fresh }: { name: string; fresh?: boolean | undefined }) =>
  fresh ? (name ? m.tool_new_site_in({ place: name }) : m.tool_new_site()) : name;

/** How to make the key of a kind of tool: a message named after it, so no kind is written here. */
export function keyHelp(kind: string): string | null {
  const text = (m as unknown as Record<string, unknown>)[`tool_help_${kind.replace('-', '_')}`];
  return typeof text === 'function' ? (text as () => string)() : null;
}
