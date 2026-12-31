# 070 — La boucle de qualité

**Pourquoi.** Aujourd'hui un défaut repart à l'agent deux fois au plus, un critère incertain n'est jamais repris, et la personne ne voit
pas les passages. La boucle doit continuer seule tant qu'elle progresse, et s'arrêter dès qu'elle tourne en rond.

## Ce qui change

- Après chaque passage, Pono compte les points ouverts : critère échoué, critère incertain, défaut grave, contrôle rouge.
- Tant qu'il en reste, l'agent repart sans clic, cinq corrections au plus (`passes` dans la méthode).
- Deux passages de suite sans progrès : arrêt, et Pono dit ce qui bloque.
- La personne voit les passages sur la page de la spec ; l'assistant peut les lire.

## Critères, écrits avant le travail

| N°  | Critère                                                                                                             |
| --- | ------------------------------------------------------------------------------------------------------------------- |
| C1  | Un critère échoué, un critère incertain ou un défaut grave fait repartir l'agent sans clic                          |
| C2  | Cinq corrections au plus ; la méthode peut en dire moins, ou zéro                                                   |
| C3  | Deux passages de suite sans progrès : l'agent ne repart pas, la personne est prévenue une fois avec ce qui bloque   |
| C4  | Un critère de la personne n'est jamais retiré ni affaibli : les critères jugés sont ceux de Pono, pas ceux du dépôt |
| C5  | Un passage interrompu puis repris n'est pas compté deux fois                                                        |
| C6  | « Oui », « change » et « abandonne » restent possibles à tout moment ; un mot de la personne rouvre la boucle       |
| C7  | Une étape en « avertit » ne fait rien repartir                                                                      |
| C8  | Les passages se lisent sur ordinateur et téléphone, en français et en anglais                                       |

## Hors du champ

La boucle de résultat (chiffres mesurés en ligne) vient après.
