# @pono/releases

The releases of a project, on the host the person linked: the test one (spec 025, D-057) and the
one everyone sees (spec 026, D-058).

- The host builds from the repository, with a key that reads this repository only. Pono keeps no build.
- The first release is asked (console or chat). Then every accepted spec releases again
  (`specAccepted`); a newer release replaces the one still under way.
- `release_sites` keeps what was made at the host, step by step: starting again never makes it twice.
- `starting` → `building` → `checking` → `live` or `failed`. « Live » means that Pono opened the
  address and got a page, not that the host says it is done.
- The end of a deployment comes from the host's signed notice (`/webhooks/hosting/:project`), which
  only makes Pono read the state. A host without notices is followed in memory, 30 minutes at most,
  never through the database. A restart takes up what was under way (`resumeReleases`).
- The test site gets the staging database, the development secrets, `APP_URL` and `APP_STAGE`; never a
  production secret. The live site gets production's, never staging's. What the host says is kept without any of these values.
- Missing files (`SiteHost.needs`) and a failed release become a spec on the person's word.
- Going live is only on the person's word: fixed checks, copy of the production database, exact commit
  of `staging` to `main`, build. Without the copy, nothing is merged.
- What is new, and what a migration breaks, is read against the version people see, not against `main`.
- Going back serves the build before again and leaves the data. Putting the database back is a second
  act, in the console only, on the project's written name; one copy is kept, the last.
- The person's own domain (spec 029, D-061): Pono reads the DNS where it is managed, touches the host
  only once every record is right, then releases the same version at the new address. It looks on the
  hour, for seven days, and only for the domains that wait (`release_domains`).
- The site goes with « take down » or with the project, keys included. The host of a project cannot
  change while its site exists.
