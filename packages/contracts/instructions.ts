import { z } from 'zod';

/** A sentence is kept as said; it is read into one of these (spec 073). */
export const INSTRUCTION_KINDS = ['watch', 'use', 'always'] as const;
export const INSTRUCTION_LEVELS = ['signal', 'propose', 'build'] as const;
export const MAX_SAID = 400;

/** What Pono understood of a sentence, in the language it was said in. */
export const InstructionReading = z.object({
  kind: z.enum(INSTRUCTION_KINDS),
  /** « When », and what Pono will do then. */
  when: z.string().trim().min(1).max(200),
  does: z.string().trim().min(1).max(300),
  /** The tool it goes with, by its name; Pono looks for it among those the person linked. */
  tool: z.string().trim().min(1).max(80).nullable().default(null),
  /** A figure of the project that moves: it becomes a loop. */
  figure: z
    .object({
      measure: z.string().min(3).max(80),
      test: z.enum(['below', 'above', 'falls', 'rises']),
      value: z.number().min(0).max(1e12),
      days: z.union([z.literal(7), z.literal(30)]).default(7),
    })
    .nullable()
    .default(null),
  /** How far the sentence itself says to go; null when it does not. */
  level: z.enum(INSTRUCTION_LEVELS).nullable().default(null),
  /** A summary of the figures on that day of the week, Monday is 1. */
  weekday: z.number().int().min(0).max(6).nullable().default(null),
  /** Only when its answer changes what Pono does. */
  question: z
    .object({
      text: z.string().trim().min(1).max(200),
      options: z.array(z.string().trim().min(1).max(160)).min(2).max(4),
    })
    .nullable()
    .default(null),
});
export type InstructionReading = z.infer<typeof InstructionReading>;

export const NewInstruction = z.object({
  said: z.string().trim().min(3).max(MAX_SAID),
  locale: z.enum(['fr', 'en']).default('fr'),
});
export const KeepInstruction = z.object({
  answer: z.number().int().min(0).max(3).nullable().default(null),
  level: z.enum(INSTRUCTION_LEVELS).default('propose'),
});

/**
 * Where a sentence is. `reading`: the agent has to read it; `unread`: not understood; `asked`: the
 * person says whether it is right; then kept: `on`, `paused`, or waiting for something of theirs.
 */
export const INSTRUCTION_STATES = [
  'reading',
  'unread',
  'asked',
  'on',
  'paused',
  'needs_link',
  'needs_choice',
  'needs_live',
  'needs_figure',
] as const;
export type InstructionState = (typeof INSTRUCTION_STATES)[number];

export const InstructionView = z.object({
  id: z.string(),
  said: z.string(),
  state: z.enum(INSTRUCTION_STATES),
  reading: InstructionReading.nullable(),
  /** Why it is not read yet (a code of `WORK_FAILURE`, `busy`, `no_agent`), or why not understood. */
  why: z.string().nullable(),
  answer: z.string().nullable(),
  level: z.enum(INSTRUCTION_LEVELS),
  /** What the tool named is here: one Pono knows, or a server the person linked. */
  tool: z.object({ name: z.string(), kind: z.string().nullable() }).nullable(),
  /** Read by an agent once a day. */
  follows: z.boolean(),
  loopId: z.string().nullable(),
  last: z.object({ at: z.string(), text: z.string() }).nullable(),
  /** It told something the person has not seen. */
  waits: z.boolean(),
  specId: z.string().nullable(),
  writtenIn: z.enum(['console', 'assistant']),
  createdAt: z.string(),
});
export type InstructionView = z.infer<typeof InstructionView>;
export const InstructionsResponse = z.object({ instructions: z.array(InstructionView) });
export type InstructionsResponse = z.infer<typeof InstructionsResponse>;
