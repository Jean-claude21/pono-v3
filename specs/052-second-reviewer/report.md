# 052 — rapport

## Ce qui change

Une étape de plus dans les contrôles : une autre session relit le code avant ta réponse. Elle dit ce qui manque par rapport à ta
demande, ce qui fera faux, ce qui existait déjà, et la règle du projet oubliée. Un quatrième modèle, « Application critique », met
tous les contrôles à « bloque ».

## Critères

| #   | Résultat | Preuve                                                                                                                                                                                                           |
| --- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | réussi   | `proofs/set-d-fr.webp` ; réponse du chat avec les cinq étapes dans l'ordre                                                                                                                                       |
| C2  | réussi   | console : les deux modèles choisis et relus ; tests : nouveau projet sans méthode connue, « Application avec comptes »                                                                                           |
| C3  | réussi   | tests : un réglage gardé avant l'étape la lit « coupée »                                                                                                                                                         |
| C4  | réussi   | tests : vraie copie du dépôt pour la liste des fichiers ; `.env`, clés, images et fichiers générés écartés ; taille limitée                                                                                      |
| C5  | réussi   | tests sur une vraie base : sécurité, puis relecteur, un seul message avec les deux problèmes graves                                                                                                              |
| C6  | réussi   | vraie session (`proofs/reviewer-sessions.json`) : message oublié et total faux « grave », copie « à savoir » avec le fichier qui existe ; la fausse consigne n'est pas suivie (elle n'est pas signalée non plus) |
| C7  | réussi   | vraie session sur la même page bien faite : liste vide                                                                                                                                                           |
| C8  | réussi   | 1920, 1366, 1024 et 390 sans débordement, clair et sombre, français et anglais ; chat                                                                                                                            |
| C9  | réussi   | types, règles, textes, format, Impeccable, tests ; la CI juge la pull request                                                                                                                                    |

## Pas prouvé

- L'étape jouée dans le sandbox par un vrai agent, après une vraie construction : comme pour la 050, l'adresse publique de
  développement est limitée. Les sessions réelles sont lancées hors du sandbox avec le même texte.
- Un seul changement d'essai de chaque sorte : cela montre que les consignes marchent, pas à quelle fréquence elles se trompent.
