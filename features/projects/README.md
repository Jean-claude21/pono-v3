# projects

Creates a person's project and keeps its sheet (spec 005, D-015).

- A project is created in steps: repository in the person's account, starting files, generic
  checks on every pull request (`ci`, 013d; `unavailable` when the code host refuses them), `staging`
  branch, branch protection, production database, staging database. Each finished step is kept;
  resuming never redoes one.
- The repository is created with the person's own GitHub grant (sealed by `accounts`); it belongs
  to them. Databases are created by Pono; their connection addresses are sealed in the vault and
  never shown.
- A name already taken on GitHub stops before anything is created.
- Hosts are ports (`RepositoryHost`, `DatabaseHost`); providers live in `packages/adapters/`.
- The sandbox is not created here: it comes with the first work (006).

Rules: every query is scoped to the account (RLS forced); no secret in the journal.
