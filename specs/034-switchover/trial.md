# Premier projet en production — critères écrits avant l'essai

Projet : `essai-production`. Demande : une page qui compte les verres d'eau du jour, avec un bouton pour en ajouter un et un pour annuler.

| #   | Réussi si                                                                        |
| --- | -------------------------------------------------------------------------------- |
| P1  | Le projet est créé : dépôt sur le GitHub de l'auteur, deux bases, sandbox        |
| P2  | Un agent part sans jeton collé, et son travail se suit à l'écran                 |
| P3  | Une demande de fusion existe, et sa CI tourne                                    |
| P4  | L'aperçu s'ouvre et la fonctionnalité marche                                     |
| P5  | Chaque critère de la spec reçoit un verdict, avec des images                     |
| P6  | GitHub prévient Pono : la fin d'un contrôle ou la fusion est vue sans rafraîchir |
| P7  | Après le « oui », le code est dans `staging` du projet                           |
| P8  | Aucun secret dans les journaux de la production                                  |

## Résultats au 30 décembre 2026

| #   | Verdict   | Constat                                                                                                                                     |
| --- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| P1  | réussi    | Dépôt privé, branches `main` et `staging`, deux bases et sandbox prêts, chacun en moins d'une minute                                        |
| P2  | réussi    | L'agent part avec la connexion faite dans le projet ; chaque commande se lit en direct. Première version en trois minutes environ           |
| P3  | en partie | La demande de fusion existe. La CI n'a pas démarré : GitHub refuse les contrôles pour une raison de paiement du compte                      |
| P4  | réussi    | Essayé à la main : ajout, annulation, arrêt à zéro, rechargement, jour suivant simulé, clavier, anglais                                     |
| P5  | en partie | Quatre critères sur six réussis avec images ; deux « incertains », car un parcours s'est bloqué et aucun ne peut montrer le lendemain (067) |
| P6  | en partie | GitHub a prévenu Pono à chaque envoi, tous acceptés ; l'effet à l'écran d'un contrôle fini ou d'une fusion reste à voir                     |
| P7  | pas fait  | Le « oui » attend une CI qui tourne                                                                                                         |
| P8  | réussi    | Aucun secret trouvé dans les journaux                                                                                                       |

Le relecteur a trouvé un vrai défaut : sans stockage dans le navigateur, le compteur restait à 1.
Renvoyé à l'agent, corrigé en une minute environ, puis vérifié à la main avec le stockage refusé.
