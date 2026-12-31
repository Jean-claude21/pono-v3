import { useEffect, useState } from 'react';
import {
  Icon,
  THEME_BOOT_SCRIPT,
  THEME_COOKIE,
  THEMES,
  themeFromCookie,
  type Theme,
} from '@pono/design';
import * as m from '@/paraglide/messages.js';
import { getLocale, locales, setLocale, type Locale } from '@/paraglide/runtime.js';
import { chooseMode, modeNow, MODES, type Mode } from './view.ts';

const THEME_LABEL: Record<Theme, () => string> = {
  light: m.theme_light,
  dark: m.theme_dark,
  auto: m.theme_auto,
};
const LOCALE_LABEL: Record<Locale, () => string> = { fr: m.language_fr, en: m.language_en };
const MODE_LABEL: Record<Mode, () => string> = { simple: m.mode_simple, tech: m.mode_tech };

function useTheme() {
  const [theme, setTheme] = useState<Theme>('auto');
  const [dark, setDark] = useState(false);
  const look = () => setDark(document.documentElement.dataset.theme === 'dark');
  useEffect(() => {
    setTheme(themeFromCookie(document.cookie));
    look();
  }, []);
  function choose(next: Theme) {
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    setTheme(next);
    // Same resolution as before paint, so "auto" follows the device.
    new Function(THEME_BOOT_SCRIPT)();
    look();
  }
  return { theme, dark, choose };
}

export function LanguageSeg() {
  return (
    <div className="seg" role="group" aria-label={m.language_label()}>
      {locales.map((locale) => (
        <button
          key={locale}
          type="button"
          lang={locale}
          className={locale === getLocale() ? 'on' : undefined}
          aria-pressed={locale === getLocale()}
          onClick={() => setLocale(locale)}
        >
          {LOCALE_LABEL[locale]()}
        </button>
      ))}
    </div>
  );
}

/** Plain words, or the numbers, branches and code behind them (071). */
export function ModeSeg() {
  const [mode, setMode] = useState<Mode>('simple');
  useEffect(() => {
    const look = () => setMode(modeNow());
    look();
    window.addEventListener('pono:mode', look);
    return () => window.removeEventListener('pono:mode', look);
  }, []);
  return (
    <div className="seg mode-seg" role="group" aria-label={m.mode_label()}>
      {MODES.map((one) => (
        <button
          key={one}
          type="button"
          className={one === mode ? 'on' : undefined}
          aria-pressed={one === mode}
          onClick={() => chooseMode(one)}
        >
          {MODE_LABEL[one]()}
        </button>
      ))}
    </div>
  );
}

function ThemeSeg() {
  const { theme, choose } = useTheme();
  return (
    <div className="seg theme-seg" role="group" aria-label={m.theme_label()}>
      {THEMES.map((option) => (
        <button
          key={option}
          type="button"
          className={option === theme ? 'on' : undefined}
          aria-pressed={option === theme}
          onClick={() => choose(option)}
        >
          {THEME_LABEL[option]()}
        </button>
      ))}
    </div>
  );
}

/** At the top of every screen; on a phone the display and the theme are in the account. */
export function Preferences() {
  const { dark, choose } = useTheme();
  return (
    <>
      <ModeSeg />
      <LanguageSeg />
      <button
        type="button"
        className="ib thm"
        aria-label={dark ? m.theme_to_light() : m.theme_to_dark()}
        title={dark ? m.theme_to_light() : m.theme_to_dark()}
        onClick={() => choose(dark ? 'light' : 'dark')}
      >
        <Icon name={dark ? 'i-sun' : 'i-moon'} />
      </button>
    </>
  );
}

/** The same choices written in full, in the account, with the device's theme. */
export function DisplayCard() {
  return (
    <section className="box" aria-labelledby="account-display">
      <header className="box-h">
        <h2 id="account-display">{m.account_display()}</h2>
      </header>
      <div className="box-b stack">
        <ModeSeg />
        <p className="st-note">{m.mode_note()}</p>
        <ThemeSeg />
      </div>
    </section>
  );
}
