# 028b — essai réel (23 décembre 2026)

Un vrai GlitchTip 7.0.3 dans Docker, joint par une adresse https temporaire ; la console de Pono ; un projet
d'essai publié chez Netlify. Le jeton n'a que les deux droits annoncés à l'écran : `org:read` et `project:write`.

## Relier

| Geste                               | Réponse                                   |
| ----------------------------------- | ----------------------------------------- |
| adresse en `http`                   | « il faut une adresse publique en https » |
| adresse `https://127.0.0.1`         | `tool_address_refused`                    |
| jeton faux                          | « L'outil ne reconnaît pas cette clé »    |
| jeton avec `org:read` seul          | « il lui manque des droits »              |
| bon jeton                           | relié, équipe « web » lue                 |
| Sentry, jeton faux (vrai sentry.io) | `tool_key_refused`                        |

## Choisir, casser, arrêter

| Étape                                             | Vu                                                                       |
| ------------------------------------------------- | ------------------------------------------------------------------------ |
| Choisir l'équipe, au clavier                      | projet `pono-essai-028b` créé ; `ERRORS_DSN` en production seulement     |
| Choisir une seconde fois, puis après avoir arrêté | le même projet, aucun doublon                                            |
| Erreur provoquée dans la version de test          | rien chez l'outil                                                        |
| « No price for ana@… » en ligne, page `/?email=…` | outil : `TypeError: No price for [e-mail]`, page `/`, fonction `priceOf` |
| La même chez Pono                                 | un signal et la spec 001 proposée                                        |
| Outil en pause, nouvelle erreur                   | l'application répond 204, Pono la reçoit                                 |
| Retirer le compte encore utilisé                  | refusé (`tool_in_use`)                                                   |
| Arrêter                                           | secret retiré, projet et historique gardés chez l'outil                  |
| Remettre en ligne, nouvelle erreur                | rien de nouveau chez l'outil, Pono la reçoit                             |

L'adresse IP que l'outil note est celle du serveur de Netlify, jamais celle du visiteur.

## Trouvé pendant l'essai

Après « Arrêter », le site gardait l'ancienne adresse d'envoi et « Mettre en ligne » n'était pas proposé, puisque
aucun code n'avait changé. Corrigé : l'écran dit « des clés de production changées : ERRORS_DSN » et propose le
bouton. Vrai aussi pour toute autre clé de production.
