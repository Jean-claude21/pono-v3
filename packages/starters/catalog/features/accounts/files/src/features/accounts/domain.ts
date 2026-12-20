/** Pure rules of the accounts, safe in the browser (no Node module here: see crypto.ts). */
export const MIN_PASSWORD = 10;
export const SESSION_DAYS = 30;
export const RESET_MINUTES = 60;
export const SESSION_COOKIE = 'session';

export type SignUpProblem = 'email' | 'password_short' | 'password_mismatch' | 'terms';
export type NewPasswordProblem = 'password_short' | 'password_mismatch';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const normalEmail = (value: unknown) =>
  String(value ?? '')
    .trim()
    .toLowerCase();

/** A new password, typed twice. */
export function checkNewPassword(
  input: unknown,
): { ok: true; password: string } | { ok: false; problem: NewPasswordProblem } {
  const data = (input ?? {}) as Record<string, unknown>;
  const password = String(data.password ?? '');
  if (password.length < MIN_PASSWORD || password.length > 200)
    return { ok: false, problem: 'password_short' };
  if (password !== String(data.confirm ?? '')) return { ok: false, problem: 'password_mismatch' };
  return { ok: true, password };
}

/** Sign-up: a valid e-mail, the password twice, the terms accepted. */
export function checkSignUp(
  input: unknown,
): { ok: true; email: string; password: string } | { ok: false; problem: SignUpProblem } {
  const data = (input ?? {}) as Record<string, unknown>;
  const email = normalEmail(data.email);
  if (!EMAIL.test(email) || email.length > 200) return { ok: false, problem: 'email' };
  const password = checkNewPassword(data);
  if (!password.ok) return password;
  if (data.terms !== 'on' && data.terms !== true) return { ok: false, problem: 'terms' };
  return { ok: true, email, password: password.password };
}
