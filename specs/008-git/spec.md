# 008 — git : le code du projet dans le sandbox, retour par bundles, PR vers staging, base de la spec

Date : 2026-12-18. Dépend de : 005 (dépôt, bases), 006 (sandbox), 007 (travaux), preuves P4, E4, E5.

## Ce que la personne gagne

Son agent travaille sur le **vrai code** de son projet, sur une branche à lui, avec **sa propre
base de données de branche**. À la fin, Pono reprend les commits, les **contrôle**, les **pousse**
lui-même et ouvre (ou met à jour) la **PR vers `staging`**. Rien ne part sans contrôle, et le
sandbox n'a jamais d'accès à GitHub ni à la base de production.

## Livrables

1. **Jeton GitHub de l'application** (E4) : pour chaque échange, un jeton d'installation d'une
   heure, limité au seul dépôt du projet (contenu et PR en écriture, rien sur les workflows),
   révoqué à la fin.
2. **Miroir** : une copie nue du dépôt sur le serveur de Pono (dossier configurable), mise à jour
   avant chaque travail. Le jeton passe dans un en-tête, jamais dans une adresse ni un journal.
3. **Bundle entrant** : le miroir est envoyé au sandbox en paquet git ; le dossier du projet y est
   cloné ou mis à jour ; la branche du travail part de `origin/<branche>` si elle existe, sinon de
   `origin/staging`. Ce qui n'était pas commité d'un travail précédent est abandonné.
4. **Branche du travail** : un nouveau travail ouvre une branche `NNN-slug` (numéro suivant ceux
   du dépôt, slug tiré de la consigne) ; « Continuer » sur un travail fini repart sur la même
   branche (même PR). Le numéro reste visible, jamais exigé.
5. **Bundle sortant et contrôles** : à la fin du travail (fini, arrêté, en attente du quota), Pono
   reprend les nouveaux commits en paquet git et refuse de pousser si : un fichier de CI est touché
   (`.github/workflows/`, et tout dossier `.<hôte>/workflows/`) ; un secret est trouvé dans les
   lignes ajoutées (jeton d'abonnement, laissez-passer, jeton GitHub, clé privée, adresse de base
   avec mot de passe, clés d'accès connues) ; le paquet dépasse 50 Mo. Contrôles refaits sur la
   copie de Pono, pas seulement dans le sandbox.
6. **Poussée et PR** : poussée de la branche avec le jeton d'une heure ; PR vers `staging` créée
   (titre : la consigne ; corps : le résumé de l'agent et les contrôles passés) ou mise à jour.
   Le travail garde le résultat : commit poussé et lien de la PR, ou refus avec ses raisons.
7. **Base de la spec** (E5) : à la première utilisation d'une branche, Pono crée une branche Neon
   du même nom dans le projet **staging** de l'application (0,25 CU), refait son mot de passe, et
   donne à l'agent `DATABASE_URL` de cette branche seulement. La liste réseau du sandbox reçoit le
   seul hôte de cette branche. Les instructions de l'agent disent d'utiliser le pilote Neon en
   WebSocket (le port 5432 est fermé). Dix branches au plus par projet (règle Kete) : au-delà, le
   travail est refusé avec une raison claire.
8. **Fin de branche** : quand la PR est fusionnée ou fermée, GitHub prévient Pono (webhook signé
   de l'application, jamais d'interrogation) ; Pono supprime la branche Neon. Signature fausse :
   refus.
9. **Console** : sur le travail, la branche, le lien de la PR, le résultat de la poussée ou les
   raisons du refus ; « Continuer sur cette branche » ; dans la liste des travaux, la branche.

Hors de 008 : cycle de vie des specs et file (009), preuves par commit (010), déploiement de
staging (025), CI du projet (gabarit, 023).

## Grille UX

| Question de la personne                    | Réponse à l'écran                                                                 |
| ------------------------------------------ | --------------------------------------------------------------------------------- |
| Sur quoi travaille mon agent ?             | Page du travail : la branche `NNN-slug`, partie de `staging`                      |
| Où est le résultat ?                       | « PR n° … vers staging » avec le lien, et le commit poussé                        |
| Pourquoi rien n'a été poussé ?             | « Pas poussé » avec chaque raison en clair (fichier de CI, secret trouvé, taille) |
| Je veux qu'il corrige quelque chose        | « Continuer sur cette branche » : nouvelle consigne, même branche, même PR        |
| Ma base de production risque-t-elle rien ? | Fiche du sandbox : la base de la branche seule est joignable ; production jamais  |

## Critères (écrits avant l'exécution)

| #   | Critère                      | Réussi si                                                                                                                                             |
| --- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Nom de branche               | Domaine : numéro suivant les branches et specs existantes, slug ASCII court tiré de la consigne, jamais deux fois le même                             |
| C2  | Contrôles                    | Domaine : fichier de CI refusé ; chaque motif de secret refusé ; un faux positif courant (mot « token » dans du texte) permis ; taille limitée        |
| C3  | Jeton GitHub                 | Adaptateur (simulé) : jeton demandé pour un seul dépôt avec des permissions explicites, révoqué ; jamais dans une adresse ni un message d'erreur      |
| C4  | Miroir et bundles (vrai git) | Test sur de vrais dépôts git locaux : miroir, bundle entrant, travail sur la branche, bundle sortant, contrôles sur la copie de Pono, poussée         |
| C5  | Travail relié (simulé)       | Vraie base : branche donnée au travail, « Continuer » garde la branche, résultat de poussée gardé, refus gardé avec ses raisons                       |
| C6  | Base de la spec (simulé)     | Vraie base : branche Neon créée une fois par branche git, mot de passe refait, `DATABASE_URL` donnée, liste réseau = hôte de la branche ; dix au plus |
| C7  | Webhook                      | Signature fausse refusée ; PR fermée → branche Neon supprimée ; événement inconnu ignoré                                                              |
| C8  | Isolement et accès           | Un compte ne voit ni la branche, ni la PR, ni la base d'un autre ; aucun secret dans le journal ni le fil                                             |
| C9  | Bout en bout réel            | Projet réel créé par 005 : consigne depuis la console → commits dans le sandbox → poussés par Pono → PR vers staging ouverte sur GitHub               |
| C10 | Continuer en réel            | « Continuer » : nouveaux commits sur la même branche, même PR mise à jour                                                                             |
| C11 | Refus en réel                | L'agent modifie un fichier de CI ou écrit un faux secret : rien n'est poussé, raisons visibles                                                        |
| C12 | Base en réel                 | L'agent crée une table sur la base de sa branche ; la base de staging `main` n'a rien ; PR fermée → branche Neon supprimée                            |
| C13 | Captures                     | Travail avec PR, refus, « Continuer » ; ordinateur et téléphone ; sombre ; anglais                                                                    |
| C14 | CI verte                     | Job `check` vert sur la PR                                                                                                                            |
