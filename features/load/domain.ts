import type { LoadRung } from '@pono/contracts';

/** Visitors at once, one step after the other. */
export const RUNGS = [5, 10, 25, 50, 100] as const;
export const RUNG_MS = 8_000;
/** A visitor reads before opening the next page. */
export const THINK_MS = 1_000;
export const DEFAULT_VISITORS = 25;
const SLOW_MS = 2_000;
const ERRORS = 0.01;
const MAX_PAGES = 5;

/** One page opened: its status, null when nothing answered. */
export interface Hit {
  status: number | null;
  ms: number;
}

const bad = ({ status }: Hit) => status === null || status >= 500 || status === 429;

/** What one number of visitors gave. */
export function rungOf(visitors: number, hits: readonly Hit[]): LoadRung {
  const times = hits.map((h) => h.ms).sort((a, b) => a - b);
  const failed = hits.filter(bad).length;
  const p95 = Math.round(times[Math.max(0, Math.ceil(times.length * 0.95) - 1)] ?? 0);
  return {
    visitors,
    opened: hits.length,
    failed,
    /** The host itself refused: its plan is the limit, not the code. */
    limited: hits.filter((h) => h.status === 429).length,
    p95,
    held: hits.length > 0 && failed / hits.length <= ERRORS && p95 <= SLOW_MS,
  };
}

/** The most visitors held, every smaller number held too; 0 when even the first was too many. */
export function heldOf(rungs: readonly LoadRung[]): number {
  let held = 0;
  for (const rung of rungs) {
    if (!rung.held) break;
    held = rung.visitors;
  }
  return held;
}

const LEAVES = /log-?out|sign-?out|deconnexion|unsubscribe|delete|remove|\/api\//i;

/** The pages the home page leads to on the same site, itself first. */
export function pagesOf(html: string, address: string): string[] {
  const home = new URL(address);
  const pages = new Set(['/']);
  for (const [, , href] of html.matchAll(/<a\s[^>]*?href=(["'])(.*?)\1/gi)) {
    if (pages.size >= MAX_PAGES) break;
    let to: URL;
    try {
      to = new URL(href!.replaceAll('&amp;', '&'), home);
    } catch {
      continue;
    }
    if (to.origin !== home.origin || LEAVES.test(to.pathname) || to.pathname.length > 200) continue;
    if (/\.[a-z0-9]{2,5}$/i.test(to.pathname)) continue;
    pages.add(to.pathname);
  }
  return [...pages];
}

/** The spec that makes the application hold what the person wants. */
export function repairRequest(
  run: { wanted: number; held: number; pages: readonly string[]; rungs: readonly LoadRung[] },
  lang: 'fr' | 'en',
) {
  const { wanted, held, pages } = run;
  const broke = run.rungs.find((r) => !r.held);
  const seconds = ((broke?.p95 ?? 0) / 1000).toFixed(1);
  const share = broke?.opened ? Math.round((100 * broke.failed) / broke.opened) : 0;
  return lang === 'fr'
    ? {
        title: `Tenir ${wanted} visiteurs en même temps`,
        request: [
          `La version de test tient ${held} visiteurs en même temps, il en faut ${wanted}.`,
          `Avec ${broke?.visitors ?? wanted} visiteurs : 95 pages sur 100 en moins de ${seconds.replace('.', ',')} s, ${share} % d’erreurs.`,
          `Pages ouvertes : ${pages.join(', ')}.`,
          'Trouve ce qui ralentit ou casse (requêtes répétées, index absents, calculs refaits à chaque visite, connexions gardées) et corrige-le sans rien enlever de ce que voient les visiteurs.',
        ].join('\n'),
        criteria: [
          'Les pages montrent la même chose qu’avant',
          'Chaque page fait le moins de requêtes possible, avec les index qu’il faut',
        ],
      }
    : {
        title: `Hold ${wanted} visitors at once`,
        request: [
          `The test release holds ${held} visitors at once, ${wanted} are needed.`,
          `With ${broke?.visitors ?? wanted} visitors: 95 pages in 100 in under ${seconds} s, ${share}% of errors.`,
          `Pages opened: ${pages.join(', ')}.`,
          'Find what slows down or breaks (repeated queries, missing indexes, work done again at each visit, connections kept) and repair it without removing anything visitors see.',
        ].join('\n'),
        criteria: [
          'The pages show the same thing as before',
          'Each page makes as few queries as possible, with the indexes it needs',
        ],
      };
}
