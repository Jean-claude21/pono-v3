---
name: sleeping-database
description: "Let the project's database sleep when nobody uses it. Use when adding a health route, a scheduled job, a queue or anything that reads the database regularly."
---

# Let the database sleep

The project's database costs only while it is awake. One careless loop keeps it awake all month.

- `/health` never touches the database: it answers that the process runs. Check the database on
  `/health/db`, called by a person or a release only.
- No loop that reads the database: no queue read every few seconds, no `LISTEN` kept open, no page that
  refreshes itself through the database.
- Webhooks, not polling: payments and other services call the application.
- Scheduled jobs: hourly at most, all on the hour, grouped in one pass.
- A live view reads its source only while a person is looking.
