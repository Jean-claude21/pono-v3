# 038e — rapport

| #   | Critère                                                 | Résultat | Preuve                                                                                                           |
| --- | ------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------- |
| C1  | Listées par famille, deux langues, lues en entier       | réussi   | `library.test.ts`, `skills.test.ts`, `pono-fr-1366.webp`                                                         |
| C2  | La méthode propose, la personne choisit, le choix tient | réussi   | `library.test.ts` ; case gardée après rechargement : `real-run.md`                                               |
| C3  | Une skill de sécurité ne se coupe pas                   | réussi   | API : `library.test.ts` ; chat : `real-run.md` ; console : aucune case                                           |
| C4  | L'agent reçoit exactement les actives                   | réussi   | `library.test.ts` ; dossiers listés par l'agent lui-même : `real-run.md`                                         |
| C5  | Cinq façons d'ajouter, lue avant d'être gardée          | réussi   | toutes dans `library.test.ts` ; GitHub, dossier et annuaire en réel ; zip valide et écriture : tests seulement   |
| C6  | Refus avec la raison, fichiers non texte nommés         | réussi   | `library.test.ts`, `real-run.md`                                                                                 |
| C7  | Une skill n'appartient qu'à son compte                  | réussi   | `library.test.ts` : 404 pour un autre compte                                                                     |
| C8  | Modifier, retirer, coupée partout                       | réussi   | `library.test.ts`, `real-run.md`                                                                                 |
| C9  | Le chat liste, active et coupe                          | réussi   | liste, activation et refus de couper la sécurité en réel ; coupure d'une autre : même fonction, testée par l'API |
| C10 | Aucun outil de la v2 nommé                              | réussi   | `skills.test.ts`                                                                                                 |
| C11 | Clavier, aucun débordement                              | réussi   | 5 écrans, 4 largeurs, 2 langues : 40 mesures, 0 défaut ; anneau de focus visible à la touche Tab                 |
| C12 | Une skill de l'annuaire lue par un vrai agent           | réussi   | `real-run.md`                                                                                                    |
| C13 | Contrôles, tests, Impeccable, CI, données               | réussi   | 374 tests ; Impeccable sans constat ; CI : PR                                                                    |

## Dit franchement

- Dans la suite complète, un test de navigateur sans rapport a dépassé 60 s une fois, sous charge. Seul, il
  passe en 16 s.
- Défaut ancien corrigé : l'en-tête de la skill Impeccable était illisible en YAML depuis la 018. Un agent la
  lisait par son chemin, mais ne la trouvait pas dans son propre dossier de skills.
- Un projet existant garde la liste de sa méthode : les nouvelles skills s'y activent à la main.
