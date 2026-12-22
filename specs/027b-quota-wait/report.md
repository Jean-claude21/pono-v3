# 027b — rapport

| #   | Critère                                                       | Résultat | Preuve                                                                              |
| --- | ------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------- |
| C1  | Arrêtée par la limite : listée `limit`, avec sa date, ou sans | réussi   | `inbox.test.ts` C1, sur Postgres : 007 avec date, 009 sans                          |
| C2  | Un e-mail, une fois, fr puis en, avec la date                 | réussi   | `inbox.test.ts` : envoyé puis sauté ; texte « à partir du 21 décembre à 05:34 UTC » |
| C3  | Travail en cours ou en vérification absent                    | réussi   | `inbox.test.ts` C1 : 005 et 008 absentes                                            |
| C4  | Bureau et téléphone, fr et en, sans débordement               | réussi   | 8 vues sans débordement ; `proofs/`                                                 |
| C5  | Contrôles, tests, décision                                    | réussi   | `pnpm check` 0 ; 279 tests réussis, 1 ignoré ; CI de la PR                          |

Les deux lignes « Limite atteinte » des captures sont ajoutées par un relais local (l'agent venait
d'être relancé) ; les autres lignes sont réelles. L'e-mail de type `limit` n'a pas été envoyé en
réel. Le déclencheur réel de 027, lui, a servi : le verdict de la spec 014 d'essai-j2 a envoyé
l'e-mail « à relire » le 22 décembre à 01 h 11 UTC, sans erreur.
