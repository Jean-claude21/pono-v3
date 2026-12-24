# 045 — rapport

| #   | Critère                                            | Résultat                     | Preuve                                                                              |
| --- | -------------------------------------------------- | ---------------------------- | ----------------------------------------------------------------------------------- |
| C1  | Un compte à deux catégories, relié une fois        | réussi, sur un outil d'essai | `tools.test.ts`, sur Postgres                                                       |
| C2  | Quitter l'une ne touche pas l'autre                | réussi                       | même test                                                                           |
| C3  | Un seul code, effets inchangés                     | réussi                       | tests des adaptateurs et de `tools.test.ts` ; e-mails essayés en vrai               |
| C4  | Un échec à mi-chemin ne laisse rien                | réussi                       | `tools.test.ts` : la clé faite est retirée, le choix et les valeurs d'avant restent |
| C5  | Les comptes existants sont repris                  | réussi                       | test de la migration avec deux « Client » ; trois vrais comptes repris en local     |
| C6  | Le chat choisit, quitte, donne les lieux           | réussi                       | `connector.test.ts` ; essai réel                                                    |
| C7  | Aucune clé dans une réponse, un journal ou le chat | réussi                       | `tools.test.ts`, `connector.test.ts`                                                |
| C8  | Console inchangée                                  | réussi                       | captures ; retrait fait au clavier ; 0 débordement à 1920 et 390                    |
| C9  | Essai réel, console et chat                        | réussi                       | voir plus bas                                                                       |
| C10 | Contrôles, tests, CI                               | réussi                       | suite verte ; CI : voir la PR                                                       |

## Essai réel (24 décembre 2026, essai-042)

| Geste                                                   | Résultat                                                                          |
| ------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Dans le chat : « quels comptes pour les e-mails ? »     | le compte relié et son domaine                                                    |
| Choisir avec une adresse d'un autre domaine             | refusé, avec la raison                                                            |
| Choisir avec une adresse du domaine                     | une clé qui ne sait qu'envoyer, `MAIL_API_KEY` et `MAIL_FROM` en test et en ligne |
| Dans la console : « Arrêter »                           | les quatre valeurs retirées, la clé retirée chez le service                       |
| Dans le chat : quitter l'hébergement d'un site en ligne | refusé, avec la raison                                                            |

## Dit franchement

- Aucun outil réel ne remplit encore deux catégories : le premier viendra avec les specs suivantes.
- Erreurs et audience passent par le nouveau déroulement avec leurs tests, sans nouvel essai sur un vrai compte.
- Le premier essai de la suite a montré que l'export des données personnelles lisait encore l'ancienne colonne : corrigé.
- Une base prête à recevoir une catégorie ne donne pas l'outil : il faut toujours écrire son adaptateur, ou passer par la 048.
