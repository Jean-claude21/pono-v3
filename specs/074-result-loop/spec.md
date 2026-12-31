# 074 — La boucle de résultat

Une fois l'application en ligne, Pono suit le but choisi au départ. Il propose un seul changement, le mesure sur une période entière, puis dit s'il faut le garder ou revenir en arrière. Il recommence jusqu'au but, ou jusqu'à une limite.

## Ce qui est livré

1. **Le but démarre seul** à la première mise en ligne d'un projet raconté dans la conversation : son chiffre, sa cible, ses garde-fous, son rythme et son volume minimum viennent de la fiche (072) et de ce que la personne a corrigé.
2. **Les garde-fous** : deux ou trois chiffres qui ne doivent pas se dégrader. Ils sont regardés chaque jour pendant la mesure d'un changement.
3. **Un verdict par changement** : mieux, pareil, moins bien, ou garde-fou touché. Dans les deux derniers cas, Pono propose de revenir en arrière ; la personne décide.
4. **Revenir en arrière** : la version d'avant est resservie tout de suite quand c'est possible, et une spec retire le changement du code, pour qu'il ne revienne pas à la mise en ligne suivante.
5. **Trop peu de visites** : Pono le dit et mesure sur 30 jours au lieu de 7, puis attend.
6. **Une panne d'abord** : aucun changement n'est proposé tant qu'une panne est ouverte.
7. **La boucle dessinée** dans l'onglet Objectif : où elle en est, les garde-fous, les tours et leurs verdicts.
8. **Deux fonctionnalités prêtes** pour les applications : `visits` (un total de visites par jour, sans cookie) et `feedback` (« Donner mon avis »), avec leurs chiffres.

## Critères, écrits avant le travail

| N°  | Critère                                                                                                                                                           |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | À la première mise en ligne d'un projet raconté, son but démarre sans geste, une seule fois ; un but déjà écrit, ou arrêté par la personne, n'est jamais remplacé |
| C2  | Un seul changement est mesuré à la fois, sur la période entière                                                                                                   |
| C3  | Moins de visites que le minimum de la fiche : aucun verdict, Pono le dit et prolonge à 30 jours                                                                   |
| C4  | Le chiffre baisse après un changement : Pono propose de revenir en arrière et n'affirme pas que le changement en est la cause                                     |
| C5  | Un garde-fou se dégrade : Pono le dit et propose de revenir en arrière, même si le but monte                                                                      |
| C6  | Un garde-fou déjà dégradé avant le changement n'accuse pas ce changement                                                                                          |
| C7  | Revenir en arrière est toujours le choix de la personne ; après son « oui », la version d'avant est servie et une spec retire le changement                       |
| C8  | Une panne ouverte passe avant le but : aucun essai nouveau, et Pono dit pourquoi                                                                                  |
| C9  | La boucle s'arrête au but, à la limite de tours, de date ou de minutes par semaine                                                                                |
| C10 | Un but sans garde-fou ni minimum, écrit avant cette spec, se comporte comme avant                                                                                 |
| C11 | L'onglet Objectif montre la boucle dessinée, l'étape en cours, les garde-fous et le verdict de chaque tour, à 390 et 1440 pixels, en français et en anglais       |
| C12 | Le même choix (garder ou revenir) dans l'assistant                                                                                                                |
| C13 | `visits` ne garde ni cookie, ni adresse, ni personne, et ne compte pas les robots connus ; `feedback` limite les envois et ne montre rien en public               |
| C14 | Les deux fonctionnalités prêtes passent leurs tests sur une vraie base                                                                                            |

## Hors du champ

- La faille de sécurité d'un paquet, qui passe aussi avant le but (075).
- Deux tours complets sur une vraie application en ligne (076).
