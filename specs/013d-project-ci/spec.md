# 013d — CI des projets créés : la PR vers staging a sa CI

Date : 2026-12-20. Dépend de : 005, 008, 010. Origine : bilan de fin de P0. Le critère J1 dit « la
PR vers staging a sa CI verte », or un projet créé par Pono n'a aucune CI : rien dans les fichiers
de départ, et l'agent n'a pas le droit de toucher `.github/workflows/` (règle `workflows`, D-024).

## Ce que chacun gagne

- **La personne** voit, dans le chat et la console, que les contrôles de sa PR sont passés avant de
  dire « oui ».
- **L'agent** a un signal objectif (installation, lint, types, construction, tests) sur chaque PR.
- **L'auteur** tient le critère J1, sans donner à l'agent le droit de changer la CI.

## Comment

Pono pose lui-même, à la création, un fichier `.github/workflows/checks.yml` générique : il passe sur
un dépôt vide (rien à contrôler), et dès qu'il y a un `package.json`, il installe avec le
gestionnaire du fichier de verrouillage puis lance `lint`, `typecheck`, `build` et `test` s'ils
existent. C'est une étape de création à part (`ci`), après les fichiers de départ, pour que `staging`
la reçoive aussi. Le fichier est écrit avec le jeton de la personne ; GitHub exige pour cela le droit
`workflows` de l'application GitHub. Sans ce droit, l'étape finit « indisponible » (comme la
protection sur un compte gratuit) et la création continue. L'agent garde son jeton sans ce droit.

## Critères (écrits avant l'exécution)

| #   | Critère                  | Réussi si                                                                                                                       |
| --- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Étape `ci`               | La création a une étape `ci` entre `seed` et `staging_branch` ; un projet déjà créé sans cette étape s'affiche sans erreur      |
| C2  | Fichier générique        | Le workflow passe sans `package.json` ; avec, il installe selon le verrou (pnpm, yarn, npm) et lance les scripts présents       |
| C3  | Script de test vide      | Le `test` par défaut de `npm init` (« no test specified ») n'est pas lancé                                                      |
| C4  | Droit absent             | Si GitHub refuse le fichier faute du droit `workflows`, l'étape finit `unavailable` et la création va jusqu'au bout             |
| C5  | Reprise                  | Relancer l'étape quand le fichier existe déjà et est identique n'écrit rien ; s'il diffère, il est remis                        |
| C6  | Console                  | La fiche du projet dit « Contrôles : posés sur chaque PR » ou « Non posés : … » (fr et en)                                      |
| C7  | Agent inchangé           | Le jeton de l'agent n'a toujours aucun droit sur les workflows ; la règle `workflows` refuse toujours ses modifications         |
| C8  | Essai réel, droit absent | Un projet réel créé aujourd'hui finit prêt avec `ci` = `unavailable` (droits actuels de l'application lus : pas de `workflows`) |
| C9  | Essai réel, droit donné  | Une fois le droit `workflows` accordé par l'auteur : projet créé, PR vers staging, job `checks` vert lu par Pono                |
| C10 | CI de Pono               | Job `check` vert sur la PR de cette spec                                                                                        |

C9 attend une action de l'auteur dans les réglages de l'application GitHub (ajouter le droit
« Workflows : lecture et écriture », puis accepter le nouveau droit sur l'installation). Je ne peux
pas la faire à sa place.

Hors champ : poser la CI dans un projet déjà créé (022 import-project) ; CI rouge → reprise de
l'agent (018) ; exiger le job dans la protection des branches (les dépôts privés d'un compte gratuit
n'ont pas de protection ; Pono reste la porte).
