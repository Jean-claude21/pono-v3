# 015 — rapport

Date : 2026-12-20. Le premier jet (six types écrits en dur dans le code) a été arrêté par l'auteur et
remplacé par l'option B qu'il a choisie : la méthode est une donnée (D-027). Essai réel : méthode
personnelle « Studio : maquette d'abord » enregistrée depuis le chat, projet `essai-015` créé avec
elle, première spec prévue construite par Claude Code dans le sandbox.

| #   | Critère             | Résultat   | Preuve                                                                                                          |
| --- | ------------------- | ---------- | --------------------------------------------------------------------------------------------------------------- |
| C1  | Schéma              | ✅ réussi  | `methods.test.ts` : ligne du YAML cassé, six questions, id, champ manquant, phase en double ; sections gardées  |
| C2  | Méthodes de base    | ✅ réussi  | `methods.test.ts` : six fichiers, aucun problème, cinq questions au plus                                        |
| C3  | Aucun type en dur   | ✅ réussi  | `methods.test.ts` lit le code des features : aucune question ni sortie de phase ; `scoping.ts` retiré           |
| C4  | Cadrage             | ✅ réussi  | `connector.test.ts` ; réel : liste des méthodes, puis questions, phases et exigences de « booking »             |
| C5  | Méthode personnelle | ✅ réussi  | `methods.test.ts` (vraie base : garde, remplace, refuse un id de base, rien gardé si faux, autre compte) ; réel |
| C6  | Création            | ✅ réussi  | `projects.test.ts` (fiche exacte, plan lisible « phase 1 of 3 », méthode copiée) ; réel : `proofs/real-run.md`  |
| C7  | Sans méthode        | ✅ réussi  | `projects.test.ts` : fiche courte et plan vide ; phases données sans méthode ; méthode inconnue → 404           |
| C8  | Reprise             | ✅ réussi  | `projects.test.ts` : `seed` en panne puis reprise, mêmes fichiers                                               |
| C9  | Agent               | ✅ réussi  | `plan.test.ts` ; réel : l'agent a repris `p1.1` (id `001`, `done`, sans doublon), maquette dans `maquettes/`    |
| C10 | PR                  | ✅ réussi  | `work.test.ts` : méthode cassée → problèmes dans la PR, PR partie ; réel : `project_files` « reads well »       |
| C11 | Essai réel          | ✅ réussi  | `proofs/real-run.md` : fiche, plan en phases et méthode justes dans le dépôt, `project_status` juste            |
| C12 | Confidentialité     | ✅ réussi  | `content.fr.ts`, `content.en.ts` : fiche de cadrage et « Tes méthodes », date du 2026-12-20                     |
| C13 | CI                  | voir la PR |                                                                                                                 |

Constat : la PR de l'agent annonce « HTTP 404 » pour l'aperçu, normal pour une maquette statique sans
serveur ; la relecture en captures de l'agent viendra en 018.
