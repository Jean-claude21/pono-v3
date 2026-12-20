import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { useLang, useT } from '@/platform/i18n.ts';
import { availableLegalPages } from '@/features/legal/domain.ts';
import { site } from '@/site.ts';
import { MIN_PASSWORD } from './domain.ts';
import { forgotPassword, resetPassword, signIn, signOut, signUp } from './server.ts';
import { accountTexts } from './texts.ts';

type Key = keyof (typeof accountTexts)['fr'];
const PROBLEMS = ['email', 'password_short', 'password_mismatch', 'terms'] as const;
const GOOD = ['created', 'signed_in', 'sent', 'changed'];

/** A password field with its own Show / Hide button. */
export function PasswordField({
  name,
  label,
  autoComplete,
  hint,
}: Readonly<{ name: string; label: string; autoComplete: string; hint?: string }>) {
  const t = useT(accountTexts);
  const id = useId();
  const [shown, setShown] = useState(false);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="password">
        <input
          id={id}
          name={name}
          type={shown ? 'text' : 'password'}
          autoComplete={autoComplete}
          required
          minLength={autoComplete === 'current-password' ? undefined : MIN_PASSWORD}
          maxLength={200}
          aria-describedby={hint ? `${id}-hint` : undefined}
        />
        <button
          type="button"
          className="reveal"
          aria-controls={id}
          aria-pressed={shown}
          aria-label={shown ? t('hide_label') : t('show_label')}
          onClick={() => setShown(!shown)}
        >
          {shown ? t('hide') : t('show')}
        </button>
      </div>
      {hint ? (
        <span id={`${id}-hint`} className="muted">
          {hint}
        </span>
      ) : null}
    </div>
  );
}

/** Sends the form to `action`, shows the answer in words; `done` runs on a good answer. */
function useSubmit(action: (data: Record<string, FormDataEntryValue>) => Promise<string>) {
  const t = useT(accountTexts);
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>, done?: (answer: string) => void) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    const result = await action(Object.fromEntries(form)).catch(() => 'error');
    setBusy(false);
    setAnswer(result);
    if (GOOD.includes(result)) done?.(result);
  }
  const key = (PROBLEMS as readonly string[]).includes(answer ?? '')
    ? (`problem_${answer}` as Key)
    : (answer as Key | null);
  const note: ReactNode =
    key && key in accountTexts.fr ? (
      <p role="status" className={GOOD.includes(answer!) ? 'ok' : 'bad'}>
        {t(key)}
      </p>
    ) : null;
  return { busy, answer, submit, note };
}

export function SignUpForm() {
  const t = useT(accountTexts);
  const legal = availableLegalPages(site);
  const { busy, submit, note } = useSubmit((data) => signUp({ data }));
  return (
    <section className="prose narrow">
      <h1>{t('sign_up_title')}</h1>
      <form className="form" onSubmit={(e) => submit(e, () => window.location.assign('/account'))}>
        <label>
          {t('email')}
          <input name="email" type="email" autoComplete="email" required maxLength={200} />
        </label>
        <PasswordField
          name="password"
          label={t('password')}
          autoComplete="new-password"
          hint={t('password_hint')}
        />
        <PasswordField name="confirm" label={t('confirm')} autoComplete="new-password" />
        <label className="check">
          <input type="checkbox" name="terms" required />
          <span>
            {t('terms_before')}
            {legal.includes('terms') ? (
              <a href="/legal/terms" target="_blank" rel="noreferrer">
                {t('terms_link')}
              </a>
            ) : (
              t('terms_link')
            )}
            {t('terms_and')}
            {legal.includes('privacy') ? (
              <a href="/legal/privacy" target="_blank" rel="noreferrer">
                {t('privacy_link')}
              </a>
            ) : (
              t('privacy_link')
            )}
            {t('terms_after')}
          </span>
        </label>
        <p className="muted">{t('data_use')}</p>
        <button type="submit" disabled={busy}>
          {busy ? t('creating') : t('create')}
        </button>
        {note}
      </form>
      <p className="muted">
        {t('have_account')} <a href="/account/sign-in">{t('sign_in')}</a>
      </p>
    </section>
  );
}

