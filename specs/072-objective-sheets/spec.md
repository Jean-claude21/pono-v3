# 072 — Raconter son projet, et l'objectif en fiche

Une personne dit ce qu'elle veut obtenir. Pono en déduit ce qu'il faut construire, le chiffre à améliorer, ce qui ne doit pas se dégrader, ce qu'il faut compter et avec quel outil. Elle corrige un résumé au lieu de remplir un formulaire, puis touche une maquette avant tout code.

## Ce qui est livré

1. **Des fiches d'objectif, en données** (`features/objectives/base/*.yaml`). Une fiche dit : ses mots, la méthode qui va avec, trois questions avec un conseil, les buts possibles, les garde-fous, les indices, ce que l'application doit compter, les outils qui peuvent aider, le rythme, le volume minimum, les critères de base et ce que l'agent peut changer.
2. **Le nouveau projet en conversation** : raconter, répondre à trois questions au plus, corriger le résumé.
3. **Le style et la maquette** : le projet créé demande un logo, des couleurs, des photos ou un site aimé, tout facultatif, puis fait construire une maquette cliquable.
4. **L'objectif gardé** dans le projet et dans son dépôt (`.pono/objective.yaml`), lu par l'agent, montré dans l'onglet Objectif avant la mise en ligne.
5. **Le même parcours dans l'assistant**, par `frame_project` et `start_project`.

## Critères, écrits avant le travail

| N°  | Critère                                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | « Une page qui vend mon cours » : Pono propose un but, ce qui le compte et des critères, sans une seule question technique           |
| C2  | Sans outil relié, Pono dit lequel relier et quand, et propose une façon de compter qui ne demande rien                               |
| C3  | Trois questions au plus, une à la fois, chacune avec un conseil, « choisis pour moi » et une réponse libre                           |
| C4  | Tout ce que montre le résumé se change ; ce que la personne a demandé est marqué « Toi » et part tel quel vers l'agent               |
| C5  | Une phrase qu'aucune fiche ne reconnaît est dite ; la fiche générale demande ce qui montrera que ça marche                           |
| C6  | Le résumé suit la réponse sur le but : un autre but change le chiffre, les garde-fous et l'outil                                     |
| C7  | Le projet créé garde l'objectif, et le dépôt le contient ; l'agent reçoit le but, les garde-fous et ce qu'il doit compter            |
| C8  | La maquette vient avant le code : première spec, cliquable, sans base ni compte ; rien d'autre ne démarre avant le « oui »           |
| C9  | Logo, couleurs, photos et site aimé sont demandés juste avant la maquette et restent facultatifs ; ce qui est provisoire est rappelé |
| C10 | Ajouter une fiche ne demande qu'un fichier : un test ajoute une fiche et la retrouve partout                                         |
| C11 | Une fiche mal écrite est refusée par les tests, avec la ligne fautive                                                                |
| C12 | L'ancien réglage reste : niveau, point de départ, base de données et import                                                          |
| C13 | Le parcours marche au clavier, à 390 et 1440 pixels, en français et en anglais ; rien n'est perdu si l'onglet se recharge            |
| C14 | Un vrai projet, sur la version de test, va de la phrase à la maquette                                                                |

## Hors du champ

- Démarrer la boucle de résultat depuis la fiche, surveiller les garde-fous et proposer un retour (074).
- Les consignes en phrases (073).
