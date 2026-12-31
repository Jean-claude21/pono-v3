import type { ReactNode } from 'react';
import { Icon } from '@pono/design';
import { LEGAL_MAIL, LEGAL_ORDER, LEGAL_PATHS, type LegalKey } from '@/legal/content.ts';
import * as m from '@/paraglide/messages.js';
import { getLocale, locales, setLocale, type Locale } from '@/paraglide/runtime.js';
import { Logo } from './Logo.tsx';

export const legalName = (key: LegalKey): string =>
  ({
    notice: m.legal_notice(),
    terms: m.legal_terms(),
    privacy: m.legal_privacy(),
    processing: m.legal_processing(),
  })[key];

const LOCALE_LABEL: Record<Locale, () => string> = { fr: m.language_fr, en: m.language_en };

/** The links to the legal pages, at the foot of every screen before the console. */
export function LegalFoot() {
  return (
    <footer className="entry-foot">
      <span>{m.brand_copyright()}</span>
      {LEGAL_ORDER.map((key) => (
        <a key={key} href={LEGAL_PATHS[key]}>
          {legalName(key)}
        </a>
      ))}
      <a href={`mailto:${LEGAL_MAIL}`}>{LEGAL_MAIL}</a>
    </footer>
  );
}

/** French or English, at the top of every screen before the console; kept in the language cookie. */
export function LangSwitch() {
  const current = getLocale();
  return (
    <div className="lang-s" role="group" aria-label={m.language_label()}>
      {locales.map((locale) => (
        <button
          key={locale}
          type="button"
          lang={locale}
          aria-pressed={current === locale}
          onClick={() => {
            if (current !== locale) void setLocale(locale);
          }}
        >
          {LOCALE_LABEL[locale]()}
        </button>
      ))}
    </div>
  );
}

/** The screens before the console (Nettio's entry): name, one centred column, legal links. */
export function Entry({ children, wide }: Readonly<{ children: ReactNode; wide?: boolean }>) {
  return (
    <div className="entry">
      <header className="entry-h">
        {/* The name leads home: the sign-in for a visitor, the console for a signed-in person. */}
        <a href="/" className="entry-home" aria-label={m.entry_home()}>
          <Logo />
          {m.meta_title()}
        </a>
        <span className="sp" />
        <LangSwitch />
      </header>
      <main className="entry-m">
        <div className={`entry-c${wide ? ' wide' : ''}`}>{children}</div>
      </main>
      <LegalFoot />
    </div>
  );
}

export function ErrorLine({ text }: Readonly<{ text: string | null }>) {
  if (!text) return null;
  return (
    <p className="err" role="alert">
      <Icon name="i-alert" />
      {text}
    </p>
  );
}
