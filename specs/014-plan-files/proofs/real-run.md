# 014 — essai réel du 2026-12-20 (projet essai-014)

## project_status après le « oui »

```
essai-014 (essai-014): ready.
No agent working now.
Spec 001 « Première version du carnet : une page d’accueil qui liste les recettes… »: on staging — PR #1: https://github.com/Jean-claude21/essai-014/pull/1
Plan: phase 1 of 1, « Carnet de base » — 1/2 specs done — next: 002 « Recherche par ingrédient » (todo)
Latest decisions (1 in all): D-001 — Serveur Node sans dépendance, recettes en fichier (2026-12-20, 001)
```

## project_files (AGENTS.md, au départ)

```
Read on the branch staging of the repository.

=== AGENTS.md ===
# Working on essai-014

Read before coding:

- `brief.md`: what the application is for.
- `.pono/plan.yaml`: the roadmap, phases in order, each with its specs.
- `DECISIONS.md`: choices already made. Follow them; change one only with a new entry.
- `LEARNINGS.md`: lessons from earlier specs.

How work happens:

- One spec = one branch = one pull request to `staging`. `main` is production: it changes only
  on the person's word.
- In the same pull request as the code: list the spec in `.pono/plan.yaml` under its phase and
  mark it `done` (states: todo, in_progress, waiting, done, abandoned); one `DECISIONS.md` entry
  per choice that matters; one `LEARNINGS.md` entry per lesson worth keeping.
- Never change the CI workflow files: the checks belong to Pono.
- Commit; never push. Never commit a secret.

```

## Texte de la PR #1 (partie de Pono) et fichiers changés

```
---
Checked by Pono:
- 1 commit(s), 7 file(s), +143 / -1 lines
- no CI file, no secret, size under the limit
- .pono/plan.yaml reads well. Plan: phase 1 of 1, « Carnet de base » — 1/2 specs done — next: 002 « Recherche par ingrédient » (todo)
- the application answers in the sandbox (HTTP 200)
.pono/plan.yaml
DECISIONS.md
LEARNINGS.md
package.json
recipes.js
server.js
server.test.js
```

## Ce que l'agent a lancé en premier

```
ls -la && cat brief.md .pono/plan.yaml DECISIONS.md LEARNINGS.md package.json 2…
```
