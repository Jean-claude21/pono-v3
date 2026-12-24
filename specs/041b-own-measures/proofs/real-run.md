# Essai réel, 24 décembre 2026

Projet « essai-041b » : application de départ, vraie base, hébergeur réel. Les fonctionnalités « base », « e-mails » et
« comptes » ont été copiées à la main selon leur README, à la place d'un agent.

| Geste                                                          | Résultat                                                                         |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Ajouter `signUps` à `src/figures.ts`                           | la seule ligne écrite pour la mesure ; contrôles du dépôt verts                  |
| Mettre en version de test, puis en ligne                       | en ligne en 38 s                                                                 |
| Demander `/api/figures` sans, puis avec un faux laissez-passer | 401 et 401 ; 404 sur la version de test, qui n'en a pas                          |
| Ouvrir « Les chiffres » avant toute inscription                | Inscriptions : 0, « Lire à nouveau » proposé                                     |
| S'inscrire trois fois, par la page du site                     | trois comptes ouverts                                                            |
| « Lire à nouveau »                                             | Inscriptions : 3, +3                                                             |
| Demander au chat                                               | « Inscriptions », 3, avant : 0, l'heure de lecture                               |
| Chercher le laissez-passer dans le journal de Pono             | absent                                                                           |
| « Que veux-tu compter ? », au clavier                          | la spec est créée et liée ; le travail n'a pas démarré, faute d'adresse publique |

Après l'essai : projet, dépôt, bases et sites supprimés.
