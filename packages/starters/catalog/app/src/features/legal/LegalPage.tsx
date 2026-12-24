import { useLang, useT } from '@/platform/i18n.ts';
import { site } from '@/site.ts';
import type { Audience, LegalPage as Page } from './domain.ts';
import { legalSections, legalTexts } from './texts.ts';

export function LegalPage({ page, audience }: { page: Page; audience: Audience | null }) {
  const lang = useLang();
  const t = useT(legalTexts);
  const date = new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' }).format(
    new Date(`${site.legalUpdated || '2000-01-01'}T12:00:00Z`),
  );
  return (
    <article className="prose">
      <h1>{t(page)}</h1>
      {legalSections(page, site, lang, audience).map((section) => (
        <section key={section.title}>
          <h2>{section.title}</h2>
          {section.lines.filter(Boolean).map((line) => (
            <p key={line}>{line}</p>
          ))}
        </section>
      ))}
      {site.legalUpdated ? <p className="muted">{t('updated', { date })}</p> : null}
    </article>
  );
}
