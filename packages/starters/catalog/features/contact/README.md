# contact — a contact form

A page `/contact`: name, e-mail, message. The message is sent by e-mail to the publisher's address
(`site.publisher.email`), with the visitor's address as reply-to. Nothing is stored. Under the form,
one line says what the data is for, with a link to the privacy page.

## Needs

- The ready feature **emails** (copy it first) and its secrets.
- `site.publisher.email` in `src/site.ts` (ask the person).

## Copy

`files/` into the project: `src/features/contact/`, `src/routes/contact.tsx`,
`tests/contact.test.ts`. Add a link to `/contact` where the site needs it (header or home).

## Legal

Add to `dataUses` in `src/site.ts`:

```ts
{
  what: { fr: 'Nom, e-mail et message du formulaire de contact', en: 'Name, e-mail and message of the contact form' },
  why: { fr: 'vous répondre', en: 'answering you' },
  kept: { fr: 'dans la boîte e-mail de l’éditeur, le temps de l’échange', en: "in the publisher's mailbox, for the exchange" },
}
```

and move `legalUpdated` to today.
