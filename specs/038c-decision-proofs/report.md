# 038c — rapport

| #   | Critère                                    | Résultat | Preuve                                                                               |
| --- | ------------------------------------------ | -------- | ------------------------------------------------------------------------------------ |
| C1  | Images numérotées, numéros lus             | réussi   | `domain.test.ts` : faux numéros, doublons et cinquième ignorés                       |
| C2  | Seules les images citées sont gardées      | réussi   | `work.test.ts` : 3 gardées sur 7                                                     |
| C3  | Remplacées, puis effacées à l'abandon      | réussi   | `work.test.ts`                                                                       |
| C4  | Lisibles par leur compte seulement         | réussi   | `work.test.ts` : 401 sans session, 404 pour un autre compte                          |
| C5  | Copie des données et effacement            | réussi   | table déclarée dans `privacy`, contrôlée avec le schéma ; suppression liée au compte |
| C6  | Images par critère, échec ouvert           | réussi   | `proofs/failed-fr-desktop.webp`, `shownWith.test.ts`                                 |
| C7  | Sans image, c'est dit ; ancien avis intact | réussi   | `proofs/passed-en-desktop.webp` ; essai-023 001 (avis du 20 décembre)                |
| C8  | Clavier, aucun débordement                 | réussi   | 3 pages, 4 largeurs, 2 langues : 0 défaut                                            |
| C9  | Le chat montre l'image de l'échec          | réussi   | `proofs/chat-fr.webp` ; deux images dans la réponse sans écran                       |
| C10 | Image du projet et résumé inchangés        | réussi   | table séparée ; aucune ligne dans `captures`                                         |
| C11 | Vrai vérificateur                          | réussi   | `proofs/real-run.md`                                                                 |
| C12 | Contrôles, tests, Impeccable, CI           | réussi   | suite complète, Impeccable sans constat ; CI : PR                                    |

## Ajouté en route

- L'appareil photo ne laisse plus passer l'adresse de l'aperçu (`packages/adapters/browser`), testé dans
  un vrai navigateur quand `PONO_BROWSER_PATH` est donné.

## Limites dites

- Le test avec un vrai navigateur ne tourne pas dans la CI : elle n'en a pas.
- Une régression « avant et après » côte à côte est testée sur des données, pas vue dans un essai réel.
