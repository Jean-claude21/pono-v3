# 025 — essai réel (23 décembre 2026)

Projet « Essai 025 » créé pour l'essai, Netlify et Neon reliés au compte de l'auteur, Claude Code comme agent.

| Geste                                              | Résultat                                                                   |
| -------------------------------------------------- | -------------------------------------------------------------------------- |
| Publier sans hébergeur choisi                      | refusé : `release_no_hosting` ; l'écran mène au choix                      |
| Premier « Publier »                                | en ligne en 33 s : préparée, construite, page ouverte par Pono             |
| Clé posée sur le dépôt                             | une seule, lecture seule                                                   |
| Réponse du site                                    | 200, `X-Robots-Tag: noindex`                                               |
| Spec 001 codée par Claude (3 min 42), acceptée     | version de test à jour 36 s après l'accord, sans autre geste               |
| Import cassé poussé sur staging, « Mettre à jour » | « Échec » en 19 s, raison dite, ancienne version toujours servie (200)     |
| « Demander la correction », au clavier             | spec 003 lancée ; une seconde demande rend la même spec                    |
| Correction par Claude (39 s), acceptée             | cause exacte trouvée, import retiré ; en ligne 27 s après l'accord         |
| Chat, `test_release`                               | adresse, état, « It holds everything accepted so far »                     |
| « Retirer la version de test »                     | site et clé absents chez Netlify et sur le dépôt                           |
| Publier de nouveau                                 | un site, une clé                                                           |
| Supprimer le projet, version de test en ligne      | site, clé, dépôt et projet effacés ; les 35 autres sites du compte intacts |

## Coolify

Clé, projet, application, variables et déploiement acceptés par la version 4.7.13. La construction n'a pas
fini : le serveur reçoit les images Docker à environ 20 Ko/s. Tout a été effacé, ses 20 applications sont
intactes. La mise en ligne chez Coolify n'est donc **pas prouvée de bout en bout**.
