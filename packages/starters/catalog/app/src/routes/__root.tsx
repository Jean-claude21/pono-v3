import type { ReactNode } from 'react';
import { createRootRoute, HeadContent, Outlet, Scripts } from '@tanstack/react-router';
import css from '@/design/site.css?url';
import { LegalLinks } from '@/features/legal/LegalLinks.tsx';
import { chooseLang, LangContext, LANGS, useLang, useT, type Lang } from '@/platform/i18n.ts';
import { getLang } from '@/platform/lang.ts';
import { shellTexts } from '@/platform/texts.ts';
import { site } from '@/site.ts';

export const Route = createRootRoute({
  beforeLoad: async () => ({ lang: await getLang() }),
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: site.name },
    ],
    links: [{ rel: 'stylesheet', href: css }],
  }),
  component: () => (
    <Document>
      <Outlet />
    </Document>
  ),
  notFoundComponent: NotFound,
});

function Document({ children }: Readonly<{ children: ReactNode }>) {
  const { lang } = Route.useRouteContext();
  return (
    <LangContext.Provider value={lang}>
      <html lang={lang}>
        <head>
          <HeadContent />
        </head>
        <body>
          <Header />
          <main className="page">{children}</main>
          <Footer />
          <Scripts />
        </body>
      </html>
    </LangContext.Provider>
  );
}

function Header() {
  const lang = useLang();
  const t = useT(shellTexts);
  return (
    <header className="top">
      <a className="logo" href="/" aria-label={t('home')}>
        {site.name}
      </a>
      <div className="langs" role="group" aria-label={t('language')}>
        {LANGS.map((value: Lang) => (
          <button
            key={value}
            type="button"
            aria-pressed={value === lang}
            onClick={() => chooseLang(value)}
          >
            {value.toUpperCase()}
          </button>
        ))}
      </div>
    </header>
  );
}

function Footer() {
  const t = useT(shellTexts);
  return (
    <footer className="foot">
      <nav aria-label={t('legal')}>
        <LegalLinks />
      </nav>
      <span>© {site.name}</span>
    </footer>
  );
}

function NotFound() {
  const t = useT(shellTexts);
  return (
    <div className="prose">
      <h1>{t('notFound')}</h1>
      <p>
        <a href="/">{t('backHome')}</a>
      </p>
    </div>
  );
}
