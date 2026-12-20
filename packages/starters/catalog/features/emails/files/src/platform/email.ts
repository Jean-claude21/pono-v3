/**
 * Sends an e-mail with the person's own key (ready feature « emails »). Without `MAIL_API_KEY` and
 * `MAIL_FROM` nothing is sent and the answer says so: the caller never claims a message left.
 */
export type EmailResult = { sent: true } | { sent: false; reason: 'not_configured' | 'refused' };

export interface Email {
  to: string;
  subject: string;
  text: string;
  replyTo?: string;
}

export async function sendEmail(
  email: Email,
  env: Record<string, string | undefined> = process.env,
  send: typeof fetch = fetch,
): Promise<EmailResult> {
  const key = env.MAIL_API_KEY;
  const from = env.MAIL_FROM;
  if (!key || !from) return { sent: false, reason: 'not_configured' };
  const response = await send('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from,
      to: [email.to],
      subject: email.subject,
      text: email.text,
      ...(email.replyTo ? { reply_to: email.replyTo } : {}),
    }),
  }).catch(() => null);
  return response?.ok ? { sent: true } : { sent: false, reason: 'refused' };
}
