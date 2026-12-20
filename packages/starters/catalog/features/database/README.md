# database — a Postgres database for the application

`src/platform/db.ts` opens a small pool on `DATABASE_URL` the first time a query needs it, applies
the files of `migrations/` once (in name order, remembered in the table `app_migrations`), then
runs the query. Nothing touches the database at start-up or on a timer: a serverless database can
sleep when nobody uses the site.

A Neon address (`….neon.tech`, the sandbox and production) is reached through Neon's driver over
WebSocket, port 443: the sandbox closes the Postgres port. Any other address (the checks' Postgres
service, a local one) uses `pg`. Keep both: never replace one by the other.

## Needs

`DATABASE_URL` is already given by Pono, in the sandbox (the project's development database) and in
production. Nothing to ask.

## Copy

`files/` into the project, as it is: `src/platform/db.ts` and `tests/db.test.ts`. The drivers `pg` and
`@neondatabase/serverless` are already in the starter's `package.json`.

## Use

```ts
import { db } from '@/platform/db.ts';
const rows = await db().query<{ id: string }>('select id from orders where email = $1', [email]);
await db().transaction(async (tx) => { … tx.query(…) … });
```

A table is created by a new file `migrations/NNNN_<what>.sql` (the next free number). Never change
a migration already applied: add a new one.

## Tests

Tests that need a database read `TEST_DATABASE_URL` and are skipped without it. Each test file
creates its own schema and drops it at the end (`testDb()`). The checks Pono writes for the
project give `TEST_DATABASE_URL` (a Postgres service), so they run there on a real database.

## Never

- `/health` (or any probe) must not query the database.
- No polling loop, no `LISTEN`, no job more often than hourly.
