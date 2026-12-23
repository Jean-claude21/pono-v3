# 026 — rapport

| #   | Critère                                      | Résultat | Preuve                                                                   |
| --- | -------------------------------------------- | -------- | ------------------------------------------------------------------------ |
| C1  | `main` reçoit ce qui est en test             | réussi   | `real-run.md` : 44 s, 33 s                                               |
| C2  | Pas prêt : refusé avec la raison             | réussi   | contrôles en cours en réel ; le reste dans `releases.test.ts`            |
| C3  | Clé de production manquante dite             | réussi   | `releases.test.ts`, `pending-en-1920.webp` ; pas fait en réel            |
| C4  | Migration qui efface : dite, avec le fichier | réussi   | `real-run.md`, `go-live-warning-fr-1366.webp`                            |
| C5  | Copie avant la fusion, sinon rien            | réussi   | copie faite en réel ; échec de copie dans `releases.test.ts`             |
| C6  | Base et secrets de production seulement      | réussi   | `releases.test.ts` ; en réel, les lignes de production absentes du test  |
| C7  | Revenir sans reconstruire, base intacte      | réussi   | `real-run.md` : 13 s                                                     |
| C8  | Base remise, même adresse, état gardé        | réussi   | `real-run.md` : 3,4 s ; état gardé vu dans la sonde du même jour         |
| C9  | Échec de construction                        | réussi   | `releases.test.ts` ; pas provoqué en réel en production (fait en 025)    |
| C10 | Reprise sans doublon                         | réussi   | `releases.test.ts`, `app.test.ts`                                        |
| C11 | Seule la personne met en ligne               | réussi   | `releases.test.ts` ; aucun appel dans l'autonomie ni les bilans          |
| C12 | Chat                                         | réussi   | lecture, refus et retour en réel ; mise en ligne par la console          |
| C13 | Retirer et effacer                           | réussi   | `real-run.md`                                                            |
| C14 | Accord de traitement en deux langues         | réussi   | `/legal/processing`, `processing-fr-1366.webp`                           |
| C15 | Clavier, aucun débordement                   | réussi   | 9 états, 4 largeurs, 2 langues : 0 défaut ; gestes au clavier            |
| C16 | Essai réel                                   | réussi   | `real-run.md`                                                            |
| C17 | Contrôles, tests, Impeccable, CI             | réussi   | suite verte ; Impeccable sans constat ; confidentialité à jour ; CI : PR |

## Dit franchement

- La base ne revient qu'à **une** version : l'offre actuelle de Neon garde un seul instantané par projet.
- Ce que les visiteurs écrivent pendant la mise en ligne, après la copie, part aussi si la base est remise.
- Entre le retour du code et la remise de la base, une version qui a besoin de l'ancienne base ne marche pas.
  Pono le dit avant et après le geste ; il ne remet jamais la base seul.
- Le retour chez Coolify est testé avec de fausses réponses, pas en réel : le réseau du serveur est trop lent
  (`025`, C16).
- L'accord de traitement est écrit à partir des faits du produit. Un juriste ne l'a pas relu.
