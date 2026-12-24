# Essai réel, 24 décembre 2026

Projets jetables « Essai 030 » et « Essai 030b ». Netlify, GitHub et Neon réels ; tout dans l'organisation Kete.

| Geste                                            | Résultat                                                                  |
| ------------------------------------------------ | ------------------------------------------------------------------------- |
| Projet créé, bases chez Pono, test puis en ligne | les deux sites répondent                                                  |
| 2 000 lignes écrites dans la base de production  | lues par un autre outil                                                   |
| « Télécharger une copie »                        | fichier SQL reçu ; le lien rouvert répond 404 ; aucun mot de passe dedans |
| Copie restaurée dans une base Postgres 17 vide   | 2 000 lignes, même empreinte                                              |
| « Reprendre les bases », au clavier              | 2,4 s ; même adresse, mêmes lignes                                        |
| Site et base ouverts en continu pendant ce temps | 13 ouvertures du site, 0 échec ; base : 0 échec                           |
| Nouvelle mise en ligne après la reprise          | réussie : la copie d'avant passe par la clé de la personne                |
| Chat : lire, copier, quitter avec un mauvais nom | propriétaires justes, lien donné, départ refusé                           |
| « Quitter Pono », nom écrit au clavier           | Pono répond 404 ; dépôt, deux bases et deux sites répondent toujours      |

## Trouvé pendant l'essai, corrigé

- La copie ne se restaurait pas ailleurs : l'hôte ajoute à chaque colonne une option connue de lui seul. Pono la retire
  des ordres SQL, jamais des lignes de données.
- Le premier départ a échoué : un git lisait encore la copie du dépôt sur le serveur de Pono. Recommencer a suffi ;
  Pono réessaie maintenant seul pendant deux secondes.
- Les listes de choix étaient noires sur noir en thème sombre, dans toute la console.

## Pas prouvé

Le transfert vers le compte d'une **autre** personne. Ici, Pono et la personne sont dans la même organisation, avec deux
clés différentes. L'hôte documente l'autre cas, en accès anticipé, et peut le refuser : la phrase est prête.
