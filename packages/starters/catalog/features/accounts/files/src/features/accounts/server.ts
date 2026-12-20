import { createServerFn } from '@tanstack/react-start';
import {
  deleteCookie,
  getCookie,
  getRequestHeader,
  getRequestProtocol,
  getRequestUrl,
  setCookie,
} from '@tanstack/react-start/server';
import { db } from '@/platform/db.ts';
import { sendEmail } from '@/platform/email.ts';
import { format, pickLang } from '@/platform/i18n.ts';
import { availableLegalPages } from '@/features/legal/domain.ts';
import { site } from '@/site.ts';
import {
  checkNewPassword,
  checkSignUp,
  normalEmail,
  RESET_MINUTES,
  SESSION_COOKIE,
  SESSION_DAYS,
  type NewPasswordProblem,
  type SignUpProblem,
} from './domain.ts';
import {
  accountOfSession,
  checkCredentials,
  closeSession,
  createAccount,
  createReset,
  openSession,
  useReset,
} from './store.ts';
import { accountTexts } from './texts.ts';

function keepSession(token: string) {
  setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: getRequestProtocol({ xForwardedProto: true }) === 'https',
    path: '/',
    maxAge: SESSION_DAYS * 24 * 3600,
  });
}

const visitorLang = () => pickLang(getRequestHeader('cookie'), getRequestHeader('accept-language'));

/** The person signed in, or `null`. */
export const currentAccount = createServerFn({ method: 'GET' }).handler(async () => {
  const account = await accountOfSession(db(), getCookie(SESSION_COOKIE));
  return account
    ? { email: account.email, termsAcceptedAt: account.terms_accepted_at.toISOString() }
    : null;
});

/** Whether a session cookie is there, without touching the database (for the header's link). */
export const hasSession = createServerFn({ method: 'GET' }).handler(
  async () => getCookie(SESSION_COOKIE) !== undefined,
);

export type SignUpAnswer = 'created' | 'taken' | 'unavailable' | SignUpProblem;

export const signUp = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<SignUpAnswer> => {
    const checked = checkSignUp(data);
    if (!checked.ok) return checked.problem;
    // The terms and the privacy policy must be published to be accepted; their date is their version.
    const legal = availableLegalPages(site);
    if (!legal.includes('terms') || !legal.includes('privacy')) return 'unavailable';
    const account = await createAccount(db(), {
      email: checked.email,
      password: checked.password,
      termsVersion: site.legalUpdated,
    });
    if (!account) return 'taken';
    keepSession(await openSession(db(), account.id));
    return 'created';
  });

export const signIn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<'signed_in' | 'wrong'> => {
    const input = (data ?? {}) as Record<string, unknown>;
    const account = await checkCredentials(
      db(),
      normalEmail(input.email),
      String(input.password ?? ''),
    );
    if (!account) return 'wrong';
    keepSession(await openSession(db(), account.id));
    return 'signed_in';
  });

export const signOut = createServerFn({ method: 'POST' }).handler(async () => {
  await closeSession(db(), getCookie(SESSION_COOKIE));
  deleteCookie(SESSION_COOKIE, { path: '/' });
  return 'signed_out' as const;
});

export type ForgotAnswer = 'sent' | 'not_configured' | 'failed' | 'email';

/** The same answer whether the account exists or not: nobody learns who has an account. */
export const forgotPassword = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ForgotAnswer> => {
    const email = normalEmail((data as Record<string, unknown> | null)?.email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'email';
    if (!process.env.MAIL_API_KEY || !process.env.MAIL_FROM) return 'not_configured';
    const token = await createReset(db(), email);
    if (!token) return 'sent';
    const origin =
      process.env.APP_URL ?? getRequestUrl({ xForwardedHost: true, xForwardedProto: true }).origin;
    const t = accountTexts[visitorLang()];
    const link = `${origin}/account/reset?token=${token}`;
    const result = await sendEmail({
      to: email,
      subject: format(t.reset_mail_subject, { site: site.name }),
      text: format(t.reset_mail_text, { site: site.name, link, minutes: RESET_MINUTES }),
    });
    return result.sent ? 'sent' : 'failed';
  });

export type ResetAnswer = 'changed' | 'expired' | NewPasswordProblem;

export const resetPassword = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ResetAnswer> => {
    const checked = checkNewPassword(data);
    if (!checked.ok) return checked.problem;
    const token = String((data as Record<string, unknown>).token ?? '');
    return (await useReset(db(), token, checked.password)) ? 'changed' : 'expired';
  });
