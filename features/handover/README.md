# @pono/handover

Taking a project back and leaving Pono without losing anything (spec 030, D-062).

- `readHandover` says whose each thing is: repository, databases, sites, domain, keys (names only).
- **Taking the databases** moves them from Pono's account to the person's own, at the same address
  (`takeDatabases` in `tools`). The project goes on in Pono, through the person's key.
- **A copy** of one database is SQL made by `pg_dump`. `copyLink` first opens the database, then gives a
  link that works once, for ten minutes; only its hash is kept. The copy goes straight to the person:
  Pono writes it nowhere.
- **The sheet** (`sheetText`) is Markdown for whoever takes the project over: where things are, the
  names of the keys, how to run and publish without Pono. Only facts of this project, never a value.
- **Leaving** makes Pono forget the project. The repository, databases, sites, domain and keys at the
  person's tools stay. Refused while a database is on Pono's account, an agent works, or a release is
  under way; confirmed by writing the project's name.
- Deleting (spec 022b) is the other gesture: it removes the databases and the sites.
