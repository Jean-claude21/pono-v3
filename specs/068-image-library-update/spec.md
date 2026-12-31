# 068 — Mise à jour de la bibliothèque d'images

**Pourquoi.** L'audit des paquets signale trois alertes graves sur `sharp` 0.34.5. Pono réduit avec lui des images qui viennent
d'internet ou d'une personne : la correction passe avant toute nouvelle fonction.

## Critères, écrits avant le travail

| N°  | Critère                                                                                                         |
| --- | --------------------------------------------------------------------------------------------------------------- |
| C1  | `pnpm audit --prod` ne signale plus aucune alerte grave ni critique                                             |
| C2  | Les mêmes images donnent les mêmes dimensions, le même format et des couleurs proches (écart moyen < 2 sur 255) |
| C3  | Une image tournée reste redressée ; ses métadonnées, lieu compris, sont retirées                                |
| C4  | Un fichier qui n'est pas une image est refusé                                                                   |
| C5  | La suite complète et la CI sont vertes ; le serveur déployé démarre et répond                                   |

## Hors du champ

Aucune nouvelle fonction d'image, aucun changement d'écran.
