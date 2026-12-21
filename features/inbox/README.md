# @pono/inbox — « À décider » (spec 027)

What waits for the person's word across all her projects, computed when someone looks: specs to
validate, to review (with the verifier's count), stuck, and secrets asked by an agent.

When Pono itself creates a wait (a review proposes a spec, an agent delivers, a work stops, an agent
asks a secret), one e-mail goes, once per wait, in French then English, with one link to where the
person decides. Nothing is sent for what the person proposed herself, when she turned e-mails off,
or when no mailer is configured. Never on a timer.

- `domain.ts`: the kinds of wait, the e-mail text (fr, en), the key of a wait.
- `application.ts`: `waitingFor`, `notifyWaiting`, `setMail`.
- `server.ts`: `GET /v1/me/waiting`, `PUT /v1/me/waiting/mail`.
- Port `Mailer` (one adapter, chosen in `main.ts`).
