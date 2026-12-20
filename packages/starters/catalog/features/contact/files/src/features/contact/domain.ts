/** A message from the contact form, checked before anything is sent. */
export interface ContactMessage {
  name: string;
  email: string;
  message: string;
}

export type ContactProblem = 'name' | 'email' | 'message';

export function checkContact(
  input: unknown,
): { ok: true; value: ContactMessage } | { ok: false; problem: ContactProblem } {
  const data = (input ?? {}) as Record<string, unknown>;
  const name = String(data.name ?? '').trim();
  const email = String(data.email ?? '').trim();
  const message = String(data.message ?? '').trim();
  if (name.length < 1 || name.length > 100) return { ok: false, problem: 'name' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200)
    return { ok: false, problem: 'email' };
  if (message.length < 5 || message.length > 5000) return { ok: false, problem: 'message' };
  return { ok: true, value: { name, email, message } };
}
