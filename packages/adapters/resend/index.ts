export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/** Pono's own e-mails through Resend (spec 027). Implements inbox's Mailer. */
export function resendMailer(options: { apiKey: string; from: string; fetch?: Fetch }) {
  const http = options.fetch ?? ((input, init) => fetch(input, init));
  return {
    async send(message: { to: string; subject: string; text: string; html: string }) {
      const response = await http('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${options.apiKey}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ from: options.from, ...message }),
      });
      if (!response.ok) {
        throw Object.assign(new Error(`mail refused (${response.status})`), {
          status: response.status,
        });
      }
    },
  };
}
