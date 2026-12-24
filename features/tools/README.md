# @pono/tools

The person's own accounts at outside services (spec 038d, D-054).

- A **kind** of tool is an adapter (`ToolHost`): its category, where its key is made, and `probe`,
  which tries a key and says whose account it is and where it can put things. Given by `main.ts`.
- An **account** is a kind, a label, an address when self-hosted, and a key sealed by the vault. It is
  kept only after `probe` answered. No route, journal line or data copy gives the key back.
- A **project** uses one account per category (`project_tools`): hosting (kept for the release),
  database (chosen at creation, or taken from Pono later: `takeDatabases`, spec 030), email (a sending-only key made for the project,
  given to its application as `MAIL_API_KEY` and `MAIL_FROM`), errors (a project made or found again at the
  tracker, its address given to the live application as `ERRORS_DSN`; leaving removes nothing there).
- An account in use is not removed; its key can be replaced by one that reaches the same places.
- `databaseAccess` gives the key a project's databases were made with: null means Pono's own.
  Half-way through a move, each database is reached through the account it is on (`database_moves`).
- Checks run when the person asks, never on a timer.
