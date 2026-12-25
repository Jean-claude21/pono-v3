# 056 — rapport

## Ce qui change

Un nouvel onglet « Usine » dessine le chemin d'une demande : ce qui la réveille, le tri, la spec, les deux « Ton oui », la
construction, les cinq contrôles, le test, la mise en ligne et la mesure. On touche une étape pour la régler.

## Critères

| #   | Résultat | Preuve                                                                                                                             |
| --- | -------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| C1  | réussi   | `proofs/factory-d.webp`, `plan-cut-l.webp`, `check-t-en.webp`, `factory-p.webp`                                                    |
| C2  | réussi   | essai à l'écran : modèle « Application critique », puis une étape changée, puis rechargement                                       |
| C3  | réussi   | test sur une vraie base ; `proofs/plan-cut-spec.webp`                                                                              |
| C4  | réussi   | tests : un but et une boucle, coupés puis rallumés                                                                                 |
| C5  | réussi   | essai au clavier pour la panne, dans les deux sens ; l'issue écrit le réglage de 049, déjà testé                                   |
| C6  | réussi   | essai à l'écran des trois niveaux ; leurs effets sont testés en 035 et 057                                                         |
| C7  | réussi   | test ; essai avec deux agents reliés : ordre inversé, puis remis                                                                   |
| C8  | réussi   | essai de charge et contrôles du dépôt dans l'usine ; `?tab=settings#checks` ouvre l'usine                                          |
| C9  | réussi   | clavier seul (Entrée, Espace, Échap, retour du focus), noms avec état, 1920, 1366, 1024, 390, clair et sombre, français et anglais |
| C10 | réussi   | test de l'outil `autonomy`                                                                                                         |
| C11 | réussi   | types, règles, textes, format, Impeccable, tests ; la CI juge la pull request                                                      |

## Trouvé pendant l'essai

- Le panneau ouvert cachait des contrôles sur un écran moyen : Échap ou un clic à côté le ferme.
- Au téléphone, l'onglet ouvert pouvait être hors de l'écran : la rangée d'onglets se place maintenant dessus.

## Différences avec la maquette

- « Mesure » dit « À la date du but », pas « Après 7 jours » : la durée dépend du but.
- « Faire le bilan seulement » (035) apparaît seulement s'il est déjà choisi.
- La phrase du tri dit les vraies règles : qui l'a écrit, si c'est déjà arrivé, si trop de travail attend.

## Pas prouvé

- Une demande suivie d'un bout à l'autre sur cet écran avec un vrai agent : l'adresse publique de développement est limitée.
- L'interrupteur « Une issue » n'a pas été essayé avec un vrai message de GitHub sur cet écran.
