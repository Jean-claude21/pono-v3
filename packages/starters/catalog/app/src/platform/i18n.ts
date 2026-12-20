import { createContext, useContext } from 'react';

/** The site speaks French and English; French when nothing says otherwise. */
export const LANGS = ['fr', 'en'] as const;
export type Lang = (typeof LANGS)[number];
export const LANG_COOKIE = 'lang';

/** A feature's own texts, the same keys in both languages. */
export type Texts<K extends string> = Record<Lang, Record<K, string>>;
export const defineTexts = <K extends string>(texts: Texts<K>) => texts;

export const LangContext = createContext<Lang>('fr');
export const useLang = () => useContext(LangContext);

/** `{name}` in a text is replaced by `values.name`. */
export function format(text: string, values: Record<string, string | number> = {}): string {
  return text.replace(/\{(\w+)\}/g, (all, key: string) =>
    key in values ? String(values[key]) : all,
  );
}

/** `const t = useT(texts)` then `t('title')`, in the visitor's language. */
export function useT<K extends string>(texts: Texts<K>) {
  const lang = useLang();
  return (key: K, values?: Record<string, string | number>) => format(texts[lang][key], values);
}

/** The visitor's language: their choice (cookie), then their browser, then French. */
export function pickLang(cookie: string | undefined, accept: string | undefined): Lang {
  const chosen = /(?:^|;\s*)lang=(fr|en)\b/.exec(cookie ?? '')?.[1];
  if (chosen) return chosen as Lang;
  const first = (accept ?? '').split(',')[0]?.trim().slice(0, 2).toLowerCase();
  return first === 'en' ? 'en' : 'fr';
}

/** Keeps the choice a year, then shows the page again in that language. */
export function chooseLang(lang: Lang) {
  document.cookie = `${LANG_COOKIE}=${lang}; path=/; max-age=31536000; samesite=lax`;
  window.location.reload();
}
