import { useT } from '@/platform/i18n.ts';
import { site } from '@/site.ts';
import { availableLegalPages } from './domain.ts';
import { legalTexts } from './texts.ts';

/** The footer links, only to pages that exist. */
export function LegalLinks() {
  const t = useT(legalTexts);
  return (
    <>
      {availableLegalPages(site).map((page) => (
        <a key={page} href={`/legal/${page}`}>
          {t(page)}
        </a>
      ))}
    </>
  );
}
