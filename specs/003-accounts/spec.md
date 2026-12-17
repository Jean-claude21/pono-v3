# 003 — Comptes : connexion, conditions, rôles, administration

**Phase** : P0 · **Branche** : `003-accounts` · **Décision** : D-013 · **Date** : 2026-12-17

## Pourquoi

Tout ce que Pono fera ensuite (clés, projets, specs) appartient à quelqu'un. Il faut savoir qui est
là, sans mot de passe à gérer, avec l'accord daté aux conditions que la règle Kete exige dès la
première spec d'authentification, et un rôle d'administration pour l'exploitant.

## Ce qui est livré

1. Feature `accounts` : comptes, identités, sessions ; RLS forcée ; une personne ne peut changer
   que son acceptation des conditions.
2. Port `IdentityProvider` ; adaptateurs GitHub (OAuth) et connexion locale de développement.
3. Routes : `/auth/providers`, `/auth/sign-in/:p`, `/auth/callback/:p`, `/auth/sign-out`,
   `/v1/me`, `/v1/me/terms`, `/v1/admin/accounts`.
4. Console : relais vers le serveur ; écrans Connexion, Bienvenue (conditions), Accueil,
   Administration ; pages légales `/legal/notice`, `/legal/terms`, `/legal/privacy`.

## Règle Kete « authentification » appliquée

| Exigence                                  | Ici                                                                     |
| ----------------------------------------- | ----------------------------------------------------------------------- |
| Mot de passe oublié, saisi deux fois, œil | Sans objet : aucun mot de passe, l'entrée se fait par GitHub (D-013)    |
| Conditions acceptées à la création        | Case à cocher, liens vers les vraies pages, acceptation datée et gardée |
| Français et anglais, choix en haut        | Sur chaque écran d'entrée et dans la console                            |
| Pages légales en pied de page             | Sur chaque écran d'entrée                                               |
| Le logo mène à l'accueil                  | « Pono » mène à `/` : connexion pour un visiteur, console sinon         |

## Grille UX

| Écran          | Qui, pour quoi                   | Ce qu'il montre d'abord                         | Sortie                      |
| -------------- | -------------------------------- | ----------------------------------------------- | --------------------------- |
| Connexion      | Visiteur, entrer                 | Titre, phrase, un bouton par fournisseur        | Fournisseur, puis Bienvenue |
| Bienvenue      | Nouveau compte, accepter         | Case à cocher avec liens ; bouton inactif       | Accueil                     |
| Accueil        | Membre                           | La ligne directrice, l'état « en construction » | Navigation                  |
| Administration | Administrateur, voir les comptes | Le nombre, puis le tableau des comptes          | —                           |
| Pages légales  | Tout le monde                    | Onglets des trois pages, sommaire, date         | Contact                     |

## Critères (écrits avant l'exécution)

| #   | Critère                  | Réussi si                                                                                        |
| --- | ------------------------ | ------------------------------------------------------------------------------------------------ |
| C1  | Un compte par personne   | Deux connexions de la même identité donnent le même compte                                       |
| C2  | Session protégée         | Seule l'empreinte est en base ; jeton inconnu ou expiré refusé                                   |
| C3  | Conditions               | Nouveau compte → Bienvenue ; refus sans case ; acceptation datée ; ensuite → Accueil             |
| C4  | Retour du fournisseur    | État faux ou absent, ou refus du fournisseur : retour à Connexion avec un message                |
| C5  | Requêtes d'un autre site | POST sans JSON ou d'une autre origine refusé (403)                                               |
| C6  | Rôles                    | Administration refusée à un membre (403, et la console le renvoie à l'accueil)                   |
| C7  | Déconnexion              | La session ne rouvre plus la console                                                             |
| C8  | Isolement                | Un compte ne voit que lui, ne change ni son rôle ni un autre compte, ne lit aucune session       |
| C9  | Parcours réel            | Navigateur : visiteur → Connexion → Bienvenue → Accueil → Administration → Déconnexion           |
| C10 | Pages légales            | Trois pages publiques fr et en, liées en pied de page et depuis la case des conditions           |
| C11 | Captures                 | Connexion, erreur, Bienvenue, Accueil, Administration, Confidentialité ; ordinateur et téléphone |
| C12 | Connexion GitHub réelle  | Avec l'application GitHub de la v3 (E9)                                                          |
| C13 | CI verte                 | Job `check` vert sur la PR                                                                       |
