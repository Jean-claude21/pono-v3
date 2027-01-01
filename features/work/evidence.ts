import { PREVIEW_PORT } from './domain.ts';
import type { SandboxHost } from './ports.ts';
import { FIGURES_PASS_FILE } from './previews.ts';

/**
 * What no capture shows and Pono can read by itself (spec 076): the totals the application tells, and
 * what the repository's checks said of this version. Facts for the verifier, never the agent's word.
 */
export type ChecksState = 'none' | 'pending' | 'success' | 'failure' | 'not_started';

const MAX_TOLD = 6000;
const DAY = 86_400_000;

/** The answer of the application, kept only when it is the one Pono knows. */
export function figuresSaid(answer: string): string | null {
  let raw: unknown;
  try {
    raw = JSON.parse(answer);
  } catch {
    return null;
  }
  const figures = (raw as { figures?: unknown } | null)?.figures;
  if (!Array.isArray(figures) || !figures.length) return null;
  const told = JSON.stringify(raw);
  return told.length > MAX_TOLD
    ? null
    : `Pono asked the running application, on its own database and after the journeys, for the totals it tells of the last seven days ("now") and the seven before ("before"). This is its whole answer, null when unknown. A "share" goes from 0 to 1 and Pono shows it as a percentage: 0.5 is 50 for 100, and is right. ${told}`;
}

/** Nothing when the application tells no figure, as most do not. */
export async function readFigures(
  host: SandboxHost,
  externalId: string,
  now: Date,
): Promise<string | null> {
  // The hour under way is counted too: the journeys were just played.
  const to = +now + 3_600_000;
  const at = (days: number) => new Date(to - days * DAY).toISOString();
  const asked = `from=${at(14)}&middle=${at(7)}&to=${at(0)}`;
  const read = await host
    .run(
      externalId,
      `curl -sf -m 15 -H "authorization: Bearer $(cat ${FIGURES_PASS_FILE})" 'http://127.0.0.1:${PREVIEW_PORT}/api/figures?${asked}' || true`,
      30_000,
    )
    .catch(() => null);
  return read ? figuresSaid(read.stdout.trim()) : null;
}

const ABOUT_TESTS = /\btests?\b/i;
const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** The checks are waited for a little, only when a criterion speaks of a test. */
export async function readChecks(
  input: {
    criteria: readonly string[];
    checks?: (() => Promise<{ state: ChecksState }>) | undefined;
  },
  wait = 61_000,
): Promise<string | null> {
  if (!input.checks || !input.criteria.some((one) => ABOUT_TESTS.test(one))) return null;
  for (let i = 0; i < 3; i += 1) {
    if (i) await pause(wait);
    const state = (await input.checks().catch(() => null))?.state;
    if (state === 'success')
      return "The code host ran the repository's own checks, its tests among them, on this version: all passed.";
    if (state !== 'pending') return null;
  }
  return null;
}

/** The test files this version adds or changes, by name only. */
export async function readTests(
  host: SandboxHost,
  externalId: string,
  dir: string,
): Promise<string | null> {
  const read = await host
    .run(
      externalId,
      `cd ${dir} && git diff --name-only origin/staging...HEAD 2>/dev/null | grep -E '(^|/)tests?/|\\.(test|spec)\\.' | head -20 || true`,
      20_000,
    )
    .catch(() => null);
  const files = read?.stdout.trim().split('\n').filter(Boolean) ?? [];
  return files.length ? `Test files this version adds or changes: ${JSON.stringify(files)}.` : null;
}
