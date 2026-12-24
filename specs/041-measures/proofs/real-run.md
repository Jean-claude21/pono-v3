# Essai réel, 24 décembre 2026

Projet « essai-041 », Umami auto-hébergé, hébergeur réel. Deux passages. Le second s'est fait depuis l'adresse locale de
la console : le tunnel de développement avait atteint sa limite mensuelle.

| Geste                                             | Résultat                                                            |
| ------------------------------------------------- | ------------------------------------------------------------------- |
| Relier Umami avec un mauvais mot de passe         | refus dit, rien de gardé                                            |
| Avec le bon                                       | relié ; mot de passe scellé en base, jamais rendu                   |
| Choisir Umami pour le projet                      | site `pono-essai-041` créé ; les 11 autres sites intacts            |
| Ouvrir la version de test                         | 0 envoi                                                             |
| Mettre en ligne, au clavier                       | en ligne en 34 s                                                    |
| Un ordinateur ouvre `/?mail=…` puis `/nowhere`    | envoie `/` et `/nowhere`, sans le paramètre ; 0 cookie, 0 stockage  |
| Un téléphone ouvre `/`                            | envoie `/` ; 0 cookie, 0 stockage                                   |
| Un navigateur piloté, puis un qui refuse le suivi | rien n'est envoyé                                                   |
| « Lire à nouveau »                                | « Umami n'a encore reçu aucune visite » laisse place aux chiffres   |
| Comparer                                          | Pono : 3 visiteurs, 4 pages, 67 % d'une page. Umami : 3, 4, 2 sur 3 |
| Demander au chat                                  | les mêmes chiffres, les mêmes pages, l'heure de lecture             |

Deux visiteurs étaient les nôtres, avec trois pages. Le troisième, un « iPhone » en anglais arrivé entre les deux, n'est
pas à nous : sans doute un robot qui ouvre les sites nouveaux sans se déclarer. La capture faite par Pono n'a rien compté.

Après l'essai : projet, dépôt et site Umami supprimés ; Umami est revenu à 11 sites.
