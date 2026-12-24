# 043 — goals

## Le validé relu

- P4 : objectifs chiffrés, arrêt sur critères remplis ou limite. Même tuyau : spec, branche, PR, « oui », staging.
- Plan UX (lot 4) : une boucle d'objectif **propose, construit, mesure l'effet, recommence** ; la personne valide.
- B3 et D-004 : jamais « oui » ni mise en ligne à la place de la personne. B4 : trois niveaux. B6 et D-049 : plages, budget.
- 042 : mêmes mesures, même lecture quotidienne, mêmes silences (chiffre inconnu, trop récent).
- Assistant d'abord : la parole de la personne dans le chat suffit.

## Constat

Une boucle réagit quand un chiffre bouge. Personne ne tient encore « 50 inscriptions par semaine » : essayer une chose,
regarder si elle a servi, puis essayer autre chose, et savoir s'arrêter.

## Choix

1. **Un objectif** : un chiffre du projet, une cible, une période (7 ou 30 jours). « Atteindre au moins » quand plus est
   mieux, « descendre à » sinon. La mesure dit elle-même le sens.
2. **Deux arrêts obligatoires** : un nombre d'essais (1 à 10, 3 par défaut) et une date limite, choisie par la personne.
   Le premier atteint arrête l'objectif.
3. **Un seul objectif en cours par projet.** Deux à la fois, et plus aucun effet ne se lit.
4. **Un essai est une spec.** La demande porte la cible, le chiffre du jour, ce que la personne interdit ou souhaite, et les
   essais précédents avec leur effet.
5. **L'effet se lit en ligne**, une période entière après la mise en ligne de la spec : avant, après. Tant que la spec n'est
   pas en ligne, l'objectif attend et dit ce qu'il attend. Une spec abandonnée compte comme un essai sans effet mesuré.
6. **Un effet n'est pas une preuve** : « le chiffre est passé de 21 à 38 après cet essai », jamais « grâce à ».
7. **Fin** : atteint, essais épuisés, date passée, ou arrêté par la personne. Elle est prévenue, avec le bilan des essais.
   Une fin ne relance rien ; la personne peut en écrire un autre.
8. **Trois niveaux** comme les boucles : suivre seulement ; proposer (par défaut) ; construire dans mes plages.
9. Même lecture que les boucles : une fois par jour. Sans objectif en cours, aucun réveil.

## Écran

Projet → Publier, au-dessus de « Boucles » : « Objectif ». En cours : la phrase, le chiffre du jour face à la cible, ce
qu'il attend maintenant, les essais avec avant et après, les deux arrêts. Modifier les arrêts, Arrêter. Les objectifs finis
restent lisibles, repliés.

| Personne              | Question                     | Réponse de l'écran                                         |
| --------------------- | ---------------------------- | ---------------------------------------------------------- |
| Vendeuse en ligne     | « Où j'en suis ? »           | 38 sur 50, à côté du départ                                |
| Fondatrice pressée    | « Pourquoi rien ne bouge ? » | ce qu'il attend : ton « oui », la mise en ligne, l'effet   |
| Personne prudente     | « Ça va tourner sans fin ? » | les essais restants et la date, choisis avant de commencer |
| Personne qui doute    | « Ça a servi ? »             | avant et après chaque essai, et ce que ça ne prouve pas    |
| Personne au téléphone | « J'arrête d'ici ? »         | Arrêter, une colonne                                       |

## Critères (réussi / échoué)

| #   | Critère                                                                                                                   |
| --- | ------------------------------------------------------------------------------------------------------------------------- |
| G1  | Un objectif s'écrit dans la console et dans le chat, et se relit en une phrase, fr et en                                  |
| G2  | Une cible déjà atteinte, un chiffre non mesuré ou une date passée sont refusés, avec la raison                            |
| G3  | Le premier essai est proposé à la première lecture utile, avec la cible, le chiffre et les mots de la personne            |
| G4  | Jamais deux essais à la fois ; le suivant attend la mise en ligne, puis une période entière                               |
| G5  | L'essai suivant reçoit les précédents et leur effet ; un effet inconnu est dit inconnu                                    |
| G6  | Arrêt juste : atteint, essais épuisés (après l'effet du dernier), date passée, arrêté ; la personne est prévenue une fois |
| G7  | Construire : seulement dans une plage et le budget ; la spec attend toujours le « oui »                                   |
| G8  | Un seul en cours par projet ; celui d'une autre personne n'est ni vu ni touché                                            |
| G9  | Une lecture par jour ; aucun réveil sans objectif ; reprise au démarrage                                                  |
| G10 | Copie et suppression du compte ; confidentialité à jour                                                                   |
| G11 | Console : bureau et téléphone, clavier, aucun débordement, Impeccable                                                     |
| G12 | Essai réel : un objectif sur une application en ligne propose une vraie spec, puis s'arrête une fois atteint              |
| G13 | Contrôles, tests et CI verts                                                                                              |

## Hors de cette spec

- Prouver une cause (test A/B). Plusieurs objectifs à la fois. Un objectif sans chiffre : c'est le plan du projet.
