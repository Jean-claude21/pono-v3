# 041b — rapport

| #   | Critère                                                  | Résultat  | Preuve                                                                                    |
| --- | -------------------------------------------------------- | --------- | ----------------------------------------------------------------------------------------- |
| C1  | Une mesure déclarée se montre partout                    | réussi    | `measures.test.ts` ; `real-run.md`                                                        |
| C2  | Sans laissez-passer, rien n'est dit ni lu                | réussi    | `figures.test.ts` de l'application ; 401 en ligne                                         |
| C3  | Laissez-passer ni gardé, ni au sandbox, ni en test       | réussi    | `measures.test.ts` ; 404 sur la version de test ; absent du journal                       |
| C4  | Réponse hors contrat refusée et dite                     | réussi    | `measures.test.ts`                                                                        |
| C5  | Une mesure qui échoue est inconnue, seule                | réussi    | `figures.test.ts` de l'application                                                        |
| C6  | Une heure ; nouvelle mise en ligne lue aussitôt          | réussi    | `measures.test.ts` ; exception voulue : relire tant que tout est à zéro ou après un échec |
| C7  | « Comptes » et « paiements » justes sur une vraie base   | réussi    | `accounts.test.ts`, `payments.test.ts` sur Postgres ; inscriptions en vrai                |
| C8  | « Que veux-tu compter ? » lance une spec                 | en partie | la spec est créée au clavier ; l'agent n'a pas pu travailler, voir plus bas               |
| C9  | L'adresse en ligne seulement, publique, sans redirection | réussi    | `measures.test.ts` ; `publicFetch` (038d)                                                 |
| C10 | Console et chat, clavier, débordement                    | réussi    | 9 états, 4 largeurs, 2 langues : 0 débordement ; Impeccable sans remarque                 |
| C11 | Essai réel, mêmes chiffres partout                       | réussi    | `real-run.md`                                                                             |
| C12 | Contrôles, tests, CI, pages légales                      | réussi    | suite verte ; CI : voir la PR                                                             |

## Dit franchement

- **Aucun agent réel n'a encore écrit une mesure demandée.** Le tunnel de développement a atteint sa limite mensuelle, et
  un agent a besoin de l'adresse publique de Pono pour travailler. À refaire dès que le tunnel répond.
- « Commandes payées » et « argent encaissé » sont prouvés sur une vraie base, pas avec de vrais paiements en ligne.
- Pono refuse les listes et les textes longs. Il ne peut pas deviner qu'un nom de mesure court désigne une personne.
- Un compte supprimé ne compte plus dans les inscriptions : le chiffre d'une période passée peut baisser.
- Regarder les chiffres réveille la base de l'application, une fois par heure au plus.
- Une application faite avec une autre technique doit donner la même réponse à la même adresse ; non essayé.

## Trouvé en route

- Sur téléphone, un montant long poussait la dernière colonne hors de l'écran : la devise passe maintenant dessous.
