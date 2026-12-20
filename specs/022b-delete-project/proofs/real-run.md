# 022b — essai réel (20/12/2026)

## A. Depuis la console, dépôt gardé : `essai-014`

Avant : les deux projets Neon répondent 200, le sandbox existe (« sleeping »), le miroir est sur le
disque.

Carte « Effacer le projet » (preuves 01 à 03) : avec un nom incomplet le bouton reste inactif ; avec
« essai-014 » il s'active. Effacé en 2 s, retour à la liste sans le projet (preuve 04).

| Chez qui     | Après                                                        |
| ------------ | ------------------------------------------------------------ |
| Neon         | les deux projets répondent 404                               |
| Sandbox      | l'hébergeur ne connaît plus l'instance                       |
| Serveur      | miroir supprimé                                              |
| Base de Pono | projet et lignes supprimés ; journal `project.deleted` gardé |
| GitHub       | dépôt `essai-014` intact (case non cochée)                   |

## B. Depuis le chat, dépôt effacé : `essai-effacer`

Projet créé par `start_project` (dépôt et deux bases), puis `delete_project` :

1. `confirm: "essai"` → `confirmation_mismatch`, rien d'effacé.
2. `confirm: "essai-effacer"`, `repository: true` → « deleted… The repository … was deleted too. »

Après : les deux projets Neon répondent 404, GitHub répond « Not Found » pour le dépôt.
