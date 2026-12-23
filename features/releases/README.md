# @pono/releases

The test release of a project, on the host the person linked (spec 025, D-057).

- The host builds from the repository, with a key that reads this repository only. Pono keeps no build.
- The first release is asked (console or chat). Then every accepted spec releases again
  (`specAccepted`); a newer release replaces the one still under way.
- `release_sites` keeps what was made at the host, step by step: starting again never makes it twice.
- `starting` → `building` → `checking` → `live` or `failed`. « Live » means that Pono opened the
  address and got a page, not that the host says it is done.
- The end of a deployment comes from the host's signed notice (`/webhooks/hosting/:project`), which
  only makes Pono read the state. A host without notices is followed in memory, 30 minutes at most,
  never through the database. A restart takes up what was under way (`resumeReleases`).
- The site gets the staging database, the development secrets, `APP_URL` and `APP_STAGE`; never a
  production secret. What the host says is kept without any of these values.
- Missing files (`SiteHost.needs`) and a failed release become a spec on the person's word.
- The site goes with « take down » or with the project, keys included. The host of a project cannot
  change while its site exists.
