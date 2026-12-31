# 071 — Rapport

| N°  | Verdict | Preuve                                                                                                                    |
| --- | ------- | ------------------------------------------------------------------------------------------------------------------------- |
| C1  | réussi  | La liste « Où va chaque chose », parcourue écran par écran ; les vues restent les mêmes composants                        |
| C2  | réussi  | `places.test.ts`, et onze anciennes adresses ouvertes dans un navigateur, dont `/roadmap` et `#checks`                    |
| C3  | réussi  | Ctrl+B, puis rechargement : 49 pixels avant et après. Le choix est lu avant l'affichage                                   |
| C4  | réussi  | Ctrl+K, recherche, flèche, Entrée ; Échap rend le focus à la carte de départ                                              |
| C5  | réussi  | « Technique » gardé après rechargement ; les numéros n'apparaissent que là                                                |
| C6  | réussi  | `columns.test.ts` : chaque état de l'ancien tableau a une place, et une seule                                             |
| C7  | réussi  | `proofs/work-open-1440.png` ; Échap ferme et rend le focus                                                                |
| C8  | réussi  | Chaque point de couleur est suivi d'un mot ; un projet garde sa couleur partout                                           |
| C9  | réussi  | `design.test.ts` calcule le contraste des couleurs de texte, en clair et en sombre                                        |
| C10 | réussi  | Dix-sept pages à 1440 et 390 pixels, moitié en français, moitié en anglais ; cinq pages à 768 et 1024 : aucun débordement |
| C11 | réussi  | Un bloc replié le reste après rechargement                                                                                |
| C12 | réussi  | Un projet sans version en ligne dit où il en est et propose la mise en ligne                                              |

**Trouvé en route.** Une ancienne adresse avec une ancre la perdait en changeant d'onglet : corrigé. Les logos d'agents étaient coupés
dans « Ton usine » à partir de trois agents : corrigé. Des textes nommaient encore les anciens onglets : corrigés.

**Limite.** Les captures viennent d'une base d'essai locale, avec des données inventées.
