# 038b — rapport

| #   | Critère                                              | Résultat | Preuve                                                                         |
| --- | ---------------------------------------------------- | -------- | ------------------------------------------------------------------------------ |
| C1  | Toute la largeur à 1920 px                           | réussi   | 97 % du panneau sur chaque page (le reste est la marge)                        |
| C2  | Pas plus de deux écrans de haut                      | réussi   | 1,85 au plus ; seules les listes de travaux et d'assistants dépassent          |
| C3  | Toutes les cartes d'avant sont là                    | réussi   | autonomie, photos, secrets, sandbox, étapes, effacement, plan, fil, facts      |
| C4  | Rechargement, retour et adresse rendent l'onglet     | réussi   | essai au navigateur, portable et téléphone                                     |
| C5  | Anciennes adresses                                   | réussi   | `#secrets`, `#photos`, `/roadmap?view=board`, `/agents`                        |
| C6  | Un texte commencé reste                              | réussi   | la demande et la remarque ; la même demande dans deux onglets                  |
| C7  | Clavier                                              | réussi   | Tab puis Entrée ; `aria-current` sur l'onglet                                  |
| C8  | Aucun débordement                                    | réussi   | 33 écrans, 4 largeurs, 2 langues                                               |
| C9  | Projet en création ou en échec                       | réussi   | `proofs/stopped-project-fr.webp`                                               |
| C10 | « Oui » et « Changer… » sans défiler                 | réussi   | 1366 × 720 et téléphone, `proofs/review-fr-phone.webp`                         |
| C11 | Décision suivante, refus expliqué                    | réussi   | `waiting.test.ts` ; `proofs/real-run.md` ; conflit au « oui » pas rejoué       |
| C12 | « À régler d'abord », « Ensuite », images            | réussi   | `proofs/home-fr-desktop.webp`                                                  |
| C13 | L'image d'un projet n'est lisible que par son compte | réussi   | `work.test.ts` : un autre compte reçoit une liste vide, sans session 401       |
| C14 | Premières étapes avec leur état réel                 | réussi   | `proofs/first-visit-en-phone.webp` ; vu avec un compte sans rien de relié      |
| C15 | Contrôles, tests, Impeccable, CI                     | réussi   | `pnpm check` : 0 ; suite complète verte ; Impeccable : aucun constat ; CI : PR |

## Ce qui a changé en plus

- « Changer » sur une spec proposée la fait partir avec la remarque. Avant, il fallait la reproposer.
- Le compte rendu d'un bilan montrait des données brutes : il montre sa phrase.

## Limites dites

- « Voir » montre la dernière image du dernier travail, pas l'image de chaque critère : c'est la 038c.
- Sur téléphone, le thème se choisit dans la page Compte ; la langue reste partout.
- Le chat garde son écran : « changer » sur une spec proposée s'y dit à l'assistant.
