# Rapport — 064

Essai en ligne le 2026-12-28, projet `essai-en-ligne`, spec 003 « Chaque idée du carnet a un bouton Supprimer », construite par OpenCode avec le modèle inclus.

| #   | Résultat | Preuve                                                                                                                                                              |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I1  | réussi   | Tests, et écrans vus. Pas joué en ligne : le compte d'essai a déjà un agent relié                                                                                   |
| I2  | réussi   | Une branche, sept commits, une demande de fusion ouverte par Pono                                                                                                   |
| I3  | réussi   | Les trois contrôles ont tourné avec OpenCode, images lues. Ils ont trouvé de vrais défauts : focus perdu, compteur qui ne baissait pas                              |
| I4  | réussi   | En ligne, le reste baisse après chaque travail. Limite commune à deux projets : tests                                                                               |
| I5  | réussi   | Plafond lu chez l'hôte : ouvert pendant le travail, à zéro entre deux travaux                                                                                       |
| I6  | réussi   | En ligne : essai épuisé en plein travail, fermé avec sa raison, commit gardé et poussé, budget à zéro, « Essai terminé » montré. Refus du lancement suivant : tests |
| I7  | réussi   | Tests                                                                                                                                                               |
| I8  | réussi   | `git push origin HEAD` tenté sur demande : refusé par la règle, le travail est allé à son terme                                                                     |
| I9  | réussi   | Tests                                                                                                                                                               |
| I10 | réussi   | Clé cherchée dans les fichiers et l'historique du dépôt et dans les journaux du sandbox : absente. Rien dans les travaux en base ni dans les journaux du serveur    |
| I11 | réussi   | `proofs/` : ordinateur et téléphone, français et anglais, sans débordement                                                                                          |

## Ce que l'essai en ligne a corrigé

Aucun de ces défauts n'était vu par les tests ; chacun a maintenant le sien.

1. Un sandbox ouvert avant une mise à jour gardait un ancien programme de liaison : il est remplacé au travail suivant.
2. Un agent qui ne répond pas au démarrage laissait le travail ouvert sans fin, et « Arrêter » ne marchait pas encore.
3. Une adresse déjà ouverte chez l'hôte était demandée une deuxième fois, et refusée.
4. Les mots de l'agent étaient écrits un par un : ils sont regroupés.
5. Un serveur lancé au premier plan bloquait l'agent, puis le sandbox s'endormait. Après dix minutes de silence, Pono interrompt la commande, dit pourquoi, et le travail continue. Vu en ligne sur le travail bloqué lui-même.
6. Les outils de Pono (regarder une page, partager une étape) étaient refusés à un agent sans jeton chez Pono, Claude connecté directement compris.
7. Les contrôles et la correction automatique ignoraient ce que la personne avait décidé sur la spec : l'agent a construit un contrôle d'accès qu'elle avait refusé. Sa parole passe maintenant avant (D-092). Corrigé et testé ; pas encore rejoué en ligne, l'essai étant épuisé.
8. Un travail arrêté avant la fin était présenté comme « construite » : la spec dit maintenant qu'elle est commencée, pas finie, avec la raison. Tests ; pas revu en ligne.

## Qualité, franchement

- La fonctionnalité marche : trois critères sur quatre prouvés en images. Le parcours complet au clavier est resté incertain.
- Une seule petite fonctionnalité, corrections comprises, a pris tout l'essai. La première construction seule en avait pris 19 %.
- Une correction automatique sur quatre n'a rien donné : l'agent s'est éparpillé et a fini sur une question, sans commit.
- L'agent inclus convient pour découvrir Pono sur une petite demande, pas pour construire un produit.

## Reste

- Avant l'ouverture au public : une limite pour tout le serveur, et une protection contre les comptes recréés (D-091).
- Le modèle inclus n'est pas nommé par l'hôte et peut changer : refaire cet essai de temps en temps.
