import type { PassEnd, PassPoint } from '@pono/contracts';

/** A doubt weighs less than a failure: turning a failure into a doubt is already progress. */
export const weigh = (points: readonly PassPoint[]): number =>
  points.reduce((sum, p) => sum + (p.kind === 'unclear' ? 1 : 2), 0);

/** Passes in a row that may bring nothing better before the loop stops. */
const PATIENCE = 2;

/**
 * What comes after a pass (spec 070), from the weight of every pass since the person's last word,
 * oldest first. `limit`: how many times the agent may be sent back.
 */
export function afterPass(weights: readonly number[], limit: number): PassEnd {
  if (weights.at(-1) === 0) return 'done';
  const before = weights.slice(0, -PATIENCE);
  if (before.length && Math.min(...weights.slice(-PATIENCE)) >= Math.min(...before))
    return 'stalled';
  return weights.length > limit ? 'limit' : 'correct';
}

/** How long the agent sent back may take to begin: past it, its start failed and the person is told. */
const START_MS = 2 * 60_000;

/** The last pass sent the agent back and its new work is not there yet: nobody waits for the person. */
export const sentBack = (
  last: { ended: PassEnd; at: string } | undefined,
  workEndedAt: Date | null,
  now = Date.now(),
): boolean =>
  last?.ended === 'correct' &&
  now - Date.parse(last.at) < START_MS &&
  (!workEndedAt || Date.parse(last.at) > +workEndedAt);
