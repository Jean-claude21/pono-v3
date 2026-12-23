import type { ToolCategory } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';

export const CATEGORY_LABEL: Record<ToolCategory, () => string> = {
  hosting: m.tool_hosting,
  database: m.tool_database,
  email: m.tool_email,
  errors: m.tool_errors,
};

/** What an account of this category does for a project. */
export const CATEGORY_NOTE: Record<ToolCategory, () => string> = {
  hosting: m.tool_hosting_note,
  database: m.tool_database_note,
  email: m.tool_email_note,
  errors: m.tool_errors_note,
};

/** Where a tool puts things, in its own words. */
export const PLACE_LABEL: Record<ToolCategory, () => string> = {
  hosting: m.tool_place_hosting,
  database: m.tool_place_database,
  email: m.tool_place_email,
  errors: m.tool_place_errors,
};

/** Error codes the API answers with, in the person's words. */
const PROBLEM: Record<string, () => string> = {
  tool_key_refused: m.tool_error_key_refused,
  tool_key_limited: m.tool_error_key_limited,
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
};
export const problemText = (code: string | null | undefined): string =>
  (PROBLEM[code ?? ''] ?? m.tool_error_failed)();

/** A thing the agent reads at a tool: a message named after it, as the adapters name them. */
export function readLabel(what: string): string {
  const text = (m as unknown as Record<string, unknown>)[`tool_read_${what}`];
  return typeof text === 'function' ? (text as () => string)() : what;
}

/** How to make the key of a kind of tool: a message named after it, so no kind is written here. */
export function keyHelp(kind: string): string | null {
  const text = (m as unknown as Record<string, unknown>)[`tool_help_${kind}`];
  return typeof text === 'function' ? (text as () => string)() : null;
}
