# 076 — Rapport

Essai en cours. Chaque défaut trouvé est corrigé dans Pono, jamais dans l'application.

## Trouvé et corrigé

| Défaut                                                                                                                   | Correction                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| La page d'une spec disait « dis à l'agent quoi faire » alors que Pono venait de le renvoyer au travail, et restait figée | L'état ne demande plus rien pendant le départ, et la page suit les mouvements par un flux en mémoire |
| Un parcours ne se jouait qu'au format ordinateur : « sur téléphone » restait un doute à chaque passage                   | `device: phone` dans les parcours, expliqué à l'agent                                                |
| Le vérificateur doutait du style et du prix, sans avoir lu ce que la personne avait demandé                              | Il lit la demande, comme une donnée                                                                  |
| Un critère de la maquette portait sur l'organisation du code, invisible sur une capture                                  | Retiré des critères, gardé dans la demande                                                           |
