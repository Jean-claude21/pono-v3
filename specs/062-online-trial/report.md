# Rapport — 062

## Critères

| #   | Résultat | Preuve                                                                                                                                                        |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | réussi   | `proofs/frame62-*.png` : 1920 et 390 px, français et anglais, sans débordement                                                                                |
| C2  | réussi   | Tests `criteriaIn` et « judges the criteria the agent wrote ». En ligne : six critères repris, quatre réussis et deux incertains, avec captures               |
| C3  | réussi   | Vrai sandbox, autre serveur ouvert sur 3100 : port 3000 sans réponse avec l'ancien script, 200 avec le nouveau. En ligne, l'agent a vu sa page au second tour |
| C4  | réussi   | En ligne : le panneau dit que les contrôles n'ont pas tourné, avec le lien                                                                                    |
| C5  | réussi   | Test « keeps its own pull request text true at each delivery ». Pas encore vu en ligne                                                                        |
| C6  | réussi   | Message au singulier. Pas encore vu en ligne                                                                                                                  |

L'essai lui-même, critère par critère : `trial.md`.

## Vu aussi

- Après la mise en test, le bilan a proposé la spec suivante : prouver les deux critères restés incertains.
- Le second relecteur a classé « grave » un écart de comptage sans effet pour la personne. Son échelle reste à surveiller.

## Pas prouvé

- La CI d'un projet privé tant que GitHub refuse de la lancer, et les messages de GitHub vers Pono (T7, T10) : deux réglages du compte de la personne.
- Une adresse de test : aucun hébergeur n'est relié à ce projet.
