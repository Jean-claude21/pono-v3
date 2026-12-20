# 021 — secrets de l'application

Branche `021-app-secrets`, tirée de `staging` le 2026-12-20. Feuille de route : P1.

## 1. Ce qui est déjà validé (relu avant d'écrire)

| Source                             | Ce qui est validé                                                                                                                                                                           |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ROADMAP P1                         | « secrets de l'application donnés dans la console, scellés »                                                                                                                                |
| structure-a-valider (v3)           | Clés scellées, variables et clés par projet : **un seul « secrets du projet »** ; outils du chat de la v2 `list_variables`, `request_variable`, `check_secrets` fusionnés                   |
| evolutions-v3 (T3)                 | Les secrets donnés à l'application sont écrits **entre guillemets simples**, et l'aperçu **vérifie qu'il les a reçus** avant d'annoncer « prêt » (le `&` d'une adresse coupait la variable) |
| architecture-v3, P4.4              | Aucune variable de production dans l'environnement du sandbox (vérifié sur les noms, sans afficher les valeurs)                                                                             |
| D6, sandbox                        | Aucun identifiant de Pono ni de GitHub dans le sandbox ; contrôle des secrets avant chaque poussée                                                                                          |
| Assistant d'abord, multiplateforme | Tout se fait depuis le chat ; un outil suffit, sans écran propre à un assistant                                                                                                             |
| Sécurité (règles Kete)             | Un secret n'est jamais affiché, jamais commité, jamais écrit dans un journal                                                                                                                |

## 2. Analyse de l'existant (capture du 20 décembre, page du projet essai-015)

- La spec 006 d'essai-015 (« Formulaire de contact ») avait besoin d'une clé d'envoi d'e-mails.
  L'agent n'avait aucun moyen de la demander ni de la recevoir : il a écrit le code « configurable »
  et le formulaire ne pouvait rien envoyer. C'est le cas réel de cette spec.
- La seule variable donnée à l'application est l'adresse de la base de la branche, et seulement à
  l'agent : l'aperçu que Pono relance (`preview.sh`) démarre l'application **sans** cette adresse.
- La page du projet a déjà une carte « Photos » (ce que la personne donne au projet). Rien pour les
  secrets.

Trois personas :

| Persona                                   | Ce qu'il veut                                                       | Ce qui bloque aujourd'hui                       |
| ----------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------- |
| Awa, gérante d'atelier, téléphone, chat   | « Le formulaire doit m'envoyer un e-mail » ; coller sa clé une fois | Personne ne lui demande la clé, ni où la mettre |
| Marc, développeur, console sur ordinateur | Voir quelles variables existent, en remplacer une, en retirer une   | Aucune liste, aucun endroit                     |
| L'agent                                   | Savoir quelles clés il a, en demander une qui manque                | Aucun outil, aucune variable                    |

## 3. Choix

1. **Un coffre par projet** : un nom (`RESEND_API_KEY`, lettres majuscules, chiffres, `_`), une
   portée et une valeur scellée (AES-256-GCM, contexte lié au projet, au nom et à la portée). La
   valeur n'est **jamais** relue : ni par la console, ni par le chat, ni dans un journal. On la
   remplace ou on la retire.
2. **Deux portées** : « développement » (le sandbox, l'aperçu, plus tard staging) et « production »
   (gardée pour les specs 025-026, jamais dans le sandbox). Un même nom peut avoir les deux.
3. **Noms réservés refusés** : ceux de Pono et du sandbox (`HOME`, `PATH`, `PORT`, `DATABASE_URL`,
   `PONO_*`, les variables des agents…).
4. **Dans le sandbox** : au démarrage de chaque travail, Pono écrit `~/pono/app.env` (droits 600),
   chaque valeur entre guillemets simples, l'adresse de la base comprise, et **vérifie** dans le
   sandbox que chaque nom est bien reçu. L'agent les a dans son environnement ; l'aperçu les charge
   avant de démarrer l'application. Un secret donné pendant un travail réécrit le fichier.
5. **Demander une clé** : l'agent a un outil `request_secret` (nom, raison, service) ; le chat a
   un seul outil `project_secrets` (sans nom il liste, avec un nom il demande), pour garder la liste
   d'outils courte. Une demande apparaît dans la carte du projet et dans
   « Maintenant ». La valeur se colle **dans la console**, jamais dans le chat (le chat donne le lien).
6. **Rien ne part** : à la livraison, les valeurs de tous les secrets du projet s'ajoutent au contrôle
   de la poussée ; un commit qui en contient une est refusé (le fichier est nommé, la valeur jamais).
7. **Console** : carte « Secrets de l'application » après « Photos » : demandes en attente en tête,
   liste (nom, portée, date), formulaire (nom, valeur masquée avec bouton afficher, portée),
   « Remplacer » et « Retirer ».

## 4. Grille UX (carte « Secrets de l'application »)

| Question                            | Réponse de l'écran                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------------------ |
| Qu'est-ce que c'est ?               | Titre + une phrase : les clés que ton application utilise, scellées                        |
| Qu'est-ce qu'on attend de moi ?     | Demandes en attente en tête, avec la raison donnée par l'agent ; « Donner » remplit le nom |
| Est-ce que c'est sûr ?              | « Scellée, jamais réaffichée » ; aucune valeur à l'écran après l'envoi                     |
| Où ça sert ?                        | La portée sur chaque ligne (développement, production)                                     |
| Que se passe-t-il si je me trompe ? | Message d'erreur précis (nom invalide, réservé, valeur vide ou trop longue)                |
| Téléphone                           | Une colonne ; champs pleine largeur ; aucun débordement                                    |

## 5. Critères (chacun réussi / échoué)

| #   | Critère                                                                                                                                                                                            |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Un secret donné dans la console est gardé scellé ; aucune route, aucun outil, aucun journal ne rend sa valeur                                                                                      |
| C2  | Nom invalide ou réservé, valeur vide ou de plus de 8 Kio, plus de 40 secrets : refus avec un message précis                                                                                        |
| C3  | Remplacer et retirer marchent ; le journal garde le nom et la portée, jamais la valeur ; RLS : un autre compte ne voit rien                                                                        |
| C4  | Au démarrage d'un travail, `~/pono/app.env` contient les secrets « développement » (jamais « production ») entre guillemets ; une valeur avec `&`, `'`, `$` ou un retour à la ligne arrive intacte |
| C5  | L'aperçu démarre l'application avec ces variables (et l'adresse de la base)                                                                                                                        |
| C6  | L'agent demande une clé par `request_secret` : la demande apparaît dans la console (carte et « Maintenant ») ; la donner la ferme                                                                  |
| C7  | Le chat : `project_secrets` liste les noms, portées et demandes, ou demande une clé et donne le lien de la console ; aucune valeur                                                                 |
| C8  | Un commit qui contient la valeur d'un secret du projet est refusé à la livraison                                                                                                                   |
| C9  | Fr et en, bureau et téléphone, aucun débordement ; aucun texte en dur ; page de confidentialité à jour                                                                                             |
| C10 | Essai réel : un travail lit un secret donné dans la console, l'aperçu s'en sert, la valeur n'est dans aucun commit                                                                                 |
| C11 | CI verte                                                                                                                                                                                           |
