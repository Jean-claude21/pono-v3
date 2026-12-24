export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export interface Access {
  key: string;
  address: string | null;
}
export interface Place {
  id: string;
  name: string;
  fresh?: boolean;
}
export interface Period {
  from: Date;
  to: Date;
}

export const problem = (code: string, status: number) =>
  Object.assign(new Error(`audience: ${status}`), { code, status });

/** One request answered in JSON; a refusal says why, in the tools' codes. */
export async function ask<T>(
  fetch: Fetch,
  key: string | null,
  method: string,
  url: string,
  body?: unknown,
): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: {
      accept: 'application/json',
      ...(key ? { authorization: `Bearer ${key}` } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    signal: AbortSignal.timeout(20_000),
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = (await response.json().catch(() => null)) as T | null;
  if (response.ok && data) return data;
  if (response.status === 401) throw problem('tool_key_refused', 401);
  if (response.status === 403) throw problem('tool_key_limited', 403);
  throw problem('tool_unreachable', response.status);
}

const measure = (
  key: string,
  fr: string,
  en: string,
  unit: 'count' | 'share' | 'seconds',
  better: 'up' | 'down',
) => ({ key, name: { fr, en }, unit, better });

/** What an audience tool measures, as data: what shows them knows none of them by name. */
export const MEASURES = [
  measure('visitors', 'Visiteurs', 'Visitors', 'count', 'up'),
  measure('pageviews', 'Pages vues', 'Pages viewed', 'count', 'up'),
  measure('bounce', 'Visites d’une seule page', 'Visits of a single page', 'share', 'down'),
  measure('duration', 'Durée d’une visite', 'Length of a visit', 'seconds', 'up'),
];
export const PAGES = { key: 'pages', name: { fr: 'Pages les plus vues', en: 'Most viewed pages' } };

/** The values of one period from its totals; a ratio of nothing is no figure, never a zero. */
export const values = (totals: {
  visitors: number;
  pageviews: number;
  visits: number;
  bounces: number;
  seconds: number;
}): Record<string, number | null> => ({
  visitors: totals.visitors,
  pageviews: totals.pageviews,
  bounce: totals.visits ? totals.bounces / totals.visits : null,
  duration: totals.visits ? totals.seconds / totals.visits : null,
});

/** A total as the tool gave it; an answer without it is no answer. */
export function total(raw: unknown): number {
  const found = typeof raw === 'object' && raw ? (raw as { value?: unknown }).value : raw;
  const value = typeof found === 'string' && found ? Number(found) : found;
  if (typeof value !== 'number' || !Number.isFinite(value)) throw problem('tool_unreachable', 200);
  return value;
}
