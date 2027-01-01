/**
 * The work whose pictures show the application: the last one, unless it ended with nothing to change,
 * and the version before it is still what the person looks at (spec 076).
 */
export function shownWork(
  works: readonly { id: string; delivery: { state: string } | null }[],
): string | null {
  const last = works[0];
  if (!last) return null;
  // A work still running has delivered nothing yet, and says so with null.
  if (last.delivery?.state !== 'nothing') return last.id;
  return (works.find((work) => work.delivery?.state === 'pushed') ?? last).id;
}
