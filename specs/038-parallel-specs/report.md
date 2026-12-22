# 038 — rapport

| #   | Critère                                                 | Résultat | Preuve                                                                    |
| --- | ------------------------------------------------------- | -------- | ------------------------------------------------------------------------- |
| C1  | Une indépendante démarre, une ordinaire attend          | réussi   | `specs.test.ts` ; réel : 020 démarre pendant que la 019 est à relire      |
| C2  | Jamais deux travaux en même temps                       | réussi   | `specs.test.ts`, `work.test.ts` ; réel : aucun chevauchement              |
| C3  | « Change » gardé, puis part avant la suivante           | réussi   | `specs.test.ts` ; réel : 04:04 puis 04:06                                 |
| C4  | CI rouge, vérification et bilan jamais perdus           | réussi   | `specs.test.ts` ; pas rejoué en réel pour la CI rouge                     |
| C5  | Conflit reconnu, intégré, nouveau « oui »               | réussi   | `app.test.ts`, `changes.test.ts`, `specs.test.ts` ; réel : trois conflits |
| C6  | Aperçu et vérification sur la bonne branche             | réussi   | `work.test.ts` ; réel : aperçu de la 019 après la 021                     |
| C7  | Trois à relire : Pono et la routine s'arrêtent          | réussi   | `specs.test.ts` ; pas rejoué en réel                                      |
| C8  | La routine n'ajoute qu'une indépendante                 | réussi   | `specs.test.ts`, `routine.test.ts` ; pas rejoué en réel                   |
| C9  | Console : quatre situations, fr et en, sans débordement | réussi   | vues à 0 px, `proofs/` ; Impeccable : aucun constat                       |
| C10 | Deux specs à relire ensemble, puis sur staging          | réussi   | `proofs/real-run.md` : trois specs                                        |

`pnpm check` : 0. Suite complète : 336 réussis, 1 ignoré. CI : voir la PR.

## Limites dites

- **Deux agents au même instant ne sont pas faits** : C8 du 17 décembre n'est couvert qu'en partie
  (D-051).
- Chaque spec écrit dans `.pono/plan.yaml` et `DECISIONS.md` : deux specs ouvertes se croisent presque
  toujours là, et l'agent travaille une minute de plus à chaque « oui ». À reprendre si cela pèse.
- Une spec arrêtée qui attend la parole de la personne retient toujours les suivantes.
