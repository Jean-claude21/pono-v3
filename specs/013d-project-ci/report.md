# 013d — rapport

Date : 2026-12-20.

| #   | Critère                  | Résultat  | Preuve                                                                                                                                                                                      |
| --- | ------------------------ | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Étape `ci`               | ✅ réussi | `domain.test.ts` (ordre), `projects.test.ts` (vraie base, `ci` = `installed`), fiche d'`essai-013d`                                                                                         |
| C2  | Fichier générique        | ✅ réussi | `proofs/workflow-local-run.json` : dépôt vide vert, scripts npm lancés, test en échec → sortie 3                                                                                            |
| C3  | Script de test vide      | ✅ réussi | même preuve : « Default test script: skipped. »                                                                                                                                             |
| C4  | Droit absent             | ✅ réussi | `repositories.test.ts` (403 → `unavailable`) et essai réel C8                                                                                                                               |
| C5  | Reprise                  | ✅ réussi | `repositories.test.ts` : fichier identique → aucune écriture ; différent → remis avec son `sha`                                                                                             |
| C6  | Console                  | ✅ réussi | `proofs/01` à `04` (fr, en, bureau, téléphone)                                                                                                                                              |
| C7  | Agent inchangé           | ✅ réussi | `app.ts` inchangé (contenu et PR seulement) ; tests de la règle `workflows` verts                                                                                                           |
| C8  | Essai réel, droit absent | ✅ réussi | `essai-013d` créé par Pono : prêt, `ci` = `unavailable`, création allée au bout                                                                                                             |
| C9  | Essai réel, droit donné  | ✅ réussi | 2026-12-20 : droit « Workflows » donné par l’auteur ; projet réel essai-c9 : étape ci « installed », job checks vert sur la PR #1 de l’agent (8 s) et sur les poussées vers main et staging |
| C10 | CI de Pono               | ✅ réussi | PR #35, job `check` vert en 2 min 2 s                                                                                                                                                       |

Fait vu pendant l'essai : la protection des branches répond maintenant `protected` sur le compte de
l'auteur (elle répondait `unavailable` en E8).
