# 064 · Commencer tout de suite, avec un agent inclus

Accord de l'auteur le 2026-12-28, après l'essai (`trial.md`) : ajouter OpenCode, avec le modèle inclus du sandbox et une limite par personne.

## Pourquoi

Sans abonnement à une IA, une personne ne peut rien construire. Elle doit pouvoir essayer Pono avec un premier projet, sans compte à relier.

## Ce que voit la personne

- Sans agent relié, la demande part quand même : **OpenCode** est choisi, avec « Essai offert » et ce qu'il en reste, en pourcentage.
- Avec Claude Code ou Codex, son agent reste le premier choix. OpenCode est proposé à côté, jamais pris à sa place sans sa parole.
- L'essai fini, Pono le dit et propose de se connecter à son agent. Ce qui est construit reste.
- Avant de lancer, elle lit que sa demande et le code du projet vont au modèle inclus.

## Règles

1. Une limite par personne, tous projets confondus, une seule fois. La valeur est un réglage du serveur ; vide, l'essai n'existe pas.
2. L'hôte du sandbox applique la limite : le budget du sandbox est à zéro, n'est ouvert que pendant un travail, et se referme après.
3. La clé du modèle reste dans le sandbox. Pono ne la lit pas, ne la garde pas.
4. Un seul travail d'essai à la fois par personne.
5. OpenCode demande avant chaque commande ; la règle de Pono répond, comme pour les autres agents.
6. Aucun montant n'est montré à la personne.

## Critères

| #   | Critère                                                                                                     |
| --- | ----------------------------------------------------------------------------------------------------------- |
| I1  | une personne sans agent relié peut lancer une demande, OpenCode est choisi et le reste de l'essai se voit   |
| I2  | en ligne, un vrai agent OpenCode construit une spec, avec branche, commits et demande de fusion             |
| I3  | la vérification, la sécurité et la relecture tournent aussi avec OpenCode, images comprises                 |
| I4  | ce qui est dépensé est retenu et le reste baisse ; deux projets partagent la même limite                    |
| I5  | hors d'un travail, le budget du sandbox est à zéro ; un sandbox neuf naît à zéro                            |
| I6  | essai épuisé : le travail s'arrête avec sa raison, les commits sont gardés, un nouveau lancement est refusé |
| I7  | avec un agent personnel relié, OpenCode n'est ni choisi par défaut ni pris en relève                        |
| I8  | une commande interdite par Pono est refusée à OpenCode                                                      |
| I9  | sans réglage, rien ne change : ni choix, ni adresse ouverte                                                 |
| I10 | la clé du modèle n'est ni en base, ni dans les journaux, ni dans le dépôt                                   |
| I11 | téléphone et ordinateur, français et anglais                                                                |
