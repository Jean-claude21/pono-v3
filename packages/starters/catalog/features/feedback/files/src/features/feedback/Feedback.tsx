import { useRef, useState, type FormEvent } from 'react';
import { availableLegalPages } from '@/features/legal/domain.ts';
import { useT } from '@/platform/i18n.ts';
import { site } from '@/site.ts';
import { KINDS } from './domain.ts';
import './feedback.css';
import { sendFeedback } from './server.ts';
import { feedbackTexts } from './texts.ts';

type Answer = 'sent' | 'words' | 'later' | 'failed';

/** « Give feedback »: a button for the footer, and a form without a name or an address. */
export function Feedback() {
  const t = useT(feedbackTexts);
  const box = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    const data = { ...Object.fromEntries(new FormData(form)), page: location.pathname };
    const result = await sendFeedback({ data }).catch(() => 'failed' as const);
    setBusy(false);
    setAnswer(result);
    if (result === 'sent') form.reset();
  }

  return (
    <>
      <button
        type="button"
        className="feedback-open"
        onClick={() => {
          setAnswer(null);
          box.current?.showModal();
        }}
      >
        {t('open')}
      </button>
      <dialog ref={box} className="feedback" aria-labelledby="feedback-title">
        <h2 id="feedback-title">{t('title')}</h2>
        <form className="form" onSubmit={submit}>
          <fieldset>
            <legend>{t('kind')}</legend>
            {KINDS.map((kind) => (
              <label key={kind} className="feedback-kind">
                <input type="radio" name="kind" value={kind} defaultChecked={kind === 'problem'} />
                {t(kind)}
              </label>
            ))}
          </fieldset>
          <label>
            {t('words')}
            <textarea name="words" rows={4} required minLength={3} maxLength={2000} />
          </label>
          <label className="feedback-hidden" aria-hidden="true">
            {t('website')}
            <input name="website" tabIndex={-1} autoComplete="off" />
          </label>
          <p className="muted">
            {t('privacy')}{' '}
            {availableLegalPages(site).includes('privacy') ? (
              <a href="/legal/privacy">{t('privacyLink')}</a>
            ) : null}
          </p>
          <div className="feedback-acts">
            <button type="submit" disabled={busy}>
              {busy ? t('sending') : t('send')}
            </button>
            <button type="button" className="feedback-close" onClick={() => box.current?.close()}>
              {t('close')}
            </button>
          </div>
          <p role="status" className={answer === 'sent' ? 'ok' : 'bad'}>
            {answer === 'words' ? t('problem_words') : answer ? t(answer) : null}
          </p>
        </form>
      </dialog>
    </>
  );
}
