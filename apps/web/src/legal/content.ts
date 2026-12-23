/**
 * The legal pages: legal notice, terms, privacy (cookies inside). Plain HTML fragments written by
 * us, never from user input; fr and en hold the same pages and sections. Every fact here must
 * exist in the code or the setup (hosts, providers, cookies): a spec that collects new data or
 * adds a provider updates these pages in the same PR.
 */
export type LegalKey = 'notice' | 'terms' | 'privacy' | 'processing';

export interface LegalPage {
  title: string;
  lead: string;
  sections: { id: string; title: string; html: string }[];
}
export type LegalPages = Record<LegalKey, LegalPage>;

export const LEGAL_ORDER: LegalKey[] = ['notice', 'terms', 'privacy', 'processing'];

export const LEGAL_PATHS: Record<LegalKey, string> = {
  notice: '/legal/notice',
  terms: '/legal/terms',
  privacy: '/legal/privacy',
  processing: '/legal/processing',
};

/**
 * The date each page last changed. The terms' date equals the version an account accepts
 * (TERMS_VERSION): changing the terms means a new version to accept, the other pages do not.
 */
export const LEGAL_DATES: Record<LegalKey, string> = {
  notice: '2026-12-17',
  terms: '2026-12-17',
  privacy: '2026-12-23',
  processing: '2026-12-23',
};

export const LEGAL_MAIL = 'contact@kete.digital';
