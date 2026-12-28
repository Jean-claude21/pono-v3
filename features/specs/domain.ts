import { z } from 'zod';
import { CodingAgent } from '@pono/contracts';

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

export type Effect = 'queue' | 'amend' | 'continue' | 'merge' | 'abandon' | 'say';

/** The gate a spec waits at, if any. `asked`: a request on it waits for the agent (038). */
export function gateOf(state: SpecState, lastWorkEnded: boolean, asked = false): Gate | null {
  if (state === 'in_progress' && asked) return 'queued';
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
export function effectOf(gate: Gate | null, answer: Answer, building = false): Effect | null {
  // Said while the agent works, or on top of what already waits for it: it goes at its next turn (053).
  if (building && answer === 'change' && (gate === null || gate === 'queued')) return 'say';
  if (!gate) return null;
  if (answer === 'abandon') return 'abandon';
  // A remark on a proposal is a « yes, with this »: it joins the request and the spec leaves (038b).
  if (gate === 'validate') return answer === 'yes' ? 'queue' : 'amend';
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
  agent: CodingAgent.optional(),
  /** It needs nothing from the specs still open: it does not wait for them (spec 038). */
  independent: z.boolean().default(false),
  /** The person launches it now (her word validates it); else it waits for her « yes ». */
  launch: z.boolean().default(false),
});
export type NewSpec = z.infer<typeof NewSpec>;

/** When a validated spec may start (spec 053); null: in its turn. */
export const StartOn = z.object({ at: z.iso.datetime({ offset: true }).nullable() });

/** A chosen start is a full hour, ahead, within a year: the one alarm of the server rings on the hour. */
export function startHour(at: Date, now: Date): Date | null {
  const hour = 3_600_000;
  const full = new Date(Math.ceil(+at / hour) * hour);
  return +full > +now && +full - +now <= 366 * 24 * hour ? full : null;
}

export const Decision = z
  .object({
    answer: z.enum(['yes', 'change', 'abandon']),
    comment: z.string().trim().max(8000).optional(),
  })
  .refine((d) => d.answer !== 'change' || (d.comment?.length ?? 0) >= 3, {
    message: 'a change needs a comment',
  });

/** Specs left to review at which Pono and a routine stop building more (spec 038). */
export const MAX_OPEN = 3;

/** What one member may leave waiting for the owner's « yes » (spec 039). */
export const MAX_MEMBER_PROPOSALS = 5;

/**
 * What the agent is told when the pull request conflicts with staging (spec 038). The title comes
 * first: it names the pull request.
 */
export const catchUpPrompt = (title: string) =>
  [
    title,
    '',
    'The code on staging changed since this branch was made, and both changed the same places. Merge it into this branch: `git merge origin/staging` (it is already fetched). Solve each conflict so that what both sides wanted still works; never drop what is on staging. When two files took the same number (a migration, a decision, a plan entry), keep the one of staging and renumber the one of this branch. Then run the checks of the project, commit the merge, and add nothing else.',
  ].join('\n');

/** Automatic relaunches between two words of the person, or two deliveries (spec 037). */
export const MAX_RESUMES = 5;

/** An agent the person can launch, and when its usage limit lifts (null: it can work now). */
export interface AgentLimit {
  agent: CodingAgent;
  until: Date | null;
}

/** The full hour after a limit lifts: every planned task of Pono runs on the hour, none in between. */
export function resumeHour(until: Date, now: Date): Date {
  const hour = 3_600_000;
  // A minute of margin: the agent's clock and Pono's may differ.
  return new Date(Math.ceil((Math.max(+until, +now) + 60_000) / hour) * hour);
}

/** The agent that can work now: the preferred one when it is free, else another; null when none. */
export function freeAgent(
  limits: readonly AgentLimit[],
  preferred: AgentLimit['agent'],
): AgentLimit['agent'] | null {
  const free = limits.filter((l) => l.until === null).map((l) => l.agent);
  return free.includes(preferred) ? preferred : (free[0] ?? null);
}

const CUT = 'The agent that worked on this spec was stopped by its usage limit before the end.';

/**
 * What the interrupted agent had been asked beyond the spec (a « change », a red CI): the last prompt
 * that is not itself a relaunch. Null when it was building the spec from its request.
 */
export function interruptedAsk(
  prompts: readonly string[],
  spec: { request: string },
): string | null {
  const ask = prompts.find((p) => !p.includes(CUT))?.trim();
  return ask && ask !== spec.request.trim() ? ask : null;
}

/** What the agent that takes over is told, after the spec itself. The title names the pull request. */
export const resumePrompt = (title: string, ask: string | null = null) =>
  [
    title,
    '',
    `${CUT} Continue on this branch: read its commits, the tasks already ticked and the files in place first, keep what is right and finish the rest. The last commit may hold unfinished work that Pono saved: check it before you build on it.`,
    // A prompt is 8000 characters at most.
    ...(ask ? ['', 'It was working on this request, still to be done:', ask.slice(0, 7000)] : []),
  ].join('\n');

/** A spec's title: the request's first sentence, 72 characters at most. */
export function titleOf(request: string): string {
  const first = request
    .trim()
    .split(/(?<=[.!?])\s|\n/)[0]!
    .trim()
    .replace(/[.!?]$/, '');
  return first.length > 72 ? `${first.slice(0, 71).trimEnd()}…` : first;
}
