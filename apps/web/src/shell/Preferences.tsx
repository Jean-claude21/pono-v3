import { useEffect, useState } from 'react';
import { THEME_BOOT_SCRIPT, THEME_COOKIE, THEMES, themeFromCookie, type Theme } from '@pono/design';
import * as m from '@/paraglide/messages.js';
import { getLocale, locales, setLocale, type Locale } from '@/paraglide/runtime.js';

const THEME_LABEL: Record<Theme, () => string> = {
  light: m.theme_light,
  dark: m.theme_dark,
  auto: m.theme_auto,
};
const LOCALE_LABEL: Record<Locale, () => string> = { fr: m.language_fr, en: m.language_en };

/** Language and theme, at the top of every screen; both are kept in a cookie for a year. */
export function Preferences() {
  const [theme, setTheme] = useState<Theme>('auto');
  useEffect(() => setTheme(themeFromCookie(document.cookie)), []);

  function chooseTheme(next: Theme) {
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    setTheme(next);
    // Same resolution as before paint, so "auto" follows the device.
    new Function(THEME_BOOT_SCRIPT)();
  }

  return (
    <>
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
      <div className="seg theme-seg" role="group" aria-label={m.theme_label()}>
        {THEMES.map((option) => (
          <button
            key={option}
            type="button"
            className={option === theme ? 'on' : undefined}
            aria-pressed={option === theme}
            onClick={() => chooseTheme(option)}
          >
            {THEME_LABEL[option]()}
          </button>
        ))}
      </div>
    </>
  );
}
