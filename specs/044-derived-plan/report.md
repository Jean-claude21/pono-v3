# 044 — rapport

| #   | Critère                                                            | Résultat | Preuve                                                                    |
| --- | ------------------------------------------------------------------ | -------- | ------------------------------------------------------------------------- |
| M1  | Projet neuf, en test, en ligne : le schéma de leurs faits          | réussi   | `domain.test.ts`, `map.test.ts` sur Postgres                              |
| M2  | Un outil ou un service nouveau apparaît sans changer le code       | réussi   | `domain.test.ts` : une catégorie inconnue, deux services                  |
| M3  | Pas encore en service, puis en service à la mise en ligne suivante | réussi   | `domain.test.ts`, `map.test.ts`                                           |
| M4  | Compte à vérifier, boucle sans sa source                           | réussi   | `domain.test.ts` ; `trouble-dark-en-1024.webp`                            |
| M5  | Boucles et objectif : ce qu'ils lisent, leur pause                 | réussi   | `domain.test.ts` ; boucles vues en vrai                                   |
| M6  | Aucun appel, aucune valeur de clé, isolation                       | réussi   | `map.test.ts`                                                             |
| M7  | Le chat dit la même chose                                          | réussi   | `connector/map.test.ts` ; essai réel                                      |
| M8  | Écrans, clavier, débordement, logos                                | réussi   | 4 états, 4 largeurs, 2 langues : 0 débordement ; Impeccable sans remarque |
| M9  | Le schéma d'un vrai projet correspond à ce qui existe              | réussi   | voir plus bas                                                             |
| M10 | Contrôles, tests, CI                                               | réussi   | suite verte ; CI : voir la PR                                             |

## Essai réel (24 décembre 2026)

| Projet                  | Ce que dit le schéma                                                                                                                                                    | Vérifié                                                                         |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| essai-042, en ligne     | Dépôt, contrôles ; un site de test et un site en ligne chez l'hébergeur relié ; deux bases sur le compte de la personne ; Pono et deux boucles qui lisent l'application | Les deux adresses répondent 200 ; aucun agent affiché, et aucun n'y a travaillé |
| essai-j2, jamais publié | Deux agents, dépôt, contrôles ; bases chez Pono ; le service d'e-mails par sa clé ; « Pas encore de version de test »                                                   | Conforme à l'historique du projet                                               |

## Dit franchement

- Pono ne voit pas un service appelé sans clé, ni une clé donnée sans l'adresse de son service.
- Un outil dont la clé a été **remplacée** ne montre rien : l'ancienne clé sert jusqu'à la prochaine mise en ligne.
- Un problème de compte date du dernier essai de ce compte (Connexions), pas de l'ouverture du schéma.
- Le schéma ne prouve pas qu'un outil reçoit des données : les écrans « Les chiffres » et « Depuis la mise en ligne » le disent.
- Une clé de service remplacée après la mise en ligne s'affiche « Prend effet à la prochaine mise en ligne » : c'est vrai de
  la nouvelle valeur, l'ancienne sert encore.
- Les membres invités (039) ne voient pas le schéma.
