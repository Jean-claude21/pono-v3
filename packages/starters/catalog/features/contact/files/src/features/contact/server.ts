import { createServerFn } from '@tanstack/react-start';
import { sendEmail } from '@/platform/email.ts';
import { site } from '@/site.ts';
import { checkContact } from './domain.ts';

export type ContactAnswer = 'sent' | 'not_configured' | 'failed' | 'name' | 'email' | 'message';

/** Sends the message to the publisher; says exactly what happened. */
export const sendContact = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ContactAnswer> => {
    const checked = checkContact(data);
    if (!checked.ok) return checked.problem;
    if (!site.publisher.email) return 'not_configured';
    const { name, email, message } = checked.value;
    const result = await sendEmail({
      to: site.publisher.email,
      subject: `${site.name} — ${name}`,
      text: `${message}\n\n${name} <${email}>`,
      replyTo: email,
    });
    return result.sent ? 'sent' : result.reason === 'not_configured' ? 'not_configured' : 'failed';
  });
