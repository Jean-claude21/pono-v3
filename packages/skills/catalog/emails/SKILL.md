---
name: emails
description: 'Send e-mails that arrive and are never sent twice. Use for confirmations, reminders, password resets and receipts.'
---

# E-mails that arrive

Start from the ready feature **emails** (`~/.pono/features/emails/README.md`). Its keys are
`MAIL_API_KEY` and `MAIL_FROM`: when they are missing, ask with `request_secret`. The person may also
choose an e-mail account in the project's tools: Pono then gives both.

## Each message

- A subject that says what it is: « Votre rendez-vous du 12 mars est confirmé ».
- A plain-text version beside the HTML. The HTML works without images and in dark mode.
- In the recipient's language, with a real way to reach the sender at the bottom.
- `reply_to` is the person to answer: the visitor, for a contact form. The sender is always the site.
- Links to the application's address, never to a preview.

## Sending

- From the server only. Record each send (what, to whom, when) so a retry never sends twice.
- Reminders run in a scheduled job, hourly at most, never in a loop that reads the database.
- A failed send is retried a few times with a delay, then reported, never silently dropped.
- Never tell a visitor that a message left when it did not.
