# emails — send an e-mail from the application

Sends e-mails through an e-mail API, with the person's own key. Without the key nothing is sent and
the caller knows it (`{ sent: false, reason: 'not_configured' }`): never tell a visitor a message
left when it did not.

## Copy

`files/` into the project, as it is: `src/platform/email.ts` and `tests/email.test.ts`.

## Secrets (ask with `request_secret`, never in the chat)

| Name           | What                                            | Service          |
| -------------- | ----------------------------------------------- | ---------------- |
| `MAIL_API_KEY` | the API key of the person's Resend account      | `api.resend.com` |
| `MAIL_FROM`    | the sender, e.g. `Atelier <bonjour@atelier.fr>` | `api.resend.com` |

The sender's domain must be verified in the person's Resend account.

## Legal

Add to `processors` in `src/site.ts`: `{ name: 'Resend', country: 'United States', purpose: {
fr: 'envoi des e-mails', en: 'sending e-mails' } }`, and move `legalUpdated` to today.
