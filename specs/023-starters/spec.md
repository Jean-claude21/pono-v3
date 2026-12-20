# 023 — Starter et fonctionnalités prêtes

## 1. Ce qui est déjà validé (relu avant d'écrire)

- D-007 : « starters et fonctionnalités prêtes » retenus pour la v3.
- 10/12 (forme d'app, gardé) : une seule forme Pono (`routes/` minces, `features/<f>/`, `platform/`,
  `design/`) ; TanStack Start seul ; fonctionnalités prêtes **copiées dans le projet**, façon
  shadcn ; une pile officielle pour l'instant.
- REGLES §5 à §7 : français et anglais partout avec un choix de langue visible en haut ; pages
  légales dès la mise en ligne, liens en pied de page ; chaque formulaire dit à quoi servent les
  données ; que des faits vérifiés (pas de « à compléter ») ; le logo mène à l'accueil.
- D-034 : les clés de l'application passent par les secrets (021), jamais par le chat.
- ROADMAP 023 : connexion, e-mails, paiement, contact, pages légales.

## 2. Analyse de l'existant

- Un projet créé par Pono part d'un dépôt sans code : l'agent invente sa pile à chaque fois (pages
  HTML statiques à l'essai 020, `npx serve` à l'essai 022), sans langue anglaise ni pages légales.
- Les starters de la v2 (`kete-africa/pono-starter-*`) servent encore la v2 en production et portent
  ses fichiers (`pono.yaml`, `.specify`, Netlify) : la v3 ne peut pas les reprendre tels quels.
- Le sandbox ne joint que le relais et le registre npm : un outil qui télécharge ses modules ailleurs
  (Paraglide et son CDN) ne marche pas dedans.

## 3. Découpage

| Spec | Contenu                                                                                                                                  |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| 023  | le starter « application » (forme Pono, fr/en, pages légales) ; fonctionnalités prêtes contact et e-mails ; le catalogue donné à l'agent |
| 023b | fonctionnalités prêtes connexion (mot de passe oublié, conditions, double saisie, afficher/masquer) et paiement                          |

La connexion et le paiement ont besoin d'une base et d'un fournisseur de paiement : ils sont assez
gros pour leur propre spec, faite juste après.

## 4. Choix

1. **Le starter vit dans Pono** (`packages/starters`), versionné et contrôlé par la CI de Pono (il
   s'installe, se type et se construit à chaque PR). À la création, ses fichiers entrent dans le
   premier commit avec ceux de Pono.
2. **Deux points de départ** : « Application Pono » (par défaut) ou « Dépôt vide » (comme avant).
   Un dépôt importé ne reçoit jamais de starter.
3. **Langue** : un petit module typé (`fr` et `en`), cookie `lang`, choix visible en haut de chaque
   page ; chaque fonctionnalité porte ses propres textes (copiable sans toucher un fichier central).
4. **Pages légales sur des faits** : `src/site.ts` porte l'éditeur, le contact, l'hébergeur et les
   sous-traitants. Une page légale n'existe (et son lien n'apparaît) que si ses faits sont donnés :
   jamais de texte inventé ni « à compléter ». L'agent demande les faits manquants.
5. **Fonctionnalités prêtes copiées** : chaque une est un dossier (README : à quoi elle sert, les
   secrets à demander, les étapes ; `files/` à copier). Pono les met dans le sandbox
   (`~/.pono/features/`) et les cite dans les consignes de l'agent.
   - `emails` : envoi par une API d'e-mails avec la clé de la personne (`MAIL_API_KEY`, `MAIL_FROM`) ;
     sans clé, rien n'est envoyé et l'appelant le sait.
   - `contact` : formulaire (nom, e-mail, message), ligne de confidentialité, envoi au contact du
     site ; sans clé d'e-mails, le formulaire dit que l'envoi n'est pas encore en place.
6. **Aperçu** : `npm start` lance le serveur de développement sur le port de l'aperçu.

## 5. Grille UX

| Écran                        | Question                     | Réponse                                                                  |
| ---------------------------- | ---------------------------- | ------------------------------------------------------------------------ |
| Nouveau projet (console)     | Je pars de quoi ?            | « Application Pono (recommandé) » ou « Dépôt vide », dit avant le bouton |
| Application générée, accueil | Quelle langue ?              | FR / EN en haut, gardé par cookie                                        |
| Application, pied de page    | Mentions, confidentialité ?  | Liens présents dès que leurs faits sont donnés                           |
| Application, contact         | À quoi servent mes données ? | Ligne sous le formulaire, lien vers la confidentialité                   |
| Téléphone                    | Lisible ?                    | Une colonne, aucun débordement                                           |

## 6. Critères (chacun réussi / échoué)

| #   | Critère                                                                                                                                                                               |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Le starter s'installe, se type et se construit dans la CI de Pono, avec et sans les fonctionnalités prêtes                                                                            |
| C2  | Un projet créé avec « Application Pono » reçoit le starter et les fichiers de Pono en un commit ; « Dépôt vide » garde l'ancien départ ; un import n'en reçoit pas                    |
| C3  | L'application générée a FR/EN en haut de chaque page, le logo vers l'accueil, et des pages légales qui n'existent que sur des faits donnés                                            |
| C4  | L'agent reçoit le catalogue (`~/.pono/features/`) et sa consigne ; le chat et la console proposent le choix du départ                                                                 |
| C5  | `emails` n'envoie rien sans clé et le dit ; `contact` valide, dit à quoi servent les données, et n'affirme jamais un envoi qui n'a pas eu lieu                                        |
| C6  | Console : le choix du départ, fr et en, bureau et téléphone, aucun débordement ni texte en dur                                                                                        |
| C7  | Essai réel : projet créé depuis le chat avec le starter, une spec « contact » construite par l'agent avec la fonctionnalité prête, aperçu vérifié (FR/EN, contact), CI de la PR verte |
| C8  | CI verte                                                                                                                                                                              |
