# 031 — data-protection

## Le validé relu

- D-007 : « sauvegardes et données personnelles » retenues dans la feuille de route.
- ROADMAP P2 : « 031 data-protection : sauvegardes, conservation du journal, export et suppression
  d'un compte ».
- REGLES §6 : la confidentialité dit les données, finalités, durées, sous-traitants et **droits** ;
  que des faits vérifiés.
- Règle Kete §2 : ne jamais empêcher la base de dormir (aucune tâche plus fréquente qu'une heure).
- Assistant d'abord : ce qui se fait dans la console se fait aussi depuis le chat ; Pono ne bloque
  jamais, il vérifie (D-022b : effacer un projet sur le nom écrit).
- 022b : effacer un projet supprime ses bases, son sandbox, son miroir, ses lignes ; le dépôt
  seulement si on le demande.

## Analyse (l'existant)

- La page de confidentialité promet aujourd'hui la copie et la suppression **par e-mail** à
  contact@kete.digital : rien ne le permet dans le produit, l'auteur ferait tout à la main.
- Toutes les tables liées à un compte le suivent en cascade (vérifié sur les 37 tables) ; ce qui vit
  hors de la base (bases Neon des projets, sandboxes, miroirs, dépôts) part par `deleteProject`.
- Le journal n'a aucune durée : il grandit sans fin, et la page dit « tant que ton compte existe ».
- Sauvegardes, faits vérifiés le 21 décembre (API de l'hébergeur de bases) : les bases des projets
  créées par Pono gardent **6 heures d'historique** (offre gratuite) : on peut revenir à n'importe
  quel instant des 6 dernières heures. La base de Pono en production n'existe pas encore (025).

## Choix

1. **Copie de mes données** : un fichier JSON téléchargé tout de suite (compte, projets, specs,
   décisions, travaux et leur fil, bilans, avis, méthodes, journal, noms des secrets sans valeur,
   photos et captures décrites par leur taille, sans l'image, réglages). Jamais une valeur scellée (jeton, adresse de base,
   secret). Console : page « Compte ». Chat : outil `my_data` qui donne un lien de
   téléchargement valable 10 minutes (empreinte seule gardée).
2. **Supprimer mon compte** : sur le login écrit, comme un projet. Chaque projet est effacé comme
   en 022b (dépôts gardés, sauf si la personne coche « effacer aussi mes dépôts ») ; puis le compte
   et tout ce qui le suit ; la session se ferme. Refusé tant qu'un travail tourne (`work_running`),
   comme 022b. Console et chat (`delete_account`). Rien ne reste du compte, pas même son journal :
   le journal reste en ajout seul (jamais modifié), seul Pono peut en effacer les lignes de plus de
   12 mois ou celles d'un compte supprimé, et la base le vérifie elle-même.
3. **Journal** : gardé 12 mois. Les lignes plus anciennes sont effacées au plus une fois par jour,
   **pendant une requête déjà en cours** (aucun réveil de la base, aucune minuterie).
4. **Sauvegardes** : on dit le vrai (6 heures d'historique des bases de projet) dans la
   confidentialité ; la restauration d'une base appartient à 026 (retour arrière code + base) et la
   copie d'une base à 030 (reprise). Rien n'est promis de plus.

## Grille UX — page « Compte » (/account)

| Question              | Réponse                                                                                          |
| --------------------- | ------------------------------------------------------------------------------------------------ |
| Qui, quand            | la personne connectée, rarement, avec une intention claire                                       |
| Où l'entrée           | le bloc du compte en bas de la barre (nom → page Compte) ; le pied « Confidentialité » y renvoie |
| Ce qu'on voit d'abord | qui je suis (login, e-mail masqué en partie), « Copie de mes données »                           |
| Action risquée        | « Supprimer mon compte » en bas, séparée, rouge sobre, le login à écrire                         |
| États                 | vide impossible ; erreur `work_running` dite en clair ; suppression en cours                     |
| Téléphone             | une colonne, boutons pleine largeur, rien ne déborde                                             |
| Ce qui ne change pas  | la barre, les autres pages, les e-mails « À décider »                                            |

## Critères (réussi / échoué)

| #   | Critère                                                                                                                                              |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | La copie contient chaque type de donnée listé dans la confidentialité, et aucune valeur scellée (test qui cherche jeton, adresse de base, secret)    |
| C2  | Le lien du chat télécharge la même copie, une fois, 10 minutes au plus ; un autre compte ne peut pas l'ouvrir                                        |
| C3  | Supprimer : login faux refusé ; travail en cours refusé ; sinon projets effacés (bases, sandbox, miroir), compte et lignes partis, session fermée    |
| C4  | Dépôts gardés par défaut, effacés seulement si demandé                                                                                               |
| C5  | Journal : lignes de plus de 12 mois effacées, au plus une fois par jour, sans minuterie                                                              |
| C6  | Page Compte bureau et téléphone, fr et en, sans débordement                                                                                          |
| C7  | Essai réel : copie téléchargée depuis la console et depuis le chat ; un compte d'essai avec un vrai projet supprimé, hébergeur de bases vérifié vide |
| C8  | Confidentialité : droits exercés soi-même, durée du journal, 6 heures d'historique ; `pnpm check` et suite complète verts                            |
