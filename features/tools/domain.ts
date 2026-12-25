import { z } from 'zod';
import { TOOL_CATEGORIES } from '@pono/contracts';

export const Category = z.enum(TOOL_CATEGORIES);
export type Category = z.infer<typeof Category>;

export type Scope = 'development' | 'production';
export type Mode = 'test' | 'live';
const LIVE = ['production'] as const;
/**
 * What the application receives when a project chooses a tool: how the place is chosen, then the slots
 * a tool fills, each with the name the starter reads. A category absent from here gives nothing.
 */
export const GIVES: Partial<
  Record<
    Category,
    {
      by: 'place' | 'sender';
      scopes: readonly Scope[];
      names: Readonly<Record<string, string>>;
      /** Where, on the application, the tool says something happened. */
      bell?: string;
    }
  >
> = {
  email: {
    by: 'sender',
    scopes: ['development', 'production'],
    names: { key: 'MAIL_API_KEY', sender: 'MAIL_FROM' },
  },
  // The test version takes no real money, and the live one no pretend money.
  payment: {
    by: 'place',
    scopes: ['development', 'production'],
    names: { provider: 'PAYMENT_WITH', key: 'PAYMENT_SECRET_KEY' },
    bell: '/api/payments/webhook',
  },
  // The live site only: a trial is neither a visitor nor an incident.
  errors: { by: 'place', scopes: LIVE, names: { dsn: 'ERRORS_DSN' } },
  audience: { by: 'place', scopes: LIVE, names: { to: 'VISITS_TO' } },
};

/** At most this many accounts for one person. */
export const TOOL_LIMIT = 30;

const text = (max: number) => z.string().trim().max(max);

/** What the person gives to connect a tool; the key comes in the body only. */
export const NewTool = z.object({
  kind: text(40).min(1),
  label: text(60).default(''),
  address: text(300).default(''),
  /** For a tool that also takes a name and a password: the name, the password being the key. */
  user: text(200).default(''),
  key: text(4000).default(''),
  /** For a tool with two keys: the one for tests, `key` being the real one. */
  testKey: text(4000).default(''),
});

/** What the person chooses for a project in one category. */
export const ToolChoice = z.object({
  tool: z.uuid(),
  place: text(200).nullish(),
  /** E-mails: the address the application sends from. */
  sender: text(254).nullish(),
});
export type ToolChoice = z.infer<typeof ToolChoice>;

/** The default tool for one need (spec 046): its kind, and the account once there is one. */
export const StackChoice = z.object({
  kind: text(40).min(1),
  tool: z.uuid().nullish(),
  place: text(200).nullish(),
  sender: text(254).nullish(),
});

/** The vault context of a key: bound to its account and its tool. */
export const sealContext = (accountId: string, toolId: string) => `tool:${accountId}:${toolId}`;

/**
 * The address of a self-hosted tool, without its path's end. Only `https`: over `http` the key would
 * travel in clear. No sign-in in the address, no query.
 */
export function checkAddress(raw: string, exact = false): string | null {
  const typed = raw.trim();
  const full = /^[a-z][a-z0-9+.-]*:\/\//i.test(typed) ? typed : `https://${typed}`;
  if (!URL.canParse(full)) return null;
  const url = new URL(full);
  if (url.protocol !== 'https:' || url.username || url.password) return null;
  if (!url.hostname.includes('.') && !url.hostname.startsWith('[')) return null;
  // A server answers at one exact address; its key goes in the key's field, not in there.
  if (exact) return url.search || url.hash ? null : `${url.origin}${url.pathname}`;
  return `${url.origin}${url.pathname}`.replace(/\/+$/, '');
}

export interface Place {
  id: string;
  name: string;
  /** Something new is made there; its `name` is then where, empty for the account itself. */
  fresh?: boolean;
}

/** What is sealed: the key, or the name and the password on two lines. */
export const keyOf = (user: string, key: string) => (user ? `${user}\n${key}` : key);

/** The same for a real key and one for tests; a blank one keeps what was there. */
export function keysOf(input: { key: string; testKey: string }, before = '\n'): string {
  const [live, test] = before.split('\n');
  return `${input.key || live}\n${input.testKey || test}`;
}

/** The place asked, or the only one there is; `undefined` when the person must choose. */
export function placeFor(places: readonly Place[], asked: string | null | undefined) {
  if (asked) return places.find((p) => p.id === asked);
  return places.length === 1 ? places[0] : undefined;
}

/** The sender's domain among those the account may send from (a subdomain is its own domain). */
export function senderPlace(places: readonly Place[], sender: string): Place | undefined {
  if (!/^[^\s@<>"']+@[^\s@<>"']+$/.test(sender)) return undefined;
  const domain = sender.split('@')[1]!.toLowerCase();
  return places.find((p) => p.name.toLowerCase() === domain);
}

/** A label nobody has yet: the name of the tool, then « name 2 »… */
export function freeLabel(wanted: string, taken: readonly string[]): string {
  const used = new Set(taken.map((l) => l.toLowerCase()));
  const base = wanted.slice(0, 55);
  let label = base;
  for (let n = 2; used.has(label.toLowerCase()); n += 1) label = `${base} ${n}`;
  return label;
}
