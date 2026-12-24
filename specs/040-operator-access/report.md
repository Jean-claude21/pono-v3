# 040 — rapport

| #   | Critère                                        | Résultat | Preuve                                                                     |
| --- | ---------------------------------------------- | -------- | -------------------------------------------------------------------------- |
| C1  | Rien sans demande ; ce projet et lui seul avec | réussi   | `help.test.ts` ; `real-run.md`                                             |
| C2  | Une autre personne n'y gagne rien              | réussi   | `help.test.ts`                                                             |
| C3  | Fin à l'heure dite, ou tout de suite           | réussi   | `help.test.ts` (heure avancée dans la base) ; `real-run.md`                |
| C4  | Rien à écrire, sauf la réponse                 | réussi   | `help.test.ts`                                                             |
| C5  | Rien de caché n'apparaît ; jeton masqué        | réussi   | `help.test.ts`, dont un jeton coupé en deux par le fil                     |
| C6  | Chaque ouverture notée et montrée              | réussi   | `help.test.ts` ; `looks-fr-390.webp`                                       |
| C7  | E-mails, et tout marche sans eux               | réussi   | `help.test.ts` ; `real-run.md` (remis)                                     |
| C8  | RLS, copie, suppression, pages légales         | réussi   | `help.test.ts`, `privacy.test.ts` ; pages fr et en                         |
| C9  | Console et chat, clavier, débordement          | réussi   | 10 états, 4 largeurs, 2 langues : 0 débordement ; Impeccable sans remarque |
| C10 | Essai réel                                     | réussi   | `real-run.md`                                                              |
| C11 | Contrôles, tests, CI                           | réussi   | suite verte ; CI : voir la PR                                              |

## Dit franchement

- L'accord vaut pour la **console**. La personne qui tient les serveurs peut toujours y lire la base, comme chez tout
  hébergeur ; les pages légales le disent.
- Le nettoyage du fil reconnaît les formes connues : clés nommées, jetons, adresses, longs codes. Un mot de passe
  ordinaire écrit dans une phrase ne se reconnaît pas. Pono ne donne pas ces valeurs à l'agent hors de ses variables.
- Les captures ouvertes sont notées une fois par heure, pas une par une. Les pages le sont à chaque ouverture.
- Demander de l'aide depuis le chat dit ce qui sera vu ; c'est à l'assistant de le répéter avant d'ouvrir.
- Rien ne supprime la dernière demande, sauf la suivante ou l'effacement du projet.
