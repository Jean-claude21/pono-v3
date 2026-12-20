# 022b — rapport, critère par critère

| Critère                                                                 | Résultat   | Preuve                                                                                                         |
| ----------------------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------- |
| C1 Sans le bon nom, rien d'effacé                                       | réussi     | test « deletes nothing without the written name… » ; essai B étape 1 ; bouton inactif (essai A)                |
| C2 Bases, sandbox (toutes ses instances), miroir et lignes effacés      | réussi     | tests projets et travail (`destroy` des deux instances) ; essai A : Neon 404, instance inconnue, miroir absent |
| C3 Dépôt effacé seulement sur demande                                   | réussi     | test (`remove` absent puis présent) ; essai A dépôt gardé, essai B dépôt « Not Found »                         |
| C4 Un agent qui travaille bloque                                        | réussi     | tests projets (`work_running`, aucun appel) et travail                                                         |
| C5 Échec d'un hébergeur : le projet reste, recommencer finit            | réussi     | test (échec Neon → 502, projet présent ; seconde demande → effacé)                                             |
| C6 Journal gardé ; un autre compte ne peut rien                         | réussi     | test (404 pour un autre compte, ligne `project.deleted`) ; essai A                                             |
| C7 Console : ce qui part dit avant, bouton lié au nom, fr/en, téléphone | réussi     | preuves 01 à 04, débordement 0                                                                                 |
| C8 Chat : efface avec le nom, refuse sinon                              | réussi     | essai B                                                                                                        |
| C9 Essai réel vérifié chez chaque hébergeur                             | réussi     | `proofs/real-run.md`                                                                                           |
| C10 CI verte                                                            | voir la PR |                                                                                                                |

Suite complète : 243 réussis, 1 ignoré. `pnpm check` vert. Détecteur Impeccable : `[]`.
