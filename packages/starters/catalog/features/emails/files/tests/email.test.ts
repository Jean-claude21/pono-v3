import { describe, expect, it } from 'vitest';
import { sendEmail } from '../src/platform/email.ts';

const email = { to: 'a@b.test', subject: 'Hi', text: 'Hello', replyTo: 'c@d.test' };

describe('emails', () => {
  it('sends nothing without the key, and says so', async () => {
    let called = false;
    const result = await sendEmail(email, {}, (async () => {
      called = true;
      return new Response();
    }) as typeof fetch);
    expect(result).toEqual({ sent: false, reason: 'not_configured' });
    expect(called).toBe(false);
  });

  it('sends with the key, and reports a refusal', async () => {
    const seen: RequestInit[] = [];
    const ok = await sendEmail(email, { MAIL_API_KEY: 'k', MAIL_FROM: 'Site <s@x.test>' }, (async (
      _url: unknown,
      init: RequestInit,
    ) => {
      seen.push(init);
      return new Response('{}', { status: 200 });
    }) as typeof fetch);
    expect(ok).toEqual({ sent: true });
    expect(JSON.parse(String(seen[0]!.body))).toMatchObject({
      to: ['a@b.test'],
      reply_to: 'c@d.test',
    });
    const refused = await sendEmail(
      email,
      { MAIL_API_KEY: 'k', MAIL_FROM: 'f' },
      (async () => new Response('{}', { status: 422 })) as typeof fetch,
    );
    expect(refused).toEqual({ sent: false, reason: 'refused' });
  });
});
