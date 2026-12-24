import { appFigures, type Figures, type Period } from './domain.ts';
import type { OwnFigures } from './ports.ts';

const PASS = 'PONO_FIGURES_TOKEN';
const passOf = (own: Pick<OwnFigures, 'pass'>, projectId: string) =>
  own.pass(`figures ${projectId}`);

/** The variable by which the live site recognises Pono; never given to the test release. */
export const figuresVariables = (own: Pick<OwnFigures, 'pass'>, projectId: string) => ({
  [PASS]: passOf(own, projectId),
});

const problem = (code: string) => Object.assign(new Error(code), { code });
const MAX_ANSWER = 64_000;

/** Asks the application for the totals of a period and of the one before. */
export async function readOwn(
  own: OwnFigures,
  projectId: string,
  host: string,
  now: Period,
  before: Period,
): Promise<Figures> {
  const url = new URL(`https://${host}/api/figures`);
  url.searchParams.set('from', before.from.toISOString());
  url.searchParams.set('middle', now.from.toISOString());
  url.searchParams.set('to', now.to.toISOString());
  const answer = await own
    .fetch(url.href, {
      headers: { accept: 'application/json', authorization: `Bearer ${passOf(own, projectId)}` },
    })
    .catch(() => {
      throw problem('figures_unreachable');
    });
  // Released before it could tell them, or before it was given the pass.
  if (answer.status === 404 || answer.status === 401) throw problem('figures_next_release');
  if (!answer.ok) throw problem('figures_unreachable');
  const text = await answer.text();
  let raw: unknown = null;
  if (text.length <= MAX_ANSWER)
    try {
      raw = JSON.parse(text);
    } catch {
      // Not an answer Pono knows.
    }
  const figures = appFigures(raw);
  if (!figures) throw problem('figures_refused');
  return figures;
}
