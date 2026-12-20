import { useLang } from '@/platform/i18n.ts';
import { site } from '@/site.ts';

export function Home() {
  const lang = useLang();
  const about = site.description[lang] || site.description.fr;
  return (
    <section className="hero">
      <h1>{site.name}</h1>
      {about ? <p>{about}</p> : null}
    </section>
  );
}
