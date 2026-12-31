# 076 — Rapport

Essai en cours. Chaque défaut trouvé est corrigé dans Pono, jamais dans l'application.

## Trouvé et corrigé

| Défaut                                                                                                                   | Correction                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| La page d'une spec disait « dis à l'agent quoi faire » alors que Pono venait de le renvoyer au travail, et restait figée | L'état ne demande plus rien pendant le départ, et la page suit les mouvements par un flux en mémoire |
| Un parcours ne se jouait qu'au format ordinateur : « sur téléphone » restait un doute à chaque passage                   | `device: phone` dans les parcours, expliqué à l'agent                                                |
| Le vérificateur doutait du style et du prix, sans avoir lu ce que la personne avait demandé                              | Il lit la demande, comme une donnée                                                                  |
| Un critère de la maquette portait sur l'organisation du code, invisible sur une capture                                  | Retiré des critères, gardé dans la demande                                                           |
| Une vérification locale était refusée comme un accès extérieur : la règle coupait la commande sur un `                   | ` placé dans un nom de fichier                                                                       | La commande est lue comme un shell la lit, guillemets et sous-commandes compris ; au moindre doute, elle reste refusée |
| Après ce refus, l'agent disait « fini » et le travail restait sans suite                                                 | Pono lui dit de continuer sans la commande, trois fois au plus                                       |
| Un seul appel pendant que l'API ne répond pas arrêtait toute la console                                                  | L'appel reçoit une réponse 502, la console continue                                                  |
| Une coupure montrait « Something went wrong! fetch failed »                                                              | Une page lisible, en français et en anglais, avec « Réessayer »                                      |
| En affichage Simple, les notes internes de l'agent apparaissaient en anglais                                             | Elles sont dans l'affichage Technique, mises en forme                                                |

## Gestes de la personne pendant l'essai

- « Oui, je garde » sur la maquette (spec 001).
- « Oui, construis » sur la spec 002, proposée par Pono.
- « Continue là où tu t'es arrêté et termine les pages. » : nécessaire à cause du refus ci-dessus, avant sa correction.
