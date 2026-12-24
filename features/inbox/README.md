# @pono/inbox — « À décider » (spec 027)

What waits for the person's word across all her projects, computed when someone looks: specs to
validate, to review (with the verifier's count), stuck, and secrets asked by an agent.

When Pono itself creates a wait (a review proposes a spec, an agent delivers, a work stops, an agent
asks a secret), one e-mail goes, once per wait, in French then English, with one link to where the
person decides. Nothing is sent for what the person proposed herself, when she turned e-mails off,
or when no mailer is configured.

The board (spec 053) is the same reading for everything else: each spec in one lane, computed when someone
looks, with what is online and what a goal's try changed (`BoardFacts`, wired in `main.ts`).

The summary (spec 036) is off until the person chooses days and a full hour. At that moment, one
e-mail says what waits and what moved since the one before, with a capture per spec to review;
nothing new, no e-mail. It uses the server's one alarm (`sendSummaries` returns the next moment).

- `domain.ts`: the kinds of wait, the e-mail text (fr, en), the key of a wait.
- `application.ts`: `waitingFor`, `notifyWaiting`, `setMail`.
- `domain-summary.ts`, `summary.ts`: the moment, the content, the sending.
- `domain-board.ts`, `board.ts`: the lanes, `GET /v1/me/board` (`?project=`).
- `server.ts`: `GET /v1/me/waiting`, `PUT /v1/me/waiting/mail`, `PUT /v1/me/waiting/summary`.
- Port `Mailer` (one adapter, chosen in `main.ts`).
