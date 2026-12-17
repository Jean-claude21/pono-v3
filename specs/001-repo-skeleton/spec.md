# 001 — Squelette du dépôt

**Phase** : P0 · **Branche** : `001-repo-skeleton` · **Décision** : D-009 · **Date** : 2026-12-17

## Pourquoi

Avant la moindre feature, la forme validée (D-006) doit exister et être **tenue par des
contrôles**, pas par la discipline : un import interdit, un nom de fournisseur dans le cœur ou un
texte en dur doivent faire échouer la CI.

## Ce qui est livré

1. Monorepo pnpm : `apps/server`, `apps/web`, `features/`, `packages/platform`,
   `packages/contracts`, `packages/i18n`, `packages/testing`, `packages/adapters/`.
2. `apps/server` (Hono) : `GET /health` qui ne touche pas la base ; racine de composition.
3. `apps/web` (TanStack Start + paraglide) : une page d'accueil en français et en anglais,
   `GET /health`.
4. `packages/platform` : configuration validée, erreurs à code, bus d'événements typé.
5. Le contrôle d'architecture (`pnpm check:architecture`) et le contrôle des textes
   (`pnpm check:strings`), chacun avec ses tests.
6. CI : installation figée, types, lint, format, architecture, textes, tests sur Postgres, recherche
   de secrets. Branches `staging` et `main` protégées, CI « check » requise.
7. Documentation de référence : `PRODUCT.md`, `AGENTS.md`, constitution, `docs/ARCHITECTURE.md`,
   `docs/ROADMAP.md`, `docs/DECISIONS.md`, `docs/schemas-v3.html`, `.pono/plan.yaml`.

## Grille UX

Pas d'écran de produit dans cette spec. La page d'accueil de la console n'est qu'un point de
présence (titre, phrase de la ligne directrice) ; la vraie console arrive avec 020 et passe par
Impeccable.

## Critères (écrits avant l'exécution)

| #   | Critère               | Réussi si                                                                                       |
| --- | --------------------- | ----------------------------------------------------------------------------------------------- |
| C1  | Installation          | `pnpm install --frozen-lockfile` réussit sur une copie propre                                   |
| C2  | Contrôles             | `pnpm check` réussit                                                                            |
| C3  | Tests                 | `pnpm test` réussit, base Postgres comprise                                                     |
| C4  | Import profond refusé | une feature qui importe le fichier interne d'une autre fait échouer `check:architecture` (test) |
| C5  | Fournisseur refusé    | un nom de fournisseur dans `features/` fait échouer `check:architecture` (test)                 |
| C6  | Domaine pur           | un `domain.ts` qui importe le réseau ou la base fait échouer `check:architecture` (test)        |
| C7  | Feature incomplète    | une feature sans `README.md`, `index.ts` ou `domain.ts` fait échouer le contrôle (test)         |
| C8  | Texte en dur          | un texte visible en dur dans la console fait échouer `check:strings` (test)                     |
| C9  | Santé du serveur      | `GET /health` répond 200 `{"status":"ok"}` sans variable de base                                |
| C10 | Console               | la page d'accueil répond 200 en `text/html` en français, et en anglais avec le cookie de langue |
| C11 | CI                    | la CI « check » est verte sur la PR                                                             |
| C12 | Protection            | une poussée directe sur `staging` est refusée par GitHub                                        |
