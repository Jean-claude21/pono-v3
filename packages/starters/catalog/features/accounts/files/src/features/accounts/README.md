# accounts

Sign-up (e-mail, password twice, terms accepted and dated), sign-in, sign-out, forgotten password
(link valid one hour, once) and the account page. A Show / Hide button on every password field.

- `domain.ts`: checks (pure, used by the screens too).
- `crypto.ts`: scrypt hashes and tokens, server only.
- `store.ts`: the tables `accounts`, `account_sessions`, `password_resets`.
- `figures.ts`: the sign-ups of a period, listed in `src/figures.ts`.
- `server.ts`: the server functions; the session lives in the httpOnly cookie `session`.
- `AccountForms.tsx`, `texts.ts`: the screens, in French and English.
