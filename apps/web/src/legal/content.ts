/**
 * The legal pages: legal notice, terms, privacy (cookies inside). Plain HTML fragments written by
 * us, never from user input; fr and en hold the same pages and sections. Every fact here must
 * exist in the code or the setup (hosts, providers, cookies): a spec that collects new data or
 * adds a provider updates these pages in the same PR.
 */
export type LegalKey = 'notice' | 'terms' | 'privacy';

export interface LegalPage {
  title: string;
  lead: string;
  sections: { id: string; title: string; html: string }[];
}
export type LegalPages = Record<LegalKey, LegalPage>;

export const LEGAL_ORDER: LegalKey[] = ['notice', 'terms', 'privacy'];

export const LEGAL_PATHS: Record<LegalKey, string> = {
  notice: '/legal/notice',
  terms: '/legal/terms',
  privacy: '/legal/privacy',
};

/** The date of the pages; equal to the terms version an account accepts (TERMS_VERSION). */
export const LEGAL_DATE = '2026-12-17';

export const LEGAL_MAIL = 'contact@kete.digital';
