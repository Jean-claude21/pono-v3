# 022 — rapport, critère par critère

| Critère                                                                              | Résultat   | Preuve                                                                                                        |
| ------------------------------------------------------------------------------------ | ---------- | ------------------------------------------------------------------------------------------------------------- |
| C1 Liste des dépôts importables (console et chat), sans ceux déjà dans Pono          | réussi     | test « lists the repositories… », adaptateur ; essai : 29 dépôts, les projets d'essai absents ; preuves 01–03 |
| C2 Projet `imported`, étapes suivies, reprise                                        | réussi     | test « imports a repository… » (échec au seed puis reprise, `adopt` une seule fois) ; essai : prêt en 15 s    |
| C3 `main` et `staging` existent, aucune autre branche touchée                        | réussi     | test de l'adaptateur (seul `POST git/refs`) ; essai : `main` = `master`, `master` inchangée                   |
| C4 Seuls les fichiers manquants, sur `staging`, rien de réécrit                      | réussi     | tests (README et `BRIEF.md` existant gardés) ; essai : 5 fichiers ajoutés, README identique                   |
| C5 Contrôles posés seulement sans workflow, sinon CI gardée                          | réussi     | tests (« existing » et pose sur `staging`) ; essai : contrôles posés et réussis sur la PR #1                  |
| C6 Refus précis : introuvable, sans droit, vide, déjà dans Pono                      | réussi     | test de refus (404, 403, 409, 409) et rien gardé ; essai dans le chat                                         |
| C7 Ce qui est ajouté et ce qui change, dit avant le bouton                           | réussi     | preuves 01–03                                                                                                 |
| C8 Fr et en, bureau et téléphone, sans débordement ni texte en dur ; confidentialité | réussi     | débordement 0 sur les 4 rendus ; `check:strings` ; pages de confidentialité fr et en                          |
| C9 Essai réel jusqu'à la PR                                                          | réussi     | `proofs/real-run.md` : PR #1 d'essai-import vers `staging`, contrôles réussis                                 |
| C10 CI verte                                                                         | voir la PR |                                                                                                               |

Suite complète : 239 réussis, 1 ignoré. `pnpm check` vert. Détecteur Impeccable : `[]`.
