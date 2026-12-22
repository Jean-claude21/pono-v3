import type { Category, Place } from './domain.ts';

/** A failure a person can act on; `code` is translated by the console. */
export type ToolProblem =
  /** The tool does not know this key. */
  | 'tool_key_refused'
  /** The key is known but lacks rights. */
  | 'tool_key_limited'
  /** The tool's API is turned off (self-hosted). */
  | 'tool_api_off'
  /** Private, unencrypted or redirecting address. */
  | 'tool_address_refused'
  /** No usable answer. */
  | 'tool_unreachable';

export const TOOL_PROBLEMS: readonly ToolProblem[] = [
  'tool_key_refused',
  'tool_key_limited',
  'tool_api_off',
  'tool_address_refused',
  'tool_unreachable',
];

export interface ToolAccess {
  key: string;
  /** The address of a self-hosted tool; null for a service with a single address. */
  address: string | null;
}

/** One kind of tool Pono can use, as its adapter gives it. Errors carry a `ToolProblem` as `code`. */
export interface ToolHost {
  id: string;
  name: string;
  category: Category;
  /** The person gives the address of their own server. */
  selfHosted: boolean;
  /** Where the key is made; for a self-hosted tool, a path added to its address. */
  keyPage: string;
  /** Tries the key: whose account it is, and where it can put things. */
  probe(access: ToolAccess): Promise<{ identity: string; places: Place[] }>;
  /** E-mails: a key that only sends, from one domain, made and removed for a project. */
  mail?: {
    /** The service the application calls, opened in the sandbox's network. */
    host: string;
    issue(
      access: ToolAccess,
      input: { name: string; place: string },
    ): Promise<{ id: string; key: string }>;
    /** Already gone counts as done. */
    revoke(access: ToolAccess, id: string): Promise<void>;
  };
}
