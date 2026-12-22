export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/** Pono's own e-mails through Resend (spec 027). Implements inbox's Mailer. */
export function resendMailer(options: { apiKey: string; from: string; fetch?: Fetch }) {
  const http = options.fetch ?? ((input, init) => fetch(input, init));
  return {
    async send({
      images = [],
      ...message
    }: {
      to: string;
      subject: string;
      text: string;
      html: string;
      images?: { id: string; mime: string; bytes: Buffer }[];
    }) {
      const response = await http('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${options.apiKey}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          from: options.from,
          ...message,
          ...(images.length
            ? {
                attachments: images.map((i) => ({
                  content: i.bytes.toString('base64'),
                  filename: `${i.id}.${i.mime.split('/')[1] ?? 'png'}`,
                  content_type: i.mime,
                  content_id: i.id,
                })),
              }
            : {}),
        }),
      });
      if (!response.ok) {
        throw Object.assign(new Error(`mail refused (${response.status})`), {
          status: response.status,
        });
      }
    },
  };
}
export { resendTool } from './tool.ts';
