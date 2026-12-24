# 055 — rapport

## Ce qui change

Une skill s'ouvre comme un petit dossier : ses fichiers à gauche, le fichier choisi à droite, rendu ou modifiable. Ses images sont
gardées et données à l'agent.

## Critères

| #   | Résultat | Preuve                                                                                                                     |
| --- | -------- | -------------------------------------------------------------------------------------------------------------------------- |
| C1  | réussi   | dans un navigateur : dossiers, fichier ouvert, lien et nom de fichier cité qui l'ouvrent ; tests                           |
| C2  | réussi   | liste, tableau, code ; une balise avec du code et un lien piégé restent du texte, rien ne s'exécute                        |
| C3  | réussi   | modifié, ajouté, renommé, supprimé, annulé ; enregistré puis relu : le texte tapé, les autres fichiers identiques          |
| C4  | réussi   | commandes coupées sur `SKILL.md` ; chemin qui sort et nom déjà pris refusés avec la raison, à l'écran et par l'API         |
| C5  | réussi   | image d'un vrai dépôt, mêmes octets que chez lui ; le vrai pont l'écrit octet pour octet ; fausse image refusée            |
| C6  | réussi   | limites testées ; une image de 8,2 Mo réduite à 0,8 Mo                                                                     |
| C7  | réussi   | aucune commande de modification ; la copie a autant de fichiers et s'ouvre en modification ; ensuite « Ouvrir ma version » |
| C8  | réussi   | le navigateur demande avant de quitter                                                                                     |
| C9  | réussi   | test avec deux comptes                                                                                                     |
| C10 | réussi   | 1920, 1366, 1024 et 390 : aucun débordement, clair et sombre, français et anglais ; ajouter et renommer au clavier         |
| C11 | réussi   | `frontend-ui-dark-ts` du dépôt public `microsoft/skills` : ajoutée avec ses deux images, puis modifiée                     |
| C12 | réussi   | confidentialité à jour ; types, règles, textes, format, Impeccable, tests ; la CI juge la pull request                     |

## Défauts trouvés par l'essai, corrigés

| Défaut                                                                | Correction                                                         |
| --------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Ce dépôt public nomme `.png` des images WebP : elles étaient écartées | seul le contenu dit quelle image c'est ; son nom reste celui donné |
| Revenir dans le champ du nom renvoyait le curseur à la fin            | placé une seule fois, à l'ouverture                                |

## Pas prouvé, pas fait

- L'image n'a pas été lue par un vrai agent dans un vrai sandbox : l'essai s'arrête au pont, lancé sur cette machine.
- Un sandbox dont le pont tourne déjà garde l'ancienne écriture jusqu'à son redémarrage : il écrirait l'image comme un texte.
- Les fichiers d'une skill ne se modifient pas depuis le chat.
