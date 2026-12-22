import { describe, expect, it } from 'vitest';
import { resendMailer } from './index.ts';

describe('e-mails with captures (036)', () => {
  const calls: Record<string, unknown>[] = [];
  const mailer = resendMailer({
    apiKey: 'key',
    from: 'Pono <pono@example.test>',
    fetch: async (_url, init) => {
      calls.push(JSON.parse(String(init!.body)) as Record<string, unknown>);
      return new Response('{}', { status: calls.length > 2 ? 422 : 200 });
    },
  });
  const message = { to: 'a@example.test', subject: 's', text: 't', html: '<img src="cid:c1">' };

  it('sends the captures inside the message, and none without any', async () => {
    await mailer.send({
      ...message,
      images: [{ id: 'c1', mime: 'image/jpeg', bytes: Buffer.from('X') }],
    });
    expect(calls[0]).toEqual({
      from: 'Pono <pono@example.test>',
      ...message,
      attachments: [
        { content: 'WA==', filename: 'c1.jpeg', content_type: 'image/jpeg', content_id: 'c1' },
      ],
    });
    await mailer.send(message);
    expect(calls[1]).toEqual({ from: 'Pono <pono@example.test>', ...message });
    await expect(mailer.send(message)).rejects.toMatchObject({ status: 422 });
  });
});
