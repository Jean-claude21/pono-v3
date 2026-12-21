# @pono/privacy

The person's rights, done by herself (spec 031, D-045).

- `accountData`: a copy of everything Pono keeps about the account, as JSON. The tables copied are
  written as data in `domain.ts`; every table with an `account_id` is either copied or skipped with
  its reason, and no sealed value, hash or token ever leaves.
- `dataLink` / `dataByLink`: a download link for the chat, once, ten minutes.
- `deleteAccount`: on the login written by the person, every project deleted as in 022b (repositories
  kept unless asked), then the account, its rows and its journal lines.
- `pruneJournal`: journal lines older than twelve months go, at most once a day, inside a request
  already running (never a timer: the database sleeps).
