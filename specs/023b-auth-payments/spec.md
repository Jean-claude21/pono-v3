# 023b — Connexion et paiement prêts

## 1. Ce qui est déjà validé (relu avant d'écrire)

- D-037 (023) : le starter « application » et les fonctionnalités prêtes copiées dans le projet
  (`~/.pono/features/<id>/`, README + `files/`) ; point 6 : « Connexion et paiement : spec 023b ».
- REGLES §5 (authentification, toujours) : mot de passe oublié (lien sur la connexion, e-mail,
  page du nouveau mot de passe) ; conditions acceptées à la création (case à cocher, liens vers les
  vraies pages, acceptation datée et enregistrée) ; mot de passe saisi deux fois ; bouton
  afficher / masquer sur chaque champ mot de passe ; testé de bout en bout.
- REGLES §2 : la base dort ; aucune boucle, aucun sondage ; webhook plutôt qu'interrogation.
- REGLES §4 : tests sur une vraie base quand le code touche la base.
- REGLES §6 : chaque formulaire dit à quoi servent les données ; la confidentialité liste les vrais
  cookies ; que des faits vérifiés.
- D-034 (021) : les clés de l'application passent par `request_secret`, jamais par le chat.
- Pono v2, règles de paiement Moneroo (déjà appliquées pour ses propres offres) : paiement lancé
  côté serveur seulement ; la page de retour ne prouve rien ; webhook signé (HMAC-SHA256 du corps
  brut, comparaison en temps constant) ; paiement **revérifié** auprès de Moneroo ; enregistré une
  seule fois (identifiant unique) ; montants entiers calculés par le serveur.
- Mémoire « Pono : pas de nom de fournisseur » : vaut pour les textes de Pono ; l'application de la
  personne nomme ses sous-traitants dans sa confidentialité (obligation légale).

## 2. Analyse de l'existant

- Le starter (023) n'a pas de base : `DATABASE_URL` est pourtant déjà donnée au sandbox (branche
  Neon du projet) et à la production.
- La CI générée pour les projets (`checks.ts`) n'a pas de base : un test qui touche la base ne peut
  pas y tourner.
- Les seules clés de paiement disponibles pour un vrai essai sont celles de Moneroo (mode test,
  celles de Pono v2). Aucune clé Stripe : la proposer sans l'avoir essayée serait promettre du non
  vérifié.
- Moneroo ajoute `paymentId` et `paymentStatus` à l'adresse de retour. Le webhook de la clé de
  test pointe vers Pono v2 : l'essai ne peut pas le recevoir ; il passe par la vérification au
  retour, et le webhook est prouvé par un appel signé avec le vrai secret.

## 3. Choix

1. **Trois fonctionnalités prêtes de plus** :
   - `database` : `src/platform/db.ts`, un pool sur `DATABASE_URL` ouvert au premier besoin ; les
     fichiers `migrations/*.sql` appliqués une fois par processus, dans l'ordre, suivis dans
     `app_migrations`. Aucune requête au démarrage ni en boucle : la base dort.
   - `accounts` : inscription (e-mail, mot de passe deux fois, 10 caractères au moins, case des
     conditions avec liens vers les vraies pages, acceptation datée et la version des conditions =
     `legalUpdated`), connexion, déconnexion, mot de passe oublié (réponse identique que le compte
     existe ou non, lien valable une heure, une seule fois, envoyé par `emails`), nouveau mot de
     passe (deux fois), page « Mon compte ». Bouton afficher / masquer sur chaque champ mot de
     passe. Mots de passe en scrypt (node:crypto, sans dépendance) ; session = jeton aléatoire dans
     un cookie `session` httpOnly de 30 jours, seule son empreinte est gardée.
   - `payments` : Moneroo. `src/platform/payments.ts` (lancer, revérifier, signature) ;
     `src/features/payments/` : commandes (montant entier et devise fixés par le serveur), page de
     retour honnête (« payé » seulement après vérification, sinon « nous confirmons »), route
     `/api/payments/webhook`. Webhook et retour passent par la même confirmation : revérifier chez
     Moneroo, devise et montant attendus, commande dans `metadata`, paiement enregistré une seule
     fois (`provider_id` unique) puis commande payée.
