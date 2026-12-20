import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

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

const N = 16384;
const R = 8;
const P = 1;

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(password, salt, 32, { N, r: R, p: P }, (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  );
}

/** `scrypt$N$r$p$salt$key`, salt and key in base64. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return ['scrypt', N, R, P, salt.toString('base64'), key.toString('base64')].join('$');
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [kind, , , , salt, key] = stored.split('$');
  if (kind !== 'scrypt' || !salt || !key) return false;
  const expected = Buffer.from(key, 'base64');
  const given = await derive(password, Buffer.from(salt, 'base64'));
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** A token for a cookie or a link; only its hash is stored. */
export const newToken = () => randomBytes(32).toString('base64url');
export const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');
