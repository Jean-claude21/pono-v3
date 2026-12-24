# 042 — rapport

| #   | Critère                                            | Résultat  | Preuve                                                                     |
| --- | -------------------------------------------------- | --------- | -------------------------------------------------------------------------- |
| C1  | Écrite dans la console et le chat, relue en phrase | réussi    | `real-run.md` ; `domain.test.ts`, `connector/loops.test.ts`                |
| C2  | Trois réponses                                     | réussi    | `real-run.md` ; `loops.test.ts`                                            |
| C3  | Juste aux limites ; se tait et le dit              | réussi    | `domain.test.ts`, `loops.test.ts`                                          |
| C4  | Signaler ; proposer avec les chiffres              | réussi    | `real-run.md` ; e-mail : `inbox.test.ts`, et envoi noté en vrai            |
| C5  | Construire dans une plage et le budget             | en partie | `specs.test.ts` ; aucun agent réel, voir plus bas                          |
| C6  | Parle une fois, reparle au bon moment              | réussi    | `loops.test.ts` sur Postgres                                               |
| C7  | Une lecture par jour, groupée ; rattrapage         | réussi    | `loops.test.ts` ; rattrapage en vrai                                       |
| C8  | Nouvelle mesure sans changer le code               | réussi    | `loops.test.ts` : une mesure inconnue du code se surveille                 |
| C9  | Pause, modification, retrait ; isolation           | réussi    | `loops.test.ts`, avec le rôle restreint ; pause en vrai                    |
| C10 | Copie, suppression, confidentialité                | réussi    | `privacy.test.ts` ; pages légales fr et en                                 |
| C11 | Écrans, clavier, débordement                       | réussi    | 10 états, 4 largeurs, 2 langues : 0 débordement ; Impeccable sans remarque |
| C12 | Un vrai chiffre déclenche une vraie spec           | réussi    | `real-run.md`                                                              |
| C13 | Contrôles, tests, CI                               | réussi    | suite verte ; CI : voir la PR                                              |

## Dit franchement

- **Aucun agent réel n'a construit la spec d'une boucle.** Le tunnel de développement a atteint sa limite mensuelle. À
  refaire dès qu'il répond, avec la demande d'une mesure (041b).
- La lecture à l'heure prévue est prouvée par les tests ; en vrai, seul le rattrapage au démarrage l'a été.
- Une lecture par jour : un site qui se vide à midi se voit le lendemain. Les pannes ont leur propre surveillance (028).
- « Baisse de plus de 20 % » demande deux périodes entières de mesure : deux semaines pour 7 jours, deux mois pour 30.
- Lire les chiffres réveille la base de l'application une fois par jour, seulement si une boucle est active.
- Pono ne comprend pas une phrase libre dans la console : elle se remplit mot par mot. Dans le chat, l'assistant traduit.

## Trouvé en route

- En thème sombre, le texte tapé dans les zones de texte était noir sur noir, partout dans la console. Corrigé.
- Au téléphone, un long nom de chiffre élargissait la phrase à trous hors de l'écran. Corrigé.
