# 027b — quota-wait

## Le validé relu

- 027 (D-044, point 4) : « une attente de limite d'agent n'est pas une attente : Pono reprend seul ».
- 013b, 024 : devant une limite, l'écran dit à la personne de relancer avec « changer ».
- ROADMAP P3 : la reprise à la remise à zéro du quota est la spec 037, **pas encore faite**.

## Constat

Le point 4 de D-044 est faux. Rien ne relance un travail en `waiting_quota` : la spec 014
d'essai-j2, arrêtée le 21 décembre à 03 h 12 UTC avec une limite levée à 05 h 34 UTC, était
toujours arrêtée le 22 décembre à 01 h. Depuis 027, elle n'apparaissait plus dans « À décider » et
aucun e-mail ne partait.

## Choix

1. Une spec en cours dont le dernier travail attend la limite est une attente, de type `limit`,
   distincte de « Arrêtée » : l'agent n'a pas échoué.
2. Elle dit à partir de quand relancer (`resumesAt`), sur l'accueil et dans l'e-mail (heure UTC).
3. Un seul e-mail, au moment de l'arrêt. Pas de rappel à la levée : il faudrait une minuterie, et
   037 fera mieux en relançant.

## Grille UX

| Question             | Réponse                                                     |
| -------------------- | ----------------------------------------------------------- |
| Ce qu'on comprend    | puce « Limite atteinte », puis « à relancer à partir du … » |
| Où mène la ligne     | la page de la spec, où « changer » relance l'agent          |
| Ce qui ne change pas | l'ordre, les autres types, l'interrupteur                   |

## Critères (réussi / échoué)

| #   | Critère                                                                                  |
| --- | ---------------------------------------------------------------------------------------- |
| C1  | Une spec arrêtée par la limite est listée `limit`, avec sa date ; sans date connue aussi |
| C2  | Un e-mail part une fois, en fr puis en, avec la date                                     |
| C3  | Un travail en cours ou en vérification reste absent de la liste                          |
| C4  | Accueil bureau et téléphone, fr et en, sans débordement                                  |
| C5  | `pnpm check`, tests et CI verts ; D-044 corrigée                                         |
