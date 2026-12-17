# 002 — Socle : plateforme et design

**Phase** : P0 · **Branche** : `002-platform` · **Décisions** : D-010, D-011 · **Date** : 2026-12-17

## Pourquoi

Toutes les features qui suivent écrivent en base et montrent des écrans. Avant elles, il faut :
une base où un compte ne peut **pas** voir les données d'un autre, même si le code oublie un
filtre ; un journal dont on ne peut rien effacer ; des migrations sûres ; et l'apparence validée de
Nettio, pour que chaque écran futur parte du bon style.

## Ce qui est livré

1. Migrations : fichiers `.sql` numérotés par paquet ou feature, appliqués une fois, chacun dans sa
   transaction, sous verrou ; un fichier modifié après coup arrête tout. `pnpm migrate`.
2. Portée : `withAccount` et `withSystem` ; RLS activée et forcée ; contrôle d'architecture qui
   refuse une table sans RLS forcée.
3. Journal en ajout seul (`recordJournal`, `readJournal`), protégé par la base elle-même.
4. Journalisation JSON du serveur qui masque les secrets et les identifiants des adresses de base.
5. Refus de démarrer en production avec un rôle qui contourne la RLS.
6. `packages/design` : feuille de Nettio, accent indigo, polices, icônes, thème choisi par la
   personne ; console : coque de Nettio, choix de langue et de thème en haut de l'écran.

## Grille UX (écran d'accueil de la console)

| Question                    | Réponse                                                               |
| --------------------------- | --------------------------------------------------------------------- |
| Qui arrive ici, pour quoi ? | La personne qui ouvre la console ; aujourd'hui rien d'autre à faire   |
| Que voit-elle d'abord ?     | Le nom de Pono, la page « Accueil », la phrase de la ligne directrice |
| Langue et thème             | En haut, toujours visibles ; gardés un an (cookie)                    |
| Téléphone                   | Barre latérale masquée ; « Pono » en haut, il mène à l'accueil        |
| Ce qui n'existe pas encore  | Rien n'est promis : « Cette version est en construction. »            |

## Critères (écrits avant l'exécution)

| #   | Critère                   | Réussi si                                                                               |
| --- | ------------------------- | --------------------------------------------------------------------------------------- |
| C1  | Migrations idempotentes   | Premier passage : un fichier appliqué ; second : aucun                                  |
| C2  | Migration figée           | Un fichier modifié après application fait échouer le passage                            |
| C3  | Migration atomique        | Un fichier en erreur ne laisse aucune table à moitié créée                              |
| C4  | Journal en ajout seul     | `update`, `delete`, `truncate` refusés, même pour le propriétaire                       |
| C5  | Comptes isolés            | Un compte ne lit que ses lignes, ne peut écrire au nom d'un autre ; hors portée : rien  |
| C6  | Rôle qui contourne la RLS | Détecté ; la production refuse de démarrer, le développement avertit                    |
| C7  | Secrets masqués           | Clés sensibles et identifiants d'une adresse de base absents de la ligne écrite         |
| C8  | Table sans RLS forcée     | Le contrôle d'architecture la refuse                                                    |
| C9  | Design de Nettio          | Feuille identique à celle de Nettio sauf l'accent ; arrondis 2, 3 et 4 px               |
| C10 | Langue et thème           | Au clic : thème appliqué et gardé au rechargement, « Auto » suit l'appareil, EN traduit |
| C11 | Captures                  | Ordinateur et téléphone, clair et sombre, français et anglais                           |
| C12 | CI verte                  | Job `check` vert sur la PR, tests sur vraie base compris                                |
