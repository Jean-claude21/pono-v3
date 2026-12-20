# 014 — rapport

Date : 2026-12-20. Essai réel : projet `essai-014` (carnet de recettes), créé par Pono, spec 001
lancée par `request_change` comme le ferait un assistant, construite par Claude Code dans le sandbox.

| #   | Critère             | Résultat   | Preuve                                                                                                     |
| --- | ------------------- | ---------- | ---------------------------------------------------------------------------------------------------------- |
| C1  | Fichiers de départ  | ✅ réussi  | `domain.test.ts` ; `essai-014` créé avec les cinq fichiers (`project_files`, `proofs/real-run.md`)         |
| C2  | Format du plan      | ✅ réussi  | `plan.test.ts` : le plan de Pono-v3 se lit sans problème ; schéma `PlanFile` dans `@pono/contracts`        |
| C3  | Contrôles           | ✅ réussi  | `plan.test.ts` : ligne du YAML cassé, champ manquant, état inconnu, version, identifiants en double        |
| C4  | Phase n sur m       | ✅ réussi  | `plan.test.ts` ; réel : « phase 1 of 1, « Carnet de base » — 1/2 specs done »                              |
| C5  | Lecture             | ✅ réussi  | `work.test.ts` (vraie copie Git, `staging`) ; réel : lu sur `staging` après le « oui »                     |
| C6  | Chat : état         | ✅ réussi  | `proofs/real-run.md` : phase, prochaine spec, dernière décision                                            |
| C7  | Chat : fichiers     | ✅ réussi  | `proofs/real-run.md` : un fichier ou les cinq ; liste des outils mise à jour dans `connector.test.ts`      |
| C8  | Consigne de l'agent | ✅ réussi  | `plan.test.ts` (`AGENT_NOTE`) ; réel : l'agent a d'abord lu brief, plan, décisions et leçons               |
| C9  | Contrôle à la PR    | ✅ réussi  | `work.test.ts` : plan cassé → PR partie avec le problème ; réel : « .pono/plan.yaml reads well. Plan: … »  |
| C10 | Essai réel          | ✅ réussi  | PR #1 d'`essai-014` : code, plan (phase + 001 done + 002 todo), D-001, une leçon ; chat juste après fusion |
| C11 | CI                  | voir la PR |                                                                                                            |

Constats :

- L'agent a suivi la méthode sans autre consigne que `AGENT_NOTE` et `AGENTS.md` : il a écrit la
  phase demandée, marqué sa spec `done`, ajouté la suivante en `todo`, et justifié son choix technique
  dans `DECISIONS.md`.
- Le titre d'une spec reste la première ligne de la demande, coupée : « Première version du carnet :
  une page d'accueil qui liste les recettes… ». Le nom écrit par l'agent dans le plan est plus court ;
  à rapprocher en 017 (spec écrite et montrée avant le code).
