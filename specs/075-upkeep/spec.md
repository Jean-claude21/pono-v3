# 075 — L'entretien et la feuille de route complète

Une application en ligne vieillit : ses paquets reçoivent des alertes de sécurité et de nouvelles versions. Pono les lit, prépare la correction et le dit. La feuille de route montre tout ce qui fait avancer le projet : ce que chaque spec attend, l'outil qu'il lui faut, et l'entretien.

## Ce qui est livré

1. **Une lecture des paquets par jour**, pour chaque application en ligne : la liste exacte (`package-lock.json`) est lue dans le dépôt, puis comparée aux alertes publiques.
2. **Une faille grave devient une correction proposée** : une spec, avec les paquets, leur gravité et l'alerte publique. Elle passe avant le but.
3. **Un lot d'entretien par mois au plus** : versions anciennes, paquets abandonnés par leurs auteurs, failles légères. Une seule spec, jamais une par paquet.
4. **La personne reste maître** : le réglage « ce que Pono fait d'un problème » vaut aussi ici. Ignorer une alerte la fait taire.
5. **La feuille de route complète** : le but en tête ; pour la phase en cours, ce que chaque spec attend et l'outil à relier ; les phases suivantes restent courtes ; une phase « Entretien » toujours présente.
6. **Dans le plan** : une spec peut porter `after` (les specs à finir avant) et `tool` (l'outil à relier).

## Critères, écrits avant le travail

| N°  | Critère                                                                                                                                                         |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Une vraie alerte publique grave sur un paquet installé devient un problème, puis une spec proposée qui nomme le paquet, sa version et l'alerte                  |
| C2  | La même alerte ne crée jamais deux problèmes ni deux specs, même après un redémarrage                                                                           |
| C3  | Ignorée par la personne, une alerte ne revient pas ; une nouvelle alerte, si                                                                                    |
| C4  | Quand le dépôt ne contient plus la version touchée, le problème se ferme seul                                                                                   |
| C5  | Une faille grave ouverte passe avant le but, comme une panne, et l'écran le dit                                                                                 |
| C6  | Failles légères, versions anciennes et paquets abandonnés vont dans un seul lot, une fois par mois au plus, et ne retiennent pas le but                         |
| C7  | Une lecture par jour et par projet au plus, à l'heure pile ; un service muet ou un dépôt illisible n'ouvre aucun problème et ne dit jamais « à jour »           |
| C8  | Seuls les noms et versions des paquets publics quittent Pono ; un paquet privé n'est jamais envoyé                                                              |
| C9  | Un projet sans `package-lock.json` est dit « non suivi », pas « à jour »                                                                                        |
| C10 | `after` et `tool` sont lus, une spec inconnue dans `after` est signalée, et Pono ne prépare pas une spec dont l'attente n'est pas finie                         |
| C11 | La feuille de route montre le but, les attentes, les outils et l'entretien, à 390 et 1440 pixels, en français et en anglais ; un ancien plan se lit comme avant |
| C12 | L'assistant sait dire l'état des paquets et demander la correction                                                                                              |

## Hors du champ

- Les autres langages et gestionnaires de paquets : Pono crée des applications avec npm.
- Une mise en ligne sans le « oui » de la personne.
