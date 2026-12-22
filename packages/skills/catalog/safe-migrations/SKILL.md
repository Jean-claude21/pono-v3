---
name: safe-migrations
description: 'Write database migrations that never lose data or break the running version. Use whenever a change touches the schema.'
---

# Safe migrations

- Additive only: create tables and columns, add indexes, add columns that are nullable or have a
  default. Never `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, a narrowing `ALTER … TYPE`, or a `DELETE`
  without `WHERE`.
- To rename: add the new column, copy, switch the code, and leave the old one. Removing it is
  another spec, that the person asks for in their own words.
- The version online keeps running while the migration applies: the old code must still work on the
  new schema.
- Every new table of people's data carries its owner and its access rule in the same migration.
- One numbered file per change, in the project's migrations folder. A file already applied is never
  edited: write the next one.
- Run it on your branch's own database, then run it a second time: it must do nothing.
- Never connect by hand to another database than your branch's.
