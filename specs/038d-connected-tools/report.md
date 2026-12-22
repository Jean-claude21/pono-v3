# 038d — rapport

| #   | Critère                                            | Résultat | Preuve                                                                                            |
| --- | -------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------- |
| C1  | Clé testée avant d'être gardée, messages distincts | réussi   | `tools.test.ts`, tests des adaptateurs, `real-run.md`                                             |
| C2  | Deux comptes du même outil                         | réussi   | `tools.test.ts`, `proofs/accounts-fr-1366.webp`                                                   |
| C3  | Aucune route, journal ni copie ne rend une clé     | réussi   | `tools.test.ts` ; colonne scellée absente de la copie ; vraies valeurs cherchées dans la réponse  |
| C4  | Adresse privée, `http` ou redirigée refusée        | réussi   | `tools.test.ts` (numéro et nom) ; redirection et noms menant à une adresse privée : `real-run.md` |
| C5  | Un outil n'appartient qu'à son compte              | réussi   | `tools.test.ts` : 401, 404, liste vide                                                            |
| C6  | Deux projets, deux hébergeurs                      | réussi   | `tools.test.ts`, `real-run.md`                                                                    |
| C7  | Bases et branches avec la clé de la personne       | réussi   | `tools.test.ts`, `owned.test.ts` ; bases vues en réel, branches testées seulement                 |
| C8  | Un projet garde sa base                            | réussi   | `tools.test.ts`                                                                                   |
| C9  | Clé d'envoi donnée puis supprimée                  | réussi   | `tools.test.ts`, `real-run.md`                                                                    |
| C10 | Un outil utilisé reste ; sa clé se remplace        | réussi   | `tools.test.ts`                                                                                   |
| C11 | Le chat dit les outils et donne le lien            | réussi   | `real-run.md`                                                                                     |
| C12 | Clavier, aucun débordement                         | réussi   | 3 pages, 4 largeurs, 2 langues : 0 défaut ; formulaire suivi au clavier                           |
| C13 | Essai avec de vrais comptes                        | réussi   | `proofs/real-run.md`                                                                              |
| C14 | Contrôles, tests, Impeccable, CI, confidentialité  | réussi   | suite complète ; Impeccable sans constat ; CI : PR                                                |

## Limites dites

- L'hébergement choisi ne publie encore rien : c'est 025. L'écran dit « gardé pour la mise en ligne ».
- Ce qui n'a pas été vu en réel est listé à la fin de `proofs/real-run.md`.
