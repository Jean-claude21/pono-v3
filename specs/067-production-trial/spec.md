# 067 — Ce que le premier projet en production a montré

Le premier projet créé en production (`specs/034-switchover/trial.md`) a montré des défauts que les
tests ne voyaient pas. Cette spec les corrige, sans ajouter de fonctionnalité.

## Défauts

1. **La carte du sandbox parle d'un jeton gardé par Pono**, alors que la connexion à l'agent se fait
   dans le projet et reste dans le sandbox (spec 063).
2. **Sur un téléphone, le texte d'un critère jugé est écrasé** : la liste passe sur une colonne, mais
   les captures restent placées dans la deuxième, qui prend toute la largeur.

## Critères

| #   | Réussi si                                                                                        |
| --- | ------------------------------------------------------------------------------------------------ |
| C1  | La carte du sandbox dit où vit la connexion, en français et en anglais, sans parler de jeton     |
| C2  | À 390 et 726 px, le verdict, le critère, la raison et les captures se suivent sans se chevaucher |
| C3  | À 1280 px, la page des vérifications ne change pas                                               |
| C4  | La suite complète est verte                                                                      |
