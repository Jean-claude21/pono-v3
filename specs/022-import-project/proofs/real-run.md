# 022 — essai réel (20/12/2026)

Dépôt d'essai créé pour l'occasion : `essai-import` (privé), un petit site sur la branche `master`,
sans `main`, sans workflow, avec un README.

## Liste (C1)

`list_projects` avec `importable: true` (comme l'assistant) : 29 dépôts administrables, dont
`essai-import` ; les dépôts déjà dans Pono (essai-c9, essai-015…) n'y sont pas. La console montre la
même liste, filtrée par nom (preuves 01 à 03).

## Import depuis la console (C2, C3, C4, C5, C7)

Onglet « Importer un dépôt », `essai-import` choisi, bouton « Importer essai-import » : projet prêt
en 15 s. Vérifié ensuite sur GitHub :

| Point            | Constat                                                                    |
| ---------------- | -------------------------------------------------------------------------- |
| `main`           | créée depuis `master`, même commit                                         |
| `master`         | inchangée (4 fichiers, même commit), non protégée                          |
| `staging`        | un commit « fichiers de Pono manquants » puis « contrôles du projet »      |
| Fichiers ajoutés | `brief.md`, `.pono/plan.yaml`, `DECISIONS.md`, `LEARNINGS.md`, `AGENTS.md` |
| README           | même contenu sur `master` et `staging` (même empreinte)                    |
| CI               | aucun workflow avant : contrôles de Pono posés sur `staging` seulement     |
| Protection       | `main` et `staging` protégées                                              |
| Bases            | production et staging prêtes (Francfort)                                   |

La fiche dit « Importé depuis un dépôt existant » (preuves 04 et 05).

## Refus dans le chat (C6)

`start_project` avec `repository` : le même dépôt → `repository_in_pono` ; un dépôt qui n'existe pas
→ `repository_not_found` ; un nom invalide → `invalid_repository`. Rien n'est créé.

## Une spec sur le dépôt importé (C9)

Spec 001 « Page contact », lancée avec Codex. L'agent a lu les consignes ajoutées, n'a pas inventé
d'adresse e-mail (le dépôt n'en contient aucune) et a ouvert la PR #1 vers `staging` : `contact.html`,
lien depuis l'accueil, style existant. Les contrôles de Pono ont tourné sur la PR : réussis. Le
vérificateur a dit : critère 1 échoué (e-mail « à venir »), critère 2 réussi, critère 3 incertain.
C'est juste : aucune adresse n'avait été donnée.

## Constat corrigé en route

Un plan vide (projet importé, ou court brief) affichait « Les 0 phases sont finies ». Il dit
maintenant « Aucune phase pour l'instant : ton assistant les propose avec toi » (preuve 06).
