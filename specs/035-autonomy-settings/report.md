# 035 — rapport

| #   | Critère                                                     | Résultat | Preuve                                                                         |
| --- | ----------------------------------------------------------- | -------- | ------------------------------------------------------------------------------ |
| C1  | Défauts : identique à 037                                   | réussi   | `autonomy.test.ts`, `specs.test.ts` ; les tests de 037 passent sans changement |
| C2  | Trois niveaux, arrêt au bon endroit, jamais de fusion seule | réussi   | `specs.test.ts` ; réel : la PR attend le « oui »                               |
| C3  | La méthode resserre, n'élargit jamais                       | réussi   | `review.test.ts` ; l'agent de code n'a pas l'outil `autonomy`                  |
| C4  | Jours, minuit, changement d'heure, départ au début          | réussi   | `domain.test.ts` ; réel : lancée à 03:00:00 pour une plage à 03 h              |
| C5  | Hors plage, rien ne part seul ; la personne lance aussitôt  | réussi   | `specs.test.ts`                                                                |
| C6  | Budget atteint : rien ne part, raison dite                  | réussi   | `autonomy.test.ts`, `specs.test.ts`, `inbox.test.ts` ; pas rejoué en réel      |
| C7  | Secours refusé ou autorisé                                  | réussi   | `specs.test.ts` ; pas rejoué en réel                                           |
| C8  | Une minuterie, aucune interrogation répétée                 | réussi   | `specs.test.ts`, `alarm.test.ts`                                               |
| C9  | Chaque compte à part                                        | réussi   | `autonomy.test.ts` avec un rôle soumis à la RLS                                |
| C10 | Console et chat, fr et en, sans débordement, Impeccable     | réussi   | 32 vues à 0 px ; `proofs/` ; Impeccable : aucun constat                        |
| C11 | Essai réel dans une plage                                   | réussi   | `proofs/real-run.md` : la spec est partie seule et attend le « oui »           |
| C12 | Contrôles et suite                                          | réussi   | `pnpm check` 0 ; 310 réussis, 1 ignoré ; CI de la PR                           |

## Reste

- La spec de l'essai demandait un accord au milieu (maquettes d'abord) : elle est livrée incomplète.
  Une spec proposée par le bilan devrait tenir sans parole intermédiaire. À reprendre.
- Un changement d'heure peut supprimer l'heure de début : la plage s'ouvre alors à la première heure
  qu'elle contient encore.
