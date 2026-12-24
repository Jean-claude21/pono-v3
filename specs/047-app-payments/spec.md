# 047 — app-payments

## Le validé relu

- 24 décembre : les outils par rôle, un outil relié une fois, choix par projet ou par le chat. Paiement : Moneroo et Stripe d'abord.
- Le paiement **des applications** n'est pas l'abonnement à Pono (032, mis de côté).
- D-070 : un seul déroulement pour tous les rôles ; une nouvelle catégorie ne touche pas la base.
- D-034 : une clé ne passe jamais par le chat. Un paiement ne compte que vérifié chez le prestataire.

## Constat

| Où                            | Problème                                                                                |
| ----------------------------- | --------------------------------------------------------------------------------------- |
| Fonctionnalité prête          | écrite pour un seul prestataire ; ses deux clés se collent à la main, projet par projet |
| Clé de test et clé réelle     | rien n'empêche une clé réelle sur la version de test, ou l'inverse                      |
| Avis de paiement (webhook)    | l'application répond 204 ; Moneroo attend 200 et compte le reste comme un échec         |
| Deux paiements d'une commande | le second, encaissé, n'était noté nulle part                                            |
| Montants                      | entiers dans l'unité : 12,50 € impossible                                               |

## Choix

1. **Une catégorie « Paiements »**, avec Moneroo et Stripe. Un compte porte une clé de test, une clé réelle, ou les deux.
2. **Chaque version a sa clé** : la version de test encaisse pour de faux, la version en ligne pour de vrai. Une clé donnée à
   la mauvaise place est refusée. Sans clé réelle, le site en ligne dit que le paiement n'est pas encore en place.
3. **L'application ne connaît qu'un contrat** : `PAYMENT_WITH`, `PAYMENT_SECRET_KEY`. Changer de prestataire ne change pas
   son code. Un prestataire de plus = une entrée dans un fichier.
4. **L'avis de paiement est une sonnette** : l'application n'en lit que le numéro, ne connaît que les paiements qu'elle a
   ouverts, et redemande tout au prestataire. Aucun secret de signature à coller.
5. **Pono pose la sonnette** chez Stripe quand l'adresse du site est connue, et la retire avec le choix. Moneroo ne le
   permet que dans son tableau de bord : Pono donne l'adresse exacte à y copier.
6. Remplacer la clé d'un compte la remplace dans les projets qui l'utilisent.
7. Montants : entiers dans la plus petite unité de la monnaie (centimes, ou francs CFA).

## Hors de cette spec

Remboursements, abonnements, factures. L'abonnement à Pono (032).

## Critères (réussi / échoué)

| #   | Critère                                                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------ |
| C1  | Relier avec une clé de test, réelle ou les deux ; une clé à la mauvaise place est refusée                                      |
| C2  | Le choix donne à chaque version sa clé, jamais l'autre ; quitter les retire                                                    |
| C3  | Un paiement s'ouvre et se vérifie avec chaque prestataire, par le même code de l'application                                   |
| C4  | Un avis inventé, inconnu ou répété ne paie rien, et n'appelle pas le prestataire s'il est inconnu                              |
| C5  | Montant ou monnaie qui ne correspond pas : pas payé. Deux vrais paiements : les deux notés                                     |
| C6  | Les montants sont justes : franc CFA, deux décimales, trois décimales, cas à part de Stripe ; un montant non entier est refusé |
| C7  | La sonnette est posée quand l'adresse est connue, une fois, retirée avec le choix ; sinon l'adresse est donnée                 |
| C8  | Remplacer la clé la remplace dans les projets ; donner la clé réelle plus tard garde celle de test                             |
| C9  | Console et chat : relier, choisir, adresse à copier ; clavier, 1920 et 390, français et anglais                                |
| C10 | Aucune clé dans une réponse, un journal, le chat                                                                               |
| C11 | Essai réel : un vrai paiement de test ouvert chez Moneroo ; Stripe selon la clé disponible                                     |
| C12 | Contrôles, tests, CI verts                                                                                                     |
