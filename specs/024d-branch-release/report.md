# 024d — rapport

| #   | Critère                                           | Résultat | Preuve                                                                                                                                       |
| --- | ------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | « yes » fusionne et libère, même si l'hôte échoue | réussi   | `specs.test.ts` « review: … » : `released` contient la branche ; le faux `release` lève une erreur                                           |
| C2  | Une fusion refusée ne libère rien                 | réussi   | même test : après `not_mergeable`, la branche n'est pas dans `released`                                                                      |
| C3  | « abandon » libère la base                        | réussi   | même test : spec « Gone page » abandonnée, branche libérée                                                                                   |
| C4  | Une file arrêtée repart au démarrage              | réussi   | `specs.test.ts` « a queue stopped by a failed start… » : `validated` + `database_branches_full` → `in_progress`                              |
| C5  | Essai réel : la 010 d'essai-j2 part               | réussi   | 9 bases libérées (001 à 009) ; au redémarrage, journal « queues resumed {projects: 1} », 010 `in_progress`                                   |
| C6  | `pnpm check` et suite complète                    | réussi   | `pnpm check` 0 ; suite : 261 réussis, 2 en dépassement de temps sous charge (essai J2 en parallèle), `work.test.ts` seul 21/21 ; CI de la PR |

Les neuf bases d'essai-j2 ont été libérées une fois à la main (script local jamais commité), avec
la même suppression que `branchClosed` ; les suivantes le seront par Pono.
