# 024e — rapport

| #   | Critère                                                                 | Résultat   | Preuve                                                                                                        |
| --- | ----------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------- |
| C1  | 8 parcours acceptés, 9 refusés ; consigne « one journey per criterion » | réussi     | `domain.test.ts` « journeys the verifier sees played »                                                        |
| C2  | Capture « avant cette spec » juste avant la nouvelle                    | réussi     | `work.test.ts` : seconde vérification → `/ on desktop, before this spec`, puis `/ on desktop`, etc.           |
| C3  | Fusionnée remplace l'ancienne ; abandonnée efface                       | réussi     | `work.test.ts` : `specLooksClosed` fusion puis abandon                                                        |
| C4  | Consignes « Regression » et « aucun texte provisoire »                  | réussi     | `domain.test.ts`, `review.test.ts`                                                                            |
| C5  | Agent en attente de limite en dernier ; nommé, gardé                    | réussi     | `work.test.ts` « keeps the quota seen… » : `[other, waiting]` ; le nom donné n'est pas filtré (`proposeSpec`) |
| C6  | Essai réel sur essai-j2 (015 vérifiée avec ses captures « avant »)      | en attente | Codex à sa limite d'usage (reprise vers 05 h 34 UTC) ; 014 puis 015 tournent ensuite sur l'API 024e           |
| C7  | `pnpm check` et suite complète                                          | voir CI    | `pnpm check` 0 ; fichiers touchés 59/59 en local                                                              |

Confidentialité mise à jour (fr, en, date 2026-12-21) : les captures de pages du vérificateur sont
désormais gardées pour la spec suivante.