2. **`pg` dans le starter** : le pilote Postgres entre dans le `package.json` et le
   `package-lock.json` du starter, pour que `npm ci` marche avec ou sans ces fonctionnalités.
3. **Tests** : la logique pure est testée partout ; les tests qui touchent la base lisent
   `TEST_DATABASE_URL` et sont sautés sans elle. La CI générée pour les projets reçoit un service
   Postgres et `TEST_DATABASE_URL` : ils y tournent sur une vraie base.
4. **Legal** : chaque README dit quoi ajouter à `site.ts` (cookie `session`, données du compte,
   Moneroo comme sous-traitant, données de paiement).

## 4. Grille UX (application générée)

| Écran                | Question                          | Réponse                                                                                 |
| -------------------- | --------------------------------- | --------------------------------------------------------------------------------------- |
| Inscription          | Qu'est-ce que j'accepte ?         | Case « J'accepte les conditions et la confidentialité » avec les deux liens             |
| Inscription          | J'ai bien tapé mon mot de passe ? | Deux champs ; refus clair s'ils diffèrent ; bouton Afficher sur chacun                  |
| Inscription          | À quoi sert mon e-mail ?          | Ligne sous le formulaire, lien vers la confidentialité                                  |
| Connexion            | J'ai oublié mon mot de passe      | Lien « Mot de passe oublié ? » sous le champ                                            |
| Mot de passe oublié  | Est-ce parti ?                    | Même réponse pour tous ; dit si l'envoi d'e-mails n'est pas en place                    |
| Nouveau mot de passe | Le lien a expiré ?                | Message clair et lien pour en demander un autre                                         |
| Retour de paiement   | J'ai payé ?                       | « Paiement confirmé » seulement après vérification ; sinon « nous confirmons » ou échec |
| Téléphone            | Lisible ?                         | Une colonne, aucun débordement                                                          |

## 5. Critères (chacun réussi / échoué)

| #   | Critère                                                                                                                                                                                                                                 |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Le starter avec toutes les fonctionnalités prêtes s'installe (`npm ci`), se type, se construit et passe ses tests dans la CI de Pono, **tests de base compris** (vraie base)                                                            |
| C2  | Inscription : refus si les mots de passe diffèrent, s'il est trop court, si la case n'est pas cochée ; acceptation enregistrée avec sa date et sa version                                                                               |
| C3  | Connexion, déconnexion, session : mauvais mot de passe refusé avec un message unique ; jeton gardé en empreinte seulement ; cookie httpOnly                                                                                             |
| C4  | Mot de passe oublié : même réponse pour un e-mail inconnu ; lien d'une heure, utilisable une seule fois ; l'ancien mot de passe ne marche plus et les sessions tombent                                                                  |
| C5  | Afficher / masquer sur chaque champ mot de passe (inscription ×2, connexion, nouveau ×2), fr et en                                                                                                                                      |
| C6  | Paiement : signature refusée si fausse ; confirmation seulement après revérification (devise, montant, commande) ; un second envoi ne change rien                                                                                       |
| C7  | La CI générée pour les projets a un Postgres et `TEST_DATABASE_URL`                                                                                                                                                                     |
| C8  | Essai réel local (vraie base, vraies clés) : inscription, déconnexion, connexion, e-mail de réinitialisation reçu dans une vraie boîte, nouveau mot de passe, paiement Moneroo de test payé et confirmé, webhook signé accepté une fois |
| C9  | Essai réel Pono : un projet créé avec le starter, une spec « comptes » construite par l'agent avec les fonctionnalités prêtes, CI de la PR verte (tests de base compris)                                                                |
| C10 | Captures fr/en bureau et téléphone des écrans de compte et de retour de paiement ; aucun débordement                                                                                                                                    |
| C11 | CI de Pono verte                                                                                                                                                                                                                        |
