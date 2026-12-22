# 033 — rapport

| #   | Critère                                                                          | Résultat | Preuve                                                                                                                        |
| --- | -------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------- |
| C1  | Le plan dit l'état de chaque projet et l'hébergement à reprendre                 | réussi   | `v2.test.ts` (plan, lignes) ; essai réel : 8 projets « à importer », 2 hébergements signalés                                  |
| C2  | La lecture de la v2 refuse toute écriture                                        | réussi   | `v2.test.ts` : une vue qui écrit en étant lue fait échouer `readV2` (« read-only transaction »), rien n'est écrit             |
| C3  | `--apply` : seulement les dépôts nommés et « à importer », par la route d'import | réussi   | `v2.test.ts` : `chosen` ; import reçu par la route avec origine et session vivante, session effacée après                     |
| C4  | Aucun secret ni adresse dans la sortie                                           | réussi   | `proofs/real-run.md` : logins, noms et dépôts seulement                                                                       |
| C5  | Essai à blanc réel : rien modifié                                                | réussi   | `proofs/real-run.md` : v3 13/18/4 avant et après ; v2 lue en transaction lecture seule                                        |
| C6  | `pnpm check` et suite complète                                                   | réussi   | `pnpm check` 0 ; suite 277 réussis + 2 dépassements de 60 s sous charge (`work.test.ts`), le fichier seul 21/21 ; CI de la PR |

Non migré, et dit dans la spec : agents reliés, clés et variables (scellés avec la clé de la v2,
que la v3 ne lit jamais), journal et mesures de la v2.
