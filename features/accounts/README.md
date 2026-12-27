# accounts

Who is there. A person signs in through an identity provider (GitHub in production, a local one in
development), gets an account and a session cookie, accepts the current terms once (dated), and
has a role: `member`, or `admin` when their login is listed in `PONO_ADMIN_LOGINS`.

When `PONO_SIGN_IN_LOGINS` names logins, only they and the admins enter (spec 059).

- `domain.ts`: account, role, terms version, rules (pure).
- `ports.ts`: `IdentityProvider`, implemented in `packages/adapters/`.
- `application.ts`: sign in, resolve and end a session, accept the terms, list accounts.
- `server.ts`: `/auth/*` and `/v1/me*`, `/v1/admin/accounts`.
- `migrations/`: `accounts`, `identities`, `sessions`, with forced row level security. A person
  can change only the terms columns of their own account; the rest is Pono's (system scope).

Sessions: a random token in an httpOnly cookie, only its SHA-256 kept, 30 days.
