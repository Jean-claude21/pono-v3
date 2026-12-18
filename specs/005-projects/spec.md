# 005 — Projets : créer un projet (dépôt, bases, fiche)

**Phase** : P0 · **Branche** : `005-projects` · **Décision** : D-015 · **Date** : 2026-12-18

## Pourquoi

Étape 5 du premier lancement (schéma 0) : une fois l'idée cadrée, Pono crée le projet. Il lui faut
un dépôt dans le compte GitHub de la personne (le code lui appartient), une base de production et
une base de staging prêtes, et une fiche qui dit ce que le projet possède, pour la console
aujourd'hui et pour le chat demain (011, `start_project`).

## Ce qui est livré

1. **Jeton GitHub de la personne gardé, scellé** (`accounts`) : à la connexion, l'autorisation
   rendue par GitHub est chiffrée dans le coffre ; Pono la renouvelle à l'usage. Elle ne sert qu'à
   créer les dépôts dans le compte de la personne (le chat ne peut pas faire passer la personne
   par GitHub). Jamais renvoyée, jamais au journal.
2. **Feature `projects`** : projets et ressources, RLS forcée ; création en étapes reprenables
   (dépôt → fichiers de départ → branche `staging` → protection → base de production → base de
   staging) ; chaque étape réussie est gardée, une reprise ne refait rien deux fois.
3. **Ports** `RepositoryHost` et `DatabaseHost` ; adaptateurs GitHub (dépôt privé, fichiers
   `README.md`, `brief.md`, `.pono/plan.yaml`, `.gitignore`, branche `staging`, protection de
   `main` et `staging` quand le compte le permet) et Neon (deux projets par projet Pono, 0,25 CU,
   Francfort ; adresses de connexion scellées).
4. **Console** : page Projets (liste, « Nouveau projet »), fiche du projet (dépôt, branches,
   protection, bases, étapes, « Reprendre » après un échec).
5. Confidentialité : jeton GitHub gardé scellé, dépôts et bases créés pour la personne.

Hors de 005 : le sandbox est créé au premier travail (006), qui porte tout son cycle de vie ;
relier Pono à l'assistant en un clic est le connecteur (011) ; supprimer un projet vient avec la
reprise du projet (030).

## Grille UX

| Question de la personne      | Réponse à l'écran                                                               |
| ---------------------------- | ------------------------------------------------------------------------------- |
| Quels sont mes projets ?     | Liste : nom, idée en une ligne, état (prêt, en création, à reprendre)           |
| Comment en créer un ?        | « Nouveau projet » : nom, idée ; ce que Pono va créer est annoncé avant         |
| Qu'est-ce qui a été créé ?   | Fiche : lien du dépôt, branches, protection, bases de production et staging     |
| Ça a échoué, que faire ?     | L'étape en échec et sa raison en clair ; « Reprendre » continue à partir d'elle |
| Le nom est pris sur GitHub ? | Message clair avant toute base créée ; changer le nom                           |

## Critères (écrits avant l'exécution)

| #   | Critère                  | Réussi si                                                                                                                                                       |
| --- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Nom et adresse           | Le nom donne une adresse courte valide (minuscules, chiffres, tirets), unique par compte                                                                        |
| C2  | Création complète        | Avec des hôtes simulés : toutes les étapes faites, ressources gardées, adresses de base scellées (`v1:`), journal sans secret                                   |
| C3  | Reprise                  | Échec à une étape → projet « à reprendre » avec l'étape et le code ; reprise : les étapes faites ne sont pas refaites (un seul dépôt, une seule base de chaque) |
| C4  | Nom pris                 | Dépôt existant → `repository_exists`, aucune base créée                                                                                                         |
| C5  | Isolement                | Un compte ne voit ni projets ni ressources d'un autre                                                                                                           |
| C6  | Jeton GitHub             | Scellé à la connexion ; renouvelé quand il expire, le nouveau est gardé ; jamais renvoyé ; absent → `reconnect_required`                                        |
| C7  | Accès                    | 401 sans session, 403 sans conditions, autre origine refusée, entrée invalide 400                                                                               |
| C8  | Neon réel                | Base créée en Francfort à 0,25 CU, l'adresse rendue ouvre une connexion (`select 1`), puis effacée                                                              |
| C9  | GitHub réel              | Dépôt privé créé dans le compte de l'auteur avec ses fichiers, branche `staging`, protection tentée et son résultat dit, puis effacé                            |
| C10 | Parcours navigateur réel | Connexion GitHub → Projets → Nouveau projet → fiche complète ; dépôt et bases vérifiés puis effacés                                                             |
| C11 | Captures                 | Liste vide, formulaire, fiche prête, fiche à reprendre ; ordinateur et téléphone ; sombre ; anglais                                                             |
| C12 | CI verte                 | Job `check` vert sur la PR                                                                                                                                      |
