# 013d — rapport

Date : 2026-12-20.

| #   | Critère                  | Résultat     | Preuve                                                                                              |
| --- | ------------------------ | ------------ | --------------------------------------------------------------------------------------------------- |
| C1  | Étape `ci`               | ✅ réussi    | `domain.test.ts` (ordre), `projects.test.ts` (vraie base, `ci` = `installed`), fiche d'`essai-013d` |
| C2  | Fichier générique        | ✅ réussi    | `proofs/workflow-local-run.json` : dépôt vide vert, scripts npm lancés, test en échec → sortie 3    |
| C3  | Script de test vide      | ✅ réussi    | même preuve : « Default test script: skipped. »                                                     |
| C4  | Droit absent             | ✅ réussi    | `repositories.test.ts` (403 → `unavailable`) et essai réel C8                                       |
| C5  | Reprise                  | ✅ réussi    | `repositories.test.ts` : fichier identique → aucune écriture ; différent → remis avec son `sha`     |
| C6  | Console                  | ✅ réussi    | `proofs/01` à `04` (fr, en, bureau, téléphone)                                                      |
| C7  | Agent inchangé           | ✅ réussi    | `app.ts` inchangé (contenu et PR seulement) ; tests de la règle `workflows` verts                   |
| C8  | Essai réel, droit absent | ✅ réussi    | `essai-013d` créé par Pono : prêt, `ci` = `unavailable`, création allée au bout                     |
| C9  | Essai réel, droit donné  | ⏸ en attente | droits de l'application lus le 2026-12-20 : pas de `workflows` ; l'auteur doit l'ajouter            |
| C10 | CI de Pono               | voir la PR   |                                                                                                     |

Fait vu pendant l'essai : la protection des branches répond maintenant `protected` sur le compte de
l'auteur (elle répondait `unavailable` en E8).
