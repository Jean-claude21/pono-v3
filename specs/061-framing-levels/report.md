# Rapport

Essai du 27 décembre 2026, en local : vrai Postgres, vrai Chromium, et un vrai dépôt GitHub d'essai aux branches protégées.

| #   | Résultat | Preuve                                                                                                          |
| --- | -------- | --------------------------------------------------------------------------------------------------------------- |
| C1  | réussi   | `methods.test.ts` : les six méthodes, trois niveaux, un usage et une limite chacun                              |
| C2  | réussi   | même test : une phase, puis celles de la méthode, puis d'autres                                                 |
| C3  | réussi   | même test : méthode sans `levels`, niveau inconnu, phase en double                                              |
| C4  | réussi   | `framing.test.ts` : la question vient avant les autres, le conseil, « go on »                                   |
| C5  | réussi   | `projects.test.ts` : 1 phase pour un essai, 6 pour un produit complet, celles de la personne sinon              |
| C6  | réussi   | dépôt réel au plan vide : spec acceptée, phrase donnée ; `card-without-plan-fr.png`                             |
| C7  | réussi   | dépôt réel : brief, méthode et phases sur `staging` protégée ; `framing.test.ts` : commentaires et états gardés |
| C8  | réussi   | dépôt réel : essai puis lancement, trois phases ajoutées ; la même demande n'écrit aucun commit                 |
| C9  | réussi   | `framing.test.ts` : refus `plan_unreadable`, aucun commit                                                       |
| C10 | réussi   | ordinateur, tablette et téléphone, flèches du clavier, français et anglais ; `new-project-*.png`                |
| C11 | réussi   | `framing.test.ts` : `not_found`, aucun commit                                                                   |

## Trouvé en ligne, corrigé ici

« Aucun assistant relié » s'affichait alors que ChatGPT l'était : le nom d'un assistant est dans une table fermée à tous les comptes, et la
jointure ne rendait rien. En local, le compte de base des tests ignore cette isolation. Le test lit maintenant la liste avec un compte qui y
obéit. Aucune autre requête n'a ce défaut parmi celles écrites directement dans `withAccount`.

## Pas prouvé

- La façon dont ChatGPT ou Claude pose la question : elle dépend de l'assistant, à qui Pono donne la consigne. À essayer en ligne.
- Une spec déjà ouverte qui a changé le plan de son côté : le mécanisme de conflit existe déjà, il n'a pas été rejoué ici.
