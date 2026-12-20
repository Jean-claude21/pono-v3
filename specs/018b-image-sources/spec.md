# 018b — sources d'images

Branche `018b-image-sources`, tirée de `staging` le 2026-12-20. Feuille de route : P1, après 018.

## 1. Ce qui est déjà validé (relu avant d'écrire)

| Source                                     | Ce qui est validé                                                                                                |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Échange du 19 décembre (013b, boulangerie) | Pono va chercher les images à la place de l'agent et les dépose dans le dépôt ; le réseau du sandbox reste fermé |
| Même échange                               | Ordre : tes photos d'abord, puis banques libres (gratuites, avec crédits), puis génération (payante à l'image)   |
| Même échange                               | Un outil de Pono, pas une fonction d'un agent : marche avec Claude Code comme avec Codex                         |
| ROADMAP 018b                               | « images du site : photos de la personne, banques libres, génération ; fichier des crédits dans le dépôt »       |
| D-030 (018)                                | La qualité vient de la méthode (section `quality`) ; aucune règle de qualité dans le code                        |
| Mémoire « coûts »                          | La personne ne voit aucun montant ; les coûts sont pour l'administration                                         |
| Mémoire « assistant d'abord »              | Tout se fait depuis le chat ; la console est une autre porte ; Pono ne bloque jamais                             |
| Règles Kete §6                             | Confidentialité : données gardées, sous-traitants réels                                                          |

## 2. Choix de cette spec

| Point                 | Choix                                                                                                                                                            | Pourquoi                                                                                                |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Banque libre          | Openverse (catalogue ouvert de WordPress) : aucune clé ; licences gardées **CC0, domaine public, CC BY** seulement                                               | Pas de clé à demander ; licence et auteur fournis ; CC BY-SA et NC écartées (partage, usage commercial) |
| Génération            | Cloudflare Workers AI (modèle FLUX.1 schnell), clé centrale de Pono limitée à ce service                                                                         | Compte existant, essai réussi ; un autre fournisseur se branche par le même port                        |
| Photos de la personne | Gardées par Pono (base), réduites à 2000 px, **métadonnées retirées (lieu GPS compris)** ; 24 par projet au plus                                                 | Une photo envoyée dans le chat doit atteindre l'agent ; le sandbox n'a pas de réseau                    |
| Dépôt de photos       | Console : carte « Photos » du projet (envoi, description, retrait). Chat : outil `add_photo` (adresse d'une image, ou fichier joint quand l'assistant le permet) | Assistant d'abord, console comme autre porte                                                            |
| Outils de l'agent     | `find_images` (photos ou banque, aperçus en images), `place_image` (dans le dépôt), `generate_image`                                                             | L'agent voit avant de choisir ; Pono écrit le fichier, jamais l'agent ne télécharge                     |
| Crédits               | `CREDITS.md` à la racine du dépôt, une ligne par image ; pour CC BY, l'agent montre le crédit sur le site                                                        | Exigence de la licence ; traçable dans le dépôt                                                         |
| Méthode               | `quality.images` : sources dans l'ordre (`photos`, `library`, `generate`) ; une méthode peut en retirer                                                          | D-030 : la méthode porte la qualité                                                                     |
| Limite                | 20 images générées par projet et par jour ; refus en une phrase, jamais un blocage du travail                                                                    | Coût central ; la personne ne voit pas de montant                                                       |

## 3. Grille UX (avant tout code d'interface)

| Écran                                        | Qui, quand                                     | Ce qu'il doit dire en 3 s                 | Action principale                              | États                                                        |
| -------------------------------------------- | ---------------------------------------------- | ----------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------ |
| Carte « Photos » du projet (console, bureau) | la personne, avant ou pendant une spec         | « tes photos servent au site ; n sur 24 » | Ajouter des photos                             | vide (phrase + bouton), envoi en cours, liste, erreur, plein |
| Même carte, téléphone 390 px                 | la personne, photo prise au téléphone          | idem, grille 2 colonnes                   | Ajouter (ouvre l'appareil photo ou la galerie) | idem                                                         |
| Une photo                                    | —                                              | l'image et sa description                 | écrire la description, retirer (confirmation)  | description vide : « Sans description »                      |
| Chat, `add_photo`                            | l'assistant, quand la personne donne une photo | « Photo ajoutée au projet (n sur 24) »    | —                                              | adresse refusée, trop lourde, pas une image, plein           |
| Chat, `project_status`                       | l'assistant                                    | « Photos : n » et le lien de la carte     | —                                              | aucune photo : dit où en ajouter                             |

Mode Impeccable : Operate. Style de la console (Nettio, accent indigo), aucune nouvelle couleur.

## 4. Critères (écrits avant l'essai, chacun réussi / échoué)

| #   | Critère                                                                                                                                                                                         |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Méthode : `quality.images` lu (défaut : les trois sources) ; une valeur fausse donne une phrase ; les six méthodes de base l'ont                                                                |
| C2  | Photos : envoi par la console (fichier) et par le chat (adresse https publique) ; réduites, métadonnées retirées, 24 au plus ; adresse privée ou locale refusée                                 |
| C3  | Photos : liste, description modifiable, retrait ; RLS (un autre compte ne voit rien) ; testé sur une vraie base                                                                                 |
| C4  | `find_images` : photos du projet et banque libre (licences CC0, domaine public, CC BY seulement), avec aperçus en images et licence ; source absente de la méthode refusée en une phrase        |
| C5  | `place_image` : l'image arrive dans le dossier du travail au chemin donné (chemin hors dépôt refusé), et une ligne dans `CREDITS.md` (auteur, licence, lien)                                    |
| C6  | `generate_image` : image générée écrite au chemin, ligne de crédit, limite par jour qui répond en une phrase                                                                                    |
| C7  | Consigne à l'agent : utiliser ces outils, jamais dessiner une photo en SVG, pas de texte dans une image générée, crédit visible pour CC BY                                                      |
| C8  | Console : carte « Photos » (bureau, téléphone, fr, en, vide, liste) ; chat : `project_status` dit les photos                                                                                    |
| C9  | Confidentialité : photos et métadonnées retirées, sous-traitants (génération, banque) écrits avec des faits vérifiés, fr et en                                                                  |
| C10 | Textes fr et en, aucun texte en dur, aucun nom de fournisseur hors des adaptateurs et des pages légales                                                                                         |
| C11 | Essai réel : une spec d'un projet d'essai, construite par l'agent dans le sandbox, avec une photo de la personne, une photo libre créditée et une image générée ; le site les montre (captures) |
| C12 | CI verte                                                                                                                                                                                        |
