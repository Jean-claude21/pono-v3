# 076 — La preuve sur une vraie application

Une application d'essai naît d'une phrase, est construite par un agent, mise en ligne, puis améliorée deux fois par la boucle. Tout ce qui casse en chemin est corrigé dans Pono, jamais à la main dans l'application.

## Comment l'essai est fait

- L'instance locale de Pono, avec de vrais services : dépôt, base, hébergeur, sandbox et agent.
- Un projet créé pour l'essai et rien d'autre. Aucun projet existant n'est touché.
- **Le temps est avancé.** Une mesure dure 7 jours : les dates de mise en ligne et les visites de l'essai sont reculées dans les données. Le moteur, ses règles et ses textes ne changent pas. Le rapport dit ce qui est simulé.

## Critères, écrits avant l'essai

| N°  | Critère                                                                                                                                          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | Une phrase donne une proposition de but, d'indicateur et d'outil, sans question technique                                                        |
| C2  | La maquette cliquable est montrée avant le code, et la personne dit « oui »                                                                      |
| C3  | L'agent construit la première version ; un critère échoué ou incertain le fait repartir sans clic                                                |
| C4  | Rien n'est en ligne avant le « oui » ; après, l'adresse publique répond                                                                          |
| C5  | Le but démarre seul à la première mise en ligne, avec ses garde-fous                                                                             |
| C6  | Premier tour : Pono propose un seul changement, l'agent le construit, il est mis en ligne, mesuré, et reçoit un verdict                          |
| C7  | Deuxième tour : pareil, avec une baisse ; Pono propose de revenir en arrière, la version d'avant est resservie, et une spec retire le changement |
| C8  | « Donner mon avis » marche sur le site en ligne, et l'avis arrive dans Pono                                                                      |
| C9  | Aucune réparation à la main dans le code de l'application                                                                                        |
| C10 | L'essai est refaisable : chaque étape est décrite dans le rapport, avec ce qui a été simulé                                                      |

## Hors du champ

- De vrais visiteurs pendant deux vraies semaines.
