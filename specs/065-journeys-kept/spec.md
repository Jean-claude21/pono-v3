# 065 · Un parcours illisible n'efface plus les autres

## Pourquoi

Essai du 2026-12-28 (spec 002 de `essai-en-ligne`) : l'agent a écrit cinq parcours justes pour prouver un texte de 281 caractères. Deux
dépassaient la longueur permise pour un texte (200), que rien ne lui disait. Pono a jeté les cinq, et le vérificateur a rendu
« 0 critère prouvé sur 5 ». L'agent a aussi laissé le critère « au clavier » sans preuve : aucun geste ne tape une touche.

## Critères

| #   | Critère                                                                                                                           |
| --- | --------------------------------------------------------------------------------------------------------------------------------- |
| J1  | un texte saisi va jusqu'à 2 000 caractères, un texte cherché jusqu'à 500                                                          |
| J2  | un parcours illisible est écarté seul, avec sa raison ; les autres sont joués                                                     |
| J3  | un geste `press` tape une touche (Tab, Entrée, Espace, Échap, flèches) ou un texte dans le champ qui a le focus, avec une capture |
| J4  | l'agent connaît ces limites et ces gestes avant d'écrire                                                                          |
| J5  | en ligne, sur la même spec : les critères passent d'« incertain » à une réponse montrée                                           |
