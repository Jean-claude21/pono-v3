import type { WaitingResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';

type Item = WaitingResponse['items'][number];

/** One decision for the person: a spec, or the keys one project asks for (spec 038b). */
export interface Decision extends Item {
  /** The keys asked, when the decision is to give them. */
  names: string[];
}

/** Something does not work until the person answers: a key, an agent, a release, the live site. */
export const isUrgent = (item: Pick<Item, 'kind' | 'repairs'>) =>
  item.repairs === true || ['secret', 'stuck', 'release', 'signal'].includes(item.kind);

/** The keys of a project are one decision; urgent first, then the oldest. */
export function decisionsOf(items: readonly Item[]): Decision[] {
  const found: Decision[] = [];
  for (const item of items) {
    const keys =
      item.kind === 'secret'
        ? found.find((d) => d.kind === 'secret' && d.project.slug === item.project.slug)
        : undefined;
    // The same key asked for development and for production has one name.
    if (keys) keys.names = [...new Set([...keys.names, item.subject])];
    else found.push({ ...item, names: item.kind === 'secret' ? [item.subject] : [] });
  }
  return found.sort(
    (a, b) =>
      Number(isUrgent(b)) - Number(isUrgent(a)) || Date.parse(a.since) - Date.parse(b.since),
  );
}

const pathOnly = (path: string) => path.split('?')[0];

/** What to decide after an answer: the same project first, then the general order. */
export function nextDecision(
  decisions: readonly Decision[],
  slug: string,
  answered: string,
): Decision | null {
  const left = decisions.filter((d) => pathOnly(d.path) !== answered);
  return left.find((d) => d.project.slug === slug) ?? left[0] ?? null;
}

/** What Pono's own ready features ask for, in the person's words. */
const KEY_NAME: Record<string, () => string> = {
  MAIL_API_KEY: m.key_mail_api,
  MAIL_FROM: m.key_mail_from,
};
export const keyName = (name: string): string | null => KEY_NAME[name]?.() ?? null;

export const decisionTitle = (d: Pick<Decision, 'names' | 'subject'>): string =>
  d.names.length ? d.names.map((n) => keyName(n) ?? n).join(', ') : d.subject;

export async function readWaiting(): Promise<WaitingResponse | null> {
  const response = await fetch('/v1/me/waiting', { credentials: 'same-origin' }).catch(() => null);
  return response?.ok ? ((await response.json()) as WaitingResponse) : null;
}