export function SignInForm() {
  const t = useT(accountTexts);
  const { busy, submit, note } = useSubmit((data) => signIn({ data }));
  return (
    <section className="prose narrow">
      <h1>{t('sign_in_title')}</h1>
      <form className="form" onSubmit={(e) => submit(e, () => window.location.assign('/account'))}>
        <label>
          {t('email')}
          <input name="email" type="email" autoComplete="email" required maxLength={200} />
        </label>
        <PasswordField name="password" label={t('password')} autoComplete="current-password" />
        <a className="small" href="/account/forgot">
          {t('forgot_link')}
        </a>
        <button type="submit" disabled={busy}>
          {busy ? t('signing_in') : t('sign_in')}
        </button>
        {note}
      </form>
      <p className="muted">
        {t('no_account')} <a href="/account/sign-up">{t('sign_up_title')}</a>
      </p>
    </section>
  );
}

export function ForgotForm() {
  const t = useT(accountTexts);
  const { busy, submit, note } = useSubmit((data) => forgotPassword({ data }));
  return (
    <section className="prose narrow">
      <h1>{t('forgot_title')}</h1>
      <p>{t('forgot_intro')}</p>
      <form className="form" onSubmit={(e) => submit(e)}>
        <label>
          {t('email')}
          <input name="email" type="email" autoComplete="email" required maxLength={200} />
        </label>
        <button type="submit" disabled={busy}>
          {busy ? t('sending') : t('send_link')}
        </button>
        {note}
      </form>
      <p className="muted">
        <a href="/account/sign-in">{t('sign_in')}</a>
      </p>
    </section>
  );
}

export function ResetForm({ token }: Readonly<{ token: string }>) {
  const t = useT(accountTexts);
  const { busy, answer, submit, note } = useSubmit((data) => resetPassword({ data }));
  return (
    <section className="prose narrow">
      <h1>{t('reset_title')}</h1>
      <form className="form" onSubmit={(e) => submit(e)}>
        <input type="hidden" name="token" value={token} />
        <PasswordField
          name="password"
          label={t('new_password')}
          autoComplete="new-password"
          hint={t('password_hint')}
        />
        <PasswordField name="confirm" label={t('confirm')} autoComplete="new-password" />
        <button type="submit" disabled={busy || answer === 'changed'}>
          {busy ? t('changing') : t('change')}
        </button>
        {note}
      </form>
      <p className="muted">
        {answer === 'changed' ? (
          <a href="/account/sign-in">{t('sign_in')}</a>
        ) : answer === 'expired' ? (
          <a href="/account/forgot">{t('ask_again')}</a>
        ) : null}
      </p>
    </section>
  );
}

export function AccountPage({
  account,
}: Readonly<{ account: { email: string; termsAcceptedAt: string } }>) {
  const t = useT(accountTexts);
  const lang = useLang();
  const [busy, setBusy] = useState(false);
  async function leave() {
    setBusy(true);
    await signOut().catch(() => null);
    window.location.assign('/');
  }
  return (
    <section className="prose narrow">
      <h1>{t('account_title')}</h1>
      <p>{t('signed_in_as', { email: account.email })}</p>
      <p className="muted">
        {t('terms_on', {
          date: new Date(account.termsAcceptedAt).toLocaleDateString(lang, { dateStyle: 'long' }),
        })}
      </p>
      <div className="form">
        <button type="button" onClick={leave} disabled={busy}>
          {t('sign_out')}
        </button>
      </div>
    </section>
  );
}

/** For the header: « Se connecter » or « Mon compte ». */
export function AccountLink({ signedIn }: Readonly<{ signedIn: boolean }>) {
  const t = useT(accountTexts);
  return signedIn ? (
    <a href="/account">{t('account_title')}</a>
  ) : (
    <a href="/account/sign-in">{t('sign_in')}</a>
  );
}
