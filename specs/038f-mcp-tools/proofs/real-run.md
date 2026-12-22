# 038f — essai réel (22 décembre 2026)

Projet « Essai 038f » créé pour l'essai, bases sur le compte Neon de l'auteur, Netlify et Resend reliés, Claude
Code dans son sandbox.

| Geste                                   | Réponse                                                        |
| --------------------------------------- | -------------------------------------------------------------- |
| Chat, `project_status`                  | dit pour chaque outil ce que l'agent peut lire                 |
| Agent : tables de la base               | liste vide, dite telle quelle (aucune table à ce moment)       |
| Agent : domaine d'envoi                 | vérifié, quatre enregistrements DNS vérifiés                   |
| Agent : guide d'hébergement « config »  | lu et résumé                                                   |
| Agent : lire un autre projet            | impossible : aucun geste n'a de paramètre de projet, il le dit |
| Clés dans les 139 événements du travail | 0                                                              |

Ensuite, par le même code de Pono, avec une table créée dans la base :

| Appel                                        | Réponse                                  |
| -------------------------------------------- | ---------------------------------------- |
| Tables, avec l'identifiant d'un autre projet | la table du bon projet                   |
| Colonnes de cette table                      | lues                                     |
| Diagnostic des tailles                       | lu, sur la base du projet                |
| Requêtes lentes                              | échec : extension absente ; geste retiré |
| Recherche dans la documentation              | lue                                      |
| `get_connection_string`, `run_sql`           | « not open to you »                      |

Puis tout effacé : bases 404, clé d'envoi 0, dépôt introuvable, projet 404.
