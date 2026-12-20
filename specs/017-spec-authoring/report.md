# 017 — rapport

Date : 2026-12-20. Essai réel sur `essai-c9` : `proofs/real-run.md`. Suite complète : 187 réussis,
1 ignoré ; `pnpm check` vert.

| #   | Critère             | Résultat  | Preuve                                                                                                                      |
| --- | ------------------- | --------- | --------------------------------------------------------------------------------------------------------------------------- |
| C1  | Section de méthode  | ✅ réussi | `methods.test.ts` : bornes à l'envers et plus de 12 règles dites en une phrase                                              |
| C2  | Méthodes de base    | ✅ réussi | `methods.test.ts` : les six méthodes ont leur section `spec`, sans problème ; règles dans les YAML seuls                    |
| C3  | Écarts              | ✅ réussi | `specGaps` testé (une phrase par écart, rien refusé) ; en réel aucun projet d'essai n'a de règles (voir `real-run.md`)      |
| C4  | Tâches              | ✅ réussi | `specs.test.ts` (vraie base) : gardées et transmises ; API, console (captures 04, 05), chat (01 à 03)                       |
| C5  | Chat, avant le code | ✅ réussi | `connector.test.ts` : écran `progress` de la spec proposée, sans étapes d'une autre spec ; captures 01 à 03                 |
| C6  | Console             | ✅ réussi | captures 04 à 06 : critères et tâches ; « Valider » existait déjà (009)                                                     |
| C7  | Agent               | ✅ réussi | réel : `spec.md` et `tasks.md` écrits et cochés ; consigne durcie après le constat de la tâche téléphone                    |
| C8  | PR                  | ✅ réussi | réel : « tasks ticked: 3 of 3 » dans la PR #2 ; console « Tâches cochées : 3 sur 4 » (capture 06)                           |
| C9  | Limite d'usage      | ✅ réussi | `specs.test.ts` : `quota.until` et `resetsAt` ; note dans la console, le chat et la feuille de route ; non atteinte en réel |
| C10 | Textes              | ✅ réussi | `check:strings` vert ; messages `screen_*`, `spec_gate_quota*`, `spec_tasks`, `work_facts_tasks` fr et en                   |
| C11 | Essai réel          | ✅ réussi | `proofs/real-run.md` : proposée, validée, PR #2 avec `spec.md`, `tasks.md`, CI verte, puis staging                          |
| C12 | CI                  | voir PR   | job `check` de la PR de la 017                                                                                              |

Constats corrigés pendant l'essai : l'écran du chat montrait les étapes d'une autre spec ;
l'agent cochait une tâche non vérifiée ; « all 1 phases are finished » devenu « its one phase is
finished ».
