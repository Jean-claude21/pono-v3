---
name: accounts
description: 'Accounts, sessions and roles. Use when the application needs people to sign in.'
---

# Accounts

Start from the ready feature **accounts** (`~/.pono/features/accounts/README.md`): copy it instead of
writing it again. It needs **database** and **emails**.

Whatever you change, keep these:

- Sign-up: the password typed twice, a show and hide button on every password field, a box to accept
  the terms and the privacy policy with links to the real pages. The acceptance is stored with its date.
- « Forgotten password? » on the sign-in page: a link by e-mail, valid one hour, usable once.
- One answer for every sign-in mistake, and the same answer whether or not the account exists.
- Sessions in `HttpOnly`, `Secure`, `SameSite=Lax` cookies; only a hash is stored.
- Roles live in the database and are checked on the server for every action. Hiding a button is not
  a rule.
- Every table of people's data carries its owner. A test proves that one account never reads
  another's rows.
