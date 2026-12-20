import { z } from 'zod';

/** The path of a spec (architecture §3). « Verified » (018) and production (026) come later. */
export const SPEC_STATES = [
  'proposed',
  'validated',
  'in_progress',
  'to_review',
  'on_staging',
  'abandoned',
] as const;
export type SpecState = (typeof SPEC_STATES)[number];

export type Answer = 'yes' | 'change' | 'abandon';
/** Where the person's word is awaited. `stuck`: the agent ended and the spec has no pull request. */
export type Gate = 'validate' | 'review' | 'stuck' | 'queued';

export type Effect = 'queue' | 'continue' | 'merge' | 'abandon';

/** The gate a spec waits at, if any. */
export function gateOf(state: SpecState, lastWorkEnded: boolean): Gate | null {
  if (state === 'proposed') return 'validate';
  if (state === 'to_review') return 'review';
  if (state === 'in_progress' && lastWorkEnded) return 'stuck';
  if (state === 'validated') return 'queued';
  return null;
}

/**
 * What the person's answer does at a gate; `null` when that answer is not allowed there. Only the
 * person moves a spec onto staging (« yes » at review).
 */
export function effectOf(gate: Gate | null, answer: Answer): Effect | null {
  if (!gate) return null;
  if (answer === 'abandon') return 'abandon';
  if (gate === 'validate') return answer === 'yes' ? 'queue' : null;
  if (gate === 'review') return answer === 'yes' ? 'merge' : 'continue';
  if (gate === 'stuck') return answer === 'change' ? 'continue' : null;
  return null;
}

export const NewSpec = z.object({
  request: z.string().trim().min(3).max(8000),
  title: z.string().trim().min(3).max(120).optional(),
  criteria: z.array(z.string().trim().min(3).max(300)).max(20).default([]),
  /** The steps it is built in (spec 017). */
  tasks: z.array(z.string().trim().min(3).max(300)).max(20).default([]),
  agent: z.enum(['claude', 'codex']).optional(),
  /** The person launches it now (her word validates it); else it waits for her « yes ». */
  launch: z.boolean().default(false),
});
export type NewSpec = z.infer<typeof NewSpec>;

export const Decision = z
  .object({
    answer: z.enum(['yes', 'change', 'abandon']),
    comment: z.string().trim().max(8000).optional(),
  })
  .refine((d) => d.answer !== 'change' || (d.comment?.length ?? 0) >= 3, {
    message: 'a change needs a comment',
  });

/** A spec's title: the request's first sentence, 72 characters at most. */
export function titleOf(request: string): string {
  const first = request
    .trim()
    .split(/(?<=[.!?])\s|\n/)[0]!
    .trim()
    .replace(/[.!?]$/, '');
  return first.length > 72 ? `${first.slice(0, 71).trimEnd()}…` : first;
}
