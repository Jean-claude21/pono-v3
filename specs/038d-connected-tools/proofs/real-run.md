# 038d — essai réel (22 décembre 2026)

Par la console, avec les comptes Netlify, Coolify Cloud, Neon et Resend de l'auteur. Aucune clé
n'apparaît dans les sorties ni dans la réponse de `GET /v1/tools` (vérifié avec les vraies valeurs).

| Geste                                           | Réponse                                               |
| ----------------------------------------------- | ----------------------------------------------------- |
| Fausse clé chez Netlify, Neon, Resend, Coolify  | « L'outil ne reconnaît pas cette clé »                |
| Coolify sur `localhost` et `192.168.1.1`        | « Cette adresse ne peut pas servir »                  |
| Coolify sur un autre site                       | « L'outil n'a pas répondu comme prévu »               |
| Vraies clés, Netlify deux fois                  | reliés ; « Netlify » et « Netlify 2 »                 |
| essai-j2 et essai-015                           | l'un sur Netlify, l'autre sur Coolify                 |
| Nouveau projet « Essai 038d », base Neon (Kete) | prêt en 13 s ; deux bases dans l'organisation         |
| E-mails de ce projet                            | une clé `pono-essai-038d` chez Resend, 4 clés gardées |
| Arrêter les e-mails                             | la clé a disparu chez Resend                          |
| `project_status` dans le connecteur             | bases, e-mails, lien ; aucune clé                     |
| Effacer le projet                               | clé d'envoi : 0 ; bases : 404 ; dépôt : supprimé      |
| Retirer les cinq comptes                        | 0 compte                                              |

Appel protégé, essayé seul : un site qui redirige, et `localtest.me` qui mène à cette machine, sont refusés
(`address_refused`) ; `example.com` répond 200.

**Pas vu en réel** : l'envoi d'un e-mail avec la clé créée ; une branche de base prise par un agent sur le
compte de la personne ; une clé limitée ; une API Coolify coupée. Les trois derniers sont testés avec de
fausses réponses.
