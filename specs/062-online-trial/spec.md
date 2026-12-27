# 062 — online-trial

## But

Prouver en ligne, avec un vrai agent, le parcours qui n'avait été essayé qu'en local : créer un projet, demander, construire, vérifier, mettre
en test, se reposer. Les critères T1 à T12 sont dans `trial.md`, écrits avant l'essai. Ce que l'essai trouve est corrigé ici.

## Trouvé et corrigé

| #   | Constat                                                                                                                             | Critère                                                                                                                           |
| --- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Un projet sans plan dit « ton assistant propose les phases avec toi », sans dire comment le lui demander                            | La vue d'ensemble et le plan donnent la phrase à copier, en français et en anglais, sans débordement                              |
| C2  | Une demande faite dans la console n'a pas de critère : l'agent en écrit dans `spec.md`, Pono ne les lit pas, et personne ne vérifie | Sans critère donné, ceux de `spec.md` sont repris à la livraison et jugés un par un. Ceux de la personne ne sont jamais remplacés |
| C3  | L'agent avait lancé son propre serveur : le verrou de Vite empêchait l'aperçu de Pono de démarrer, et `look` ne disait pas pourquoi | L'aperçu démarre même avec un autre serveur ouvert ; s'il échoue, l'agent reçoit les dernières lignes du journal                  |
| C4  | GitHub a refusé de lancer les contrôles, et le panneau où l'on décide n'en disait rien                                              | Le panneau dit que les contrôles n'ont pas tourné, ou qu'ils sont rouges, avec le lien                                            |
| C5  | Après un second tour, le texte de la PR disait encore ce que l'agent avait écrit au premier                                         | Pono remet à jour son propre texte à chaque livraison, jamais celui de quelqu'un d'autre                                          |
| C6  | « Les 1 phases sont finies »                                                                                                        | Une seule phase se dit au singulier                                                                                               |

## Hors sujet

Mettre un projet en production. Payer les minutes GitHub du compte de la personne : Pono le dit, il ne peut pas le faire.
