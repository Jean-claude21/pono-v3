# accounts

Sign-up (e-mail, password twice, terms accepted and dated), sign-in, sign-out, forgotten password
(link valid one hour, once) and the account page. A Show / Hide button on every password field.

- `domain.ts`: checks, scrypt hashes, tokens (pure).
- `store.ts`: the tables `accounts`, `account_sessions`, `password_resets`.
- `server.ts`: the server functions; the session lives in the httpOnly cookie `session`.
- `AccountForms.tsx`, `texts.ts`: the screens, in French and English.
