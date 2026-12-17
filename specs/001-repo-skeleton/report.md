# 001 — Rapport des critères

| Critère                                       | Résultat   | Preuve                                                               |
| --------------------------------------------- | ---------- | -------------------------------------------------------------------- |
| C1 à C3 Workspaces, `pnpm check`, `pnpm test` | réussi     | `pnpm check` sortie 0 ; 23 tests sur 23 avec une vraie base Postgres |
| C4 à C8 Contrôles d'architecture et de textes | réussi     | `scripts/guards.test.mjs` (dépôts jetables qui doivent échouer)      |
| C9 `/health` sans base, `/health/db`          | réussi     | 200 `{"status":"ok"}` ; 503 `unconfigured` sans adresse de base      |
| C10 Console fr et en                          | réussi     | `proofs/console-{fr,en}-{desktop,phone}.webp`                        |
| C11 CI verte sur la PR                        | voir la PR | job `check` (Postgres 17 de service, recherche de secrets)           |
| C12 Poussée directe refusée                   | voir la PR | `git push` sur `staging` refusé par la protection                    |
