# 033 — migrate-v2

## Le validé relu

- ROADMAP P2 : « 033 migrate-v2 : script unique de migration des données de la v2, essayé à blanc ».
- D-001 : la v3 repart d'un dépôt neuf ; 034 bascule `pono.kete.digital` **seulement sur l'OK de
  l'auteur**, puis arrête la v2.
- Règle : jamais de modification de la production sans OK ; secrets jamais affichés.
- 022 : importer un dépôt existant (projet `origin = imported`, fichiers Pono manquants sur staging).

## Analyse (lue dans la base de la v2, en lecture seule, le 21 décembre)

| Donnée de la v2                | Nombre                                                                                      | Ce qu'elle devient                                                                        |
| ------------------------------ | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| personnes                      | 1 (l'auteur)                                                                                | le compte v3 se crée à la première connexion GitHub : rien à copier                       |
| projets                        | 8, tous des dépôts `Jean-claude21/…` créés depuis un gabarit, dont 4 essais visibles au nom | importés par le chemin de 022, chacun avec ses bases neuves                               |
| hébergement                    | 2 projets sur Netlify                                                                       | attend le choix de 025 ; le script le signale, ne le recopie pas                          |
| agents reliés, clés, variables | scellés avec la clé de la v2                                                                | **non migrés** : la personne les redonne dans la v3 (la v3 ne lit jamais la clé de la v2) |
| journal, mesures, tâches       | ~10 000 lignes                                                                              | non migrés : historique propre à la v2, gardé tant qu'elle n'est pas arrêtée              |

**Dit franchement** : avec une personne et huit projets, dont la moitié d'essais, un gros script
n'apporte presque rien ; l'import 022 fait l'essentiel. La spec reste courte : un plan lu, puis un
import qui passe par l'API de la v3.

## Choix

1. `apps/server/src/migrate-v2.ts` : lit la v2 en transaction **lecture seule**, lit la v3, écrit
   le plan : par personne (compte v3 présent ou à créer par connexion) et par projet (déjà dans la
   v3, à importer, hébergement à reprendre). Aucun secret, aucune adresse dans la sortie.
2. `--apply --only=<dépôts>` : importe les projets choisis par la route d'import de la v3 (le même
   code que la console), avec une session de 10 minutes créée pour le compte ; jamais lancé avant
   l'OK de 034.
3. Le calcul du plan est une fonction pure, testée.

## Critères (réussi / échoué)

| #   | Critère                                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------ |
| C1  | Le plan dit pour chaque projet : déjà dans la v3, à importer, ou compte v3 absent ; il signale l'hébergement à reprendre |
| C2  | La lecture de la v2 refuse toute écriture (transaction lecture seule, prouvée par un test)                               |
| C3  | `--apply` n'importe que les dépôts nommés, passe par la route d'import, et un dépôt déjà présent est sauté               |
| C4  | Aucun secret ni adresse dans la sortie                                                                                   |
| C5  | Essai à blanc réel sur la v2 de production : plan écrit, rien modifié dans la v2 ni dans la v3                           |
| C6  | `pnpm check` et suite complète verts                                                                                     |
