import { createFileRoute, notFound } from '@tanstack/react-router';
import { legalEn } from '@/legal/content.en.ts';
import { legalFr } from '@/legal/content.fr.ts';
import {
  LEGAL_DATES,
  LEGAL_MAIL,
  LEGAL_ORDER,
  LEGAL_PATHS,
  type LegalKey,
} from '@/legal/content.ts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { Entry, legalName } from '@/shell/Entry.tsx';

const BY_SLUG: Record<string, LegalKey> = {
  notice: 'notice',
  terms: 'terms',
  privacy: 'privacy',
  processing: 'processing',
};

export const Route = createFileRoute('/legal/$page')({
  beforeLoad: ({ params }) => {
    if (!BY_SLUG[params.page]) throw notFound();
  },
  head: ({ params }) => ({
    meta: [{ title: `${legalName(BY_SLUG[params.page] ?? 'notice')} · ${m.meta_title()}` }],
  }),
  component: LegalPage,
});

function LegalPage() {
  const { page } = Route.useParams();
  const key = BY_SLUG[page]!;
  const locale = getLocale();
  const content = (locale === 'en' ? legalEn : legalFr)[key];
  const updated = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(
    new Date(`${LEGAL_DATES[key]}T12:00:00Z`),
  );
  return (
    <Entry wide>
      <nav className="legal-tabs" aria-label={m.legal_pages()}>
        {LEGAL_ORDER.map((item) => (
          <a key={item} href={LEGAL_PATHS[item]} aria-current={item === key ? 'page' : undefined}>
            {legalName(item)}
          </a>
        ))}
      </nav>
      <div>
        <h1>{content.title}</h1>
        <p>{content.lead}</p>
        <p className="legal-meta">{m.legal_updated({ date: updated })}</p>
      </div>
      <nav className="legal-toc" aria-label={m.legal_toc()}>
        <ol>
          {content.sections.map((section, index) => (
            <li key={section.id}>
              <a href={`#${section.id}`}>
                <span>{index + 1}.</span>
                {section.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>
      <article className="legal-doc">
        {content.sections.map((section) => (
          <section key={section.id} id={section.id}>
            <h2>{section.title}</h2>
            {/* Our own text (content.fr.ts / content.en.ts), never user input. */}
            <div dangerouslySetInnerHTML={{ __html: section.html }} />
          </section>
        ))}
      </article>
      <p className="legal-contact">
        {m.legal_contact()} <a href={`mailto:${LEGAL_MAIL}`}>{LEGAL_MAIL}</a>
      </p>
    </Entry>
  );
}
