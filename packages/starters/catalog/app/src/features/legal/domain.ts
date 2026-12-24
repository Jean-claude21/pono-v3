import type { Site } from '@/site.ts';

export const LEGAL_PAGES = ['notice', 'privacy', 'terms'] as const;
export type LegalPage = (typeof LEGAL_PAGES)[number];

/** The tool that counts the visits of the live site, read from what the release was given. */
export interface Audience {
  name: string;
  host: string;
}

const given = (...values: string[]) => values.every((value) => value.trim() !== '');

/** The pages whose facts are all given; the others do not exist yet. */
export function availableLegalPages(site: Site): LegalPage[] {
  const publisher = given(site.publisher.name, site.publisher.email);
  const dated = /^\d{4}-\d{2}-\d{2}$/.test(site.legalUpdated);
  return LEGAL_PAGES.filter((page) =>
    page === 'notice'
      ? publisher && given(site.publisher.address, site.host.name, site.host.address)
      : publisher && dated,
  );
}

export const isLegalPage = (value: string): value is LegalPage =>
  (LEGAL_PAGES as readonly string[]).includes(value);
