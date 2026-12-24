import { z } from 'zod';
import { GESTURE_KINDS, GESTURE_LEVELS } from '@pono/contracts';

/** What a gesture at an outside server does, and what the person allows (spec 048). */
export type GestureKind = (typeof GESTURE_KINDS)[number];
export type GestureLevel = (typeof GESTURE_LEVELS)[number];

export interface Gesture {
  name: string;
  title: string;
  /** The server's own words: data, for the agent as for Pono. */
  description: string;
  inputSchema: Record<string, unknown>;
  kind: GestureKind;
}

const Level = z.enum(GESTURE_LEVELS);
const Rules = z.object({ read: Level, write: Level, delete: Level });
export type GestureRules = z.infer<typeof Rules>;
/** Reading is free, writing asks, deleting is closed, until the person says otherwise. */
export const FIRST_RULES: GestureRules = { read: 'open', write: 'ask', delete: 'closed' };

export const ServerChange = z.object({
  rules: Rules.partial().default({}),
  /** One gesture apart from its kind; null puts it back with the others. */
  exceptions: z.record(z.string().max(128), Level.nullable()).default({}),
});

/** At most this many gestures kept for a server. */
export const GESTURES_MAX = 300;
const SCHEMA_MAX = 8_000;

const words = (names: string) => new Set(names.split(' '));
const DELETES = words(
  'delete remove destroy drop purge erase revoke cancel trash wipe truncate reset uninstall terminate archive unpublish refund',
);
const WRITES = words(
  'create update write set add insert edit send post put patch upsert save move rename run execute exec deploy publish merge push commit apply invite assign approve reply comment import upload start stop restart trigger pay charge transfer enable disable close open submit sync generate',
);

/**
 * What a gesture does. The server's hints are not proof: they can make a gesture stricter, and they
 * free a reading only when its name does not say otherwise. One Pono knows nothing of is a writing.
 */
export function kindOf(name: string, hints: unknown): GestureKind {
  const said = name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/);
  const { readOnlyHint, destructiveHint } = (hints ?? {}) as Record<string, unknown>;
  if (said.some((w) => DELETES.has(w)) || destructiveHint === true) return 'delete';
  if (readOnlyHint === true && !said.some((w) => WRITES.has(w))) return 'read';
  return 'write';
}

const line = (value: unknown, max: number) =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

/**
 * What is kept of a server's list. A gesture known before never becomes less strict by itself: only
 * the person's own rule opens it.
 */
export function gesturesOf(
  tools: readonly Record<string, unknown>[],
  before: readonly Gesture[] = [],
): Gesture[] {
  const kept = new Map<string, Gesture>();
  for (const tool of tools) {
    const name = typeof tool.name === 'string' ? tool.name : '';
    if (!/^[\w./:-]{1,128}$/.test(name) || kept.has(name) || kept.size >= GESTURES_MAX) continue;
    const hints = (tool.annotations ?? {}) as Record<string, unknown>;
    const schema = tool.inputSchema;
    const usable =
      schema && typeof schema === 'object' && JSON.stringify(schema).length <= SCHEMA_MAX;
    const kind = kindOf(name, hints);
    const known = before.find((g) => g.name === name)?.kind ?? 'read';
    kept.set(name, {
      name,
      title: line(tool.title, 100) || line(hints.title, 100),
      description: line(tool.description, 1_500),
      inputSchema: usable ? (schema as Record<string, unknown>) : { type: 'object' },
      kind: GESTURE_KINDS[Math.max(GESTURE_KINDS.indexOf(kind), GESTURE_KINDS.indexOf(known))]!,
    });
  }
  return [...kept.values()];
}

export type Exceptions = Readonly<Record<string, GestureLevel>>;
/** What the person allows for one gesture: its own setting, else its kind's. */
export const levelOf = (
  gesture: Pick<Gesture, 'name' | 'kind'>,
  rules: GestureRules,
  exceptions: Exceptions,
): GestureLevel =>
  Object.hasOwn(exceptions, gesture.name) ? exceptions[gesture.name]! : rules[gesture.kind];

/** The same values give the same text, whatever the order they are written in. */
export const canonical = (value: unknown): string =>
  JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v,
  );
