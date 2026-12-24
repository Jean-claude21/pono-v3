# 053 — rapport

## Ce qui change

L'Accueil s'ouvre sur un tableau de tous les projets : Prévu, En cours, À toi, Livré, Effet. Chaque projet a le même tableau dans
son onglet Specs. Une carte ouvre un panneau à droite, où la personne lit, décide, date, met en pause ou écrit à l'agent, sans
changer de page.

## Critères

| #   | Résultat | Preuve                                                                                                      |
| --- | -------- | ----------------------------------------------------------------------------------------------------------- |
| C1  | réussi   | tests : chaque état possible dans une seule colonne                                                         |
| C2  | réussi   | test : mêmes attentes que « À décider » ; dans la console, le compte suit la réponse                        |
| C3  | réussi   | tests : autre compte, un seul projet, projet introuvable                                                    |
| C4  | réussi   | tests : version en ligne et essais lus                                                                      |
| C5  | réussi   | tests : le mot part au tour suivant, avant la relecture, un second s'ajoute ; pas essayé avec un agent réel |
| C6  | réussi   | tests ; dans la console : date passée refusée, date gardée, date retirée                                    |
| C7  | réussi   | tests ; les fichiers d'une vraie pull request                                                               |
| C8  | réussi   | 14 gestes rejoués dans un navigateur ; la pause, elle, n'a été faite sur aucun agent réel                   |
| C9  | réussi   | Échap rend le focus à la carte ; filtre par projet ; « Voir les 12 autres »                                 |
| C10 | réussi   | 1920, 1366, 1024 et 390 : aucun débordement, clair et sombre, français et anglais                           |
| C11 | réussi   | l'ancienne adresse du Plan mène au tableau du projet, aux quatre tailles                                    |
| C12 | réussi   | projets d'essai réels et leur pull request : images, critères, fichiers, journal                            |
| C13 | réussi   | types, règles, textes, format, Impeccable : rien ; 601 tests verts, 2 ignorés ; la CI juge la pull request  |

## Défauts trouvés à la relecture, corrigés

| Défaut                                                        | Correction                                       |
| ------------------------------------------------------------- | ------------------------------------------------ |
| Le panneau attendait GitHub avant de montrer quoi que ce soit | il montre d'abord ce que Pono sait ; `?checks=0` |
| Les preuves se chevauchaient dans le panneau étroit           | un critère sous l'autre                          |
| Deux dates sur une carte prévue                               | seule la date de départ reste                    |
| « Voir les 1 autres »                                         | le singulier                                     |

## Pas prouvé, pas fait

- **Avec un agent réel** : la pause, et le mot lu au tour suivant. Les captures du travail en cours et de l'effet viennent d'un
  compte de démonstration local, rempli à la main.
- Les cartes du tableau dans le chat, « Améliorer », l'usine et les skills à plusieurs fichiers : specs suivantes.
