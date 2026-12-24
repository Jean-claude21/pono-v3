# accounts — sign-up, sign-in and forgotten password

Pages `/account/sign-up`, `/account/sign-in`, `/account/forgot`, `/account/reset` and `/account`:

- sign-up: e-mail, the password **twice** (10 characters at least), a **Show / Hide** button on every
  password field, a box to tick to accept the terms and the privacy policy (links to the real
  pages); the acceptance is stored with its date and the terms' version (`site.legalUpdated`);
- sign-in with one answer for every mistake, a « Forgotten password? » link under the field;
- forgotten password: the same answer whether the account exists or not; a link valid one hour,
  usable once, sent by e-mail; the new password typed twice; every open session closes;
- sessions: a random token in an httpOnly cookie `session` (30 days); only its SHA-256 is stored.
  Passwords are kept as scrypt hashes.

Sign-up stays closed (« accounts are not open yet ») until the terms and the privacy pages exist:
nobody accepts terms that are not published.

## Needs

The ready features **database** and **emails** (copy them first, with their secrets).

## Copy

`files/` into the project: `migrations/0001_accounts.sql` (rename it to the next free number if
`0001` is taken), `src/features/accounts/`, the five `src/routes/account.*.tsx`,
`tests/accounts.test.ts`.

In the header of `src/routes/__root.tsx`, add the link, read from the cookie only (no query):

```tsx
// beforeLoad: async () => ({ lang: await getLang(), signedIn: await hasSession() }),
// in Header: <AccountLink signedIn={Route.useRouteContext().signedIn} />
```

## Its figure

`src/features/accounts/figures.ts` needs the ready feature **figures** (there already in Pono's
application). Add `signUps` to the list of `src/figures.ts`: Pono then shows the sign-ups.

## Legal

In `src/site.ts`, add to `cookies`:

```ts
{ name: 'session', purpose: { fr: 'garder votre connexion', en: 'keep you signed in' }, duration: { fr: '30 jours', en: '30 days' } }
```

and to `dataUses`:

```ts
{
  what: { fr: 'E-mail et mot de passe (chiffré) du compte, date d’acceptation des conditions', en: 'Account e-mail and (hashed) password, date the terms were accepted' },
  why: { fr: 'vous connecter et prouver votre accord', en: 'signing you in and proving your consent' },
  kept: { fr: 'tant que le compte existe', en: 'as long as the account exists' },
}
```

then move `legalUpdated` to today. Optional: `APP_URL` (the site's public address) for the links in
e-mails; without it, the address the visitor used.
