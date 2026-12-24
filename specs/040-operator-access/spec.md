# 040 — operator-access

## Le validé relu

- D-007 : « accès de l'opérateur avec accord ». D-063 : un projet a un propriétaire, seul à décider.
- D-023 : l'administration voit la santé, les erreurs et les coûts, jamais le contenu d'un projet.
- La personne parle d'abord à son assistant : demander de l'aide doit marcher dans le chat.

## Constat

- Quand quelque chose bloque, la personne n'a qu'une adresse e-mail. Celle ou celui qui administre Pono ne peut rien voir
  dans la console : il faudrait lire la base à la main, sans accord ni trace.

## Le geste

```
La personne demande de l'aide : ce qui bloque, et pour combien de temps
↓
L'administration reçoit un e-mail et voit la demande dans Pono
↓
Elle ouvre le projet, en lecture ; chaque ouverture est notée
↓
Elle répond ; la personne reçoit la réponse
↓
L'accès se ferme seul à l'heure dite, ou dès que la personne le veut
```

## Choix

1. **Un accès par projet**, ouvert par le propriétaire seulement. Durées : un jour, trois jours, sept jours. Un seul ouvert à la fois.
2. **Lecture seule.** L'administration voit ce que voit un lecteur (039) et, en plus, le fil des travaux : c'est là
   qu'on lit pourquoi un agent s'est arrêté. Elle ne décide rien, ne lance rien, ne propose rien.
3. **Jamais montrés** : clés, comptes reliés, bases, réglages, autres projets. Pono ne donne pas l’adresse du dépôt ; l’agent peut la citer dans son fil. Le fil d'un travail
   passe par le nettoyage des erreurs de Pono (jetons, mots de passe, paramètres d'adresse).
4. **Chaque ouverture est écrite** et la personne la voit : quoi, quand, par qui.
5. **Une réponse écrite** dans la même carte et par e-mail. Une nouvelle réponse remplace la précédente.
6. L'accès est relu à chaque requête. Fermé ou fini, tout répond « introuvable », même pour l'administration.
7. Sans accès ouvert, rien ne change : l'administration ne voit aucun projet.

## Écrans

| Où                           | Qui            | Quoi                                                                                            |
| ---------------------------- | -------------- | ----------------------------------------------------------------------------------------------- |
| Projet → Réglages            | propriétaire   | « Aide de Pono » : demander, durée ; accès ouvert jusqu'à…, ce qui a été vu, la réponse, fermer |
| Administration → Aide        | administration | les demandes ouvertes, la plus ancienne d'abord ; ouvrir le projet                              |
| `/shared/<projet>`           | administration | la page du lecteur, avec la demande, la réponse et un onglet « Travaux »                        |
| `/shared/<projet>/works/<t>` | administration | le fil d'un travail, en lecture                                                                 |

Chat : l'outil `ask_help` (demander, lire, fermer) pour le propriétaire.

## Critères (réussi / échoué)

| #   | Critère                                                                                                      |
| --- | ------------------------------------------------------------------------------------------------------------ |
| C1  | Sans accès ouvert, l'administration ne voit rien d'un projet ; avec, elle voit ce projet et lui seul         |
| C2  | Une personne qui n'administre pas Pono n'y gagne rien                                                        |
| C3  | L'accès se ferme seul à l'heure dite, et à la requête suivante quand la personne le ferme                    |
| C4  | L'administration ne peut rien écrire dans le projet, sauf sa réponse                                         |
| C5  | Clés, comptes, bases, dépôt et réglages n'apparaissent dans aucune réponse ; un jeton dans un fil est masqué |
| C6  | Chaque ouverture est notée et montrée au propriétaire                                                        |
| C7  | La demande et la réponse partent par e-mail, une fois ; sans service d'e-mail, tout marche quand même        |
| C8  | RLS forcée, copie et suppression du compte, confidentialité et traitement des données à jour                 |
| C9  | Console et chat, fr et en, bureau et téléphone ; clavier ; aucun débordement ; Impeccable                    |
| C10 | Essai réel : demander, e-mail reçu, regarder, répondre, fermer                                               |
| C11 | Contrôles, tests et CI verts                                                                                 |

## Hors de cette spec

- Agir à la place de la personne. Accès aux serveurs, qui reste dit dans les pages légales.
- Plusieurs personnes d'aide par projet : toute l'administration voit la demande.
