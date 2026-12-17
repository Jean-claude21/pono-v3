# Working in pono-v3

Read first: `.specify/memory/constitution.md`, then `docs/ARCHITECTURE.md` and `docs/ROADMAP.md`.

## Rules

- One spec = one branch `NNN-slug` from `staging` = one PR to `staging`. Never push to `staging` or
  `main`. CI must be green; never merge with `--admin`.
- A feature lives in `features/<name>/` with `README.md` (under 40 lines), `index.ts` and a pure
  `domain.ts`. Import another feature only by its package name (`@pono/specs`).
- Provider names only in `packages/adapters/` and `apps/server/src/main.ts`.
- No visible text in components: messages live in `packages/i18n/messages/{fr,en}.json`.
- Code, comments and commits in English; `docs/` in French. No `Co-Authored-By` line.
- No secret anywhere in the repository, logs or answers. `.env.example` documents each variable.
- `/health` never touches the database; nothing polls the database.

## Commands

```
pnpm install
pnpm check      # types, lint, format, architecture, strings
pnpm test       # needs PONO_TEST_DATABASE_URL for database tests
pnpm dev:server # http://localhost:8787/health
pnpm dev:web    # http://localhost:3000
```

## Finishing a spec

`specs/NNN-slug/spec.md` and `tasks.md`, tests, proofs in `specs/NNN-slug/proofs/`, one D-xxx in
`docs/DECISIONS.md`, its line in `docs/ROADMAP.md`, its state in `.pono/plan.yaml`.
