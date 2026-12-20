# 022 — importer un dépôt existant

Branche `022-import-project`, tirée de `staging` le 2026-12-20. Feuille de route : P1.

## 1. Ce qui est déjà validé (relu avant d'écrire)

| Source                   | Ce qui est validé                                                                                                     |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| structure-a-valider (v3) | « Importer un dépôt existant : garder tes projets existants » ; outils v2 `launch_project`, `adopt_project` regroupés |
| D-007                    | Import d'un dépôt retenu dans la feuille de route                                                                     |
| D-025 (013d)             | Les projets créés avant n'ont pas de CI : « la pose sur un projet existant viendra avec 022 »                         |
| D-015, D-018             | Le dépôt reste dans le compte de la personne ; Pono pousse lui-même, l'agent n'a aucun identifiant                    |
| D-026 (014)              | `brief.md`, `.pono/plan.yaml`, `DECISIONS.md`, `LEARNINGS.md`, `AGENTS.md` lus par Pono et l'agent                    |
| Garder l'existant        | Rien du dépôt de la personne n'est effacé ni réécrit                                                                  |
| Assistant d'abord        | Tout se fait depuis le chat ; la liste d'outils reste courte                                                          |

## 2. Analyse de l'existant

- Aujourd'hui Pono ne sait que **créer** un dépôt vide. Une personne qui a déjà un site ou une
  application sur GitHub ne peut pas le confier à Pono.
- La création suit sept étapes reprenables (dépôt, fichiers de départ, CI, `staging`, protection,
  deux bases). Tout suppose une branche `main` (production) et une branche `staging`.
- Les fichiers de départ sont écrits directement sur `main` d'un dépôt vide.

Personas :

| Persona                                    | Ce qu'il veut                                     | Ce qui bloque                             |
| ------------------------------------------ | ------------------------------------------------- | ----------------------------------------- |
| Awa, son site vitrine existe déjà, chat    | « Reprends mon site et ajoute une page tarifs »   | Pono ne connaît que les dépôts qu'il crée |
| Marc, développeur, dépôt avec sa propre CI | Garder sa CI, ses fichiers, sa branche par défaut | Peur que Pono écrase ou réécrive          |
| L'agent                                    | Trouver brief, plan, décisions dans le dépôt      | Absents d'un dépôt importé                |

## 3. Choix

1. **Choisir un dépôt du compte** : la console et le chat listent les dépôts que l'application de
   Pono peut gérer (droit d'administration), sauf ceux déjà dans Pono. On importe par nom.
2. **Rien n'est effacé ni réécrit** : Pono ajoute seulement ce qui manque.
   - `main` : créée depuis la branche par défaut si elle n'existe pas (aucune autre branche touchée).
   - `staging` : créée depuis `main` si elle manque.
   - Fichiers de Pono (`brief.md`, `.pono/plan.yaml`, `DECISIONS.md`, `LEARNINGS.md`, `AGENTS.md`) :
     **seulement ceux qui manquent**, en un commit sur `staging` (pas sur `main` : la production
     change à la prochaine mise en production, sur la parole de la personne).
   - CI : le contrôle générique de Pono est posé sur `staging` **seulement si le dépôt n'a aucun
     workflow** ; sinon sa CI est gardée telle quelle.
3. **Ce qui change, dit avant** : `main` et `staging` n'acceptent plus que des PR (protection), et
   deux bases (production, staging) sont créées chez Pono. L'écran et le chat le disent avant le
   bouton.
4. **Mêmes étapes reprenables** que la création, dans l'ordre de l'import ; le projet garde son
   origine (`imported`) pour la suite (la 022b ne proposera jamais d'effacer un dépôt importé sans
   le demander).
5. **Chat** : pas de nouvel outil. `list_projects` avec `importable: true` liste les dépôts ;
   `start_project` avec `repository` importe au lieu de créer.

## 4. Grille UX (page « Nouveau projet », onglet « Importer un dépôt »)

| Question                       | Réponse de l'écran                                                           |
| ------------------------------ | ---------------------------------------------------------------------------- |
| Lequel de mes dépôts ?         | Liste des dépôts (nom, privé ou public, description), filtre par nom         |
| Que va faire Pono ?            | Encadré « Ce que Pono ajoute / ce qui change » avant le bouton               |
| Et si un fichier existe déjà ? | « Rien n'est effacé ni réécrit : seuls les fichiers manquants sont ajoutés » |
| Où en est l'import ?           | La même page de progression que la création (étapes cochées)                 |
| Téléphone                      | Une colonne, liste pleine largeur, aucun débordement                         |

## 5. Critères (chacun réussi / échoué)

| #   | Critère                                                                                                     |
| --- | ----------------------------------------------------------------------------------------------------------- |
| C1  | La console et le chat listent les dépôts importables (administrables, pas déjà dans Pono)                   |
| C2  | Importer un dépôt crée le projet (origine `imported`) et suit ses étapes ; une étape ratée se reprend       |
| C3  | `main` et `staging` existent après l'import ; aucune autre branche n'est touchée                            |
| C4  | Seuls les fichiers de Pono manquants sont ajoutés, sur `staging` ; un fichier existant n'est jamais réécrit |
| C5  | Le contrôle de Pono n'est posé que si le dépôt n'a aucun workflow ; sinon la CI existante est gardée        |
| C6  | Un dépôt inconnu, sans droit d'administration ou déjà dans Pono est refusé avec un message précis           |
| C7  | L'écran dit avant le bouton ce que Pono ajoute et ce qui change (protection, bases)                         |
| C8  | Fr et en, bureau et téléphone, aucun débordement ; aucun texte en dur ; confidentialité à jour              |
| C9  | Essai réel : un vrai dépôt existant importé, une spec construite dessus jusqu'à la PR                       |
| C10 | CI verte                                                                                                    |
