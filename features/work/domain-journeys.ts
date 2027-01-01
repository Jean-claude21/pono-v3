/**
 * The captures of journeys given to the verifier, when they are more than it can read (spec 076).
 * Every journey gets its share in turn, whatever its place in the file: one that is not shown at
 * all would leave its criteria « unclear » for ever.
 */
export interface Taken {
  /** The step broke here: the most useful capture of its journey. */
  failed: boolean;
  /** The agent asked for it by name, or it is where the journey ends. */
  wanted: boolean;
}

/** For each journey, the indexes of the captures kept, in the order they were taken. */
export function shareShots(journeys: readonly (readonly Taken[])[], max: number): number[][] {
  const rank = (shot: Taken) => (shot.failed ? 0 : shot.wanted ? 1 : 2);
  // The latest first among equals: it shows where the steps before it led.
  const ranked = journeys.map((shots) =>
    shots.map((shot, i) => ({ i, rank: rank(shot) })).sort((a, b) => a.rank - b.rank || b.i - a.i),
  );
  const kept: number[][] = journeys.map(() => []);
  let left = max;
  for (let turn = 0; left > 0 && ranked.some((shots) => shots.length > turn); turn += 1) {
    for (const [j, shots] of ranked.entries()) {
      if (left === 0) break;
      const shot = shots[turn];
      if (!shot) continue;
      kept[j]!.push(shot.i);
      left -= 1;
    }
  }
  return kept.map((indexes) => indexes.sort((a, b) => a - b));
}

/** The texts the browser found on the page before step `at`, since the capture before. */
export function readOnPage(steps: readonly object[], after: number, at: number): string {
  const texts = steps
    .slice(after + 1, Math.max(0, at))
    .flatMap((step) => ('see' in step && typeof step.see === 'string' ? [step.see] : []));
  return texts.length
    ? `; the browser read on the page: ${texts.map((t) => `« ${t} »`).join(', ')}`
    : '';
}

/** What a page says of itself, for the verifier: quoted, as it is the application's own text. */
export function headSaid(
  head:
    | { lang: string; title: string; description: string; robots: string; alternates: string[] }
    | null
    | undefined,
): string {
  return head ? `; the browser read in the page's head: ${JSON.stringify(head)}` : '';
}
