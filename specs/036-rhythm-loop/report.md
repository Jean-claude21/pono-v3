# 036 — rapport

| #   | Critère                                                      | Résultat | Preuve                                                           |
| --- | ------------------------------------------------------------ | -------- | ---------------------------------------------------------------- |
| C1  | Texte à coller, sans heure conseillée ; situation par projet | réussi   | `routine.test.ts`, `connector.test.ts` ; réel : passage de 03:15 |
| C2  | Spec prête suivante                                          | réussi   | `roadmap.test.ts` ; réel : 019, première à faire du plan         |
| C3  | Niveau, plages et budget suivis ; jamais un « oui »          | réussi   | `specs.test.ts` ; réel : aucune décision notée avant 03:25       |
| C4  | Une spec en cours : la routine n'ajoute rien                 | réussi   | `specs.test.ts`, `routine.test.ts`                               |
| C5  | Éteint par défaut ; jours, heure, fuseau                     | réussi   | tests de `inbox` ; réel : 04:00:00                               |
| C6  | Un seul e-mail par moment ; rien de nouveau, rien d'envoyé   | réussi   | tests de `inbox` ; réel : un message distribué                   |
| C7  | Captures dans l'e-mail et le chat ; ni adresse ni jeton      | réussi   | tests de `inbox` et du connecteur                                |
| C8  | Chaque compte à part                                         | réussi   | tests de `inbox` avec un rôle soumis à la RLS                    |
| C9  | Une seule minuterie ; `/health` sans base                    | réussi   | `alarm.test.ts`                                                  |
| C10 | fr et en, bureau et téléphone ; Impeccable                   | réussi   | 13 vues à 0 px, `proofs/` ; Impeccable : aucun constat           |
| C11 | Essai réel                                                   | réussi   | `proofs/real-run.md`                                             |
| C12 | Contrôles et suite                                           | réussi   | `pnpm check` 0 ; 324 réussis, 1 ignoré ; CI de la PR 85 verte    |

## Limites dites

- Pono ne distingue pas une tâche programmée d'un chat : ne pas dire « oui » pendant une routine est une
  consigne. Ce qui limite vraiment : une spec à la fois, le niveau, les plages et le budget.
- Une spec à relire arrêtait toute la file, donc une plage n'en livrait qu'une : repris dans 038.
- Le vérificateur est resté incertain sur la 019, à cause du format des parcours : corrigé dans 038.
