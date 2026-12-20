import { useState, type FormEvent } from 'react';
import { useT } from '@/platform/i18n.ts';
import { availableLegalPages } from '@/features/legal/domain.ts';
import { site } from '@/site.ts';
import { sendContact, type ContactAnswer } from './server.ts';
import { contactTexts } from './texts.ts';

export function ContactForm() {
  const t = useT(contactTexts);
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<ContactAnswer | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    setBusy(true);
    const result = await sendContact({ data: Object.fromEntries(form) }).catch(
      () => 'failed' as const,
    );
    setBusy(false);
    setAnswer(result);
    if (result === 'sent') element.reset();
  }

  const note =
    answer === 'name' || answer === 'email' || answer === 'message'
      ? t(`problem_${answer}`)
      : answer
        ? t(answer)
        : null;
  return (
    <section className="prose">
      <h1>{t('title')}</h1>
      <form className="form" onSubmit={submit}>
        <label>
          {t('name')}
          <input name="name" autoComplete="name" required maxLength={100} />
        </label>
        <label>
          {t('email')}
          <input name="email" type="email" autoComplete="email" required maxLength={200} />
        </label>
        <label>
          {t('message')}
          <textarea name="message" rows={6} required minLength={5} maxLength={5000} />
        </label>
        <p className="muted">
          {t('privacy')}{' '}
          {availableLegalPages(site).includes('privacy') ? (
            <a href="/legal/privacy">{t('privacyLink')}</a>
          ) : null}
        </p>
        <button type="submit" disabled={busy}>
          {busy ? t('sending') : t('send')}
        </button>
        {note ? (
          <p role="status" className={answer === 'sent' ? 'ok' : 'bad'}>
            {note}
          </p>
        ) : null}
      </form>
    </section>
  );
}
