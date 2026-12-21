# 024c — rapport

| #   | Critère                                                                    | Résultat | Preuve                                                                                                      |
| --- | -------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------- |
| C1  | Fichier des parcours vérifié ; un fichier faux ignoré et dit, sans bloquer | réussi   | `domain.test.ts` « journeys » ; problèmes notés au journal (`journeyProblems`)                              |
| C2  | L'agent sait écrire ses parcours                                           | réussi   | essai-j2 spec 004 : Codex a écrit 3 parcours sans qu'on le lui demande dans la spec                         |
| C3  | Pono joue les étapes et ajoute leurs captures                              | réussi   | `work.test.ts` (caméra d'essai) ; essai : `work.verify_started` = 15 captures, 3 parcours                   |
| C4  | Une étape qui échoue donne « failed at step n » et arrête ce parcours      | réussi   | `work.test.ts` : parcours « Broken »                                                                        |
| C5  | Essai réel : les critères d'action jugés « réussi »                        | réussi   | spec 004 : 2 réussis (inscription → rôle Client ; le gérant nomme une mécanicienne), 2 incertains, 0 échoué |
| C6  | CI verte                                                                   | réussi   | PR #66                                                                                                      |

## Avant / après (essai-j2)

| Spec                     | Parcours | Réussis | Incertains |
| ------------------------ | -------- | ------- | ---------- |
| 002 Inscription (avant)  | non      | 1 / 5   | 4          |
| 003 Mot de passe (avant) | non      | 0 / 6   | 6          |
| 004 Rôles (avec 024c)    | 3        | 2 / 4   | 2          |

## Constat corrigé en route

Le bilan de la spec 003 n'a pas eu lieu : le sandbox s'était endormi et le bilan abandonnait en
silence. Vérificateur, juge et bilan réveillent maintenant le sandbox comme un travail ; test « le
bilan après mise en veille ». Le bilan de la spec 004 a démarré.
