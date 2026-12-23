import { defineTexts, useT } from '@/platform/i18n.ts';

const texts = defineTexts({
  fr: {
    title: 'Cette page a un problème',
    note: 'Le problème vient du site. Il suffit de réessayer dans un instant.',
    again: 'Réessayer',
    home: 'Revenir à l’accueil',
  },
  en: {
    title: 'This page has a problem',
    note: 'The problem comes from the site. Trying again in a moment is enough.',
    again: 'Try again',
    home: 'Back to home',
  },
});

/** What people see instead of a page that broke; never the error itself. */
export function Broken() {
  const t = useT(texts);
  return (
    <div className="prose" role="alert">
      <h1>{t('title')}</h1>
      <p>{t('note')}</p>
      <p>
        <a href="">{t('again')}</a> · <a href="/">{t('home')}</a>
      </p>
    </div>
  );
}
