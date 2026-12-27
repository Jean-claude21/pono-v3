# Rapport — 059

| #   | Résultat             | Preuve                                                                                                                                                                   |
| --- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | réussi               | La CI construit l'image et la démarre sur une base vide à chaque PR                                                                                                      |
| C2  | réussi               | Deux comptes : le propriétaire migre, le serveur obéit à l'isolation. Un défaut caché par les tests locaux s'est vu en ligne pour cette raison (061)                     |
| C3  | réussi pour l'API    | La CI arrête l'API, l'image s'arrête. La console seule arrêtée : même code, pas essayé                                                                                   |
| C4  | réussi par les tests | Pas essayé en ligne avec un vrai compte inconnu                                                                                                                          |
| C5  | réussi               | Tests, et l'auteur connecté en ligne                                                                                                                                     |
| C6  | réussi               | https, `noindex`, un seul fournisseur annoncé (GitHub), vérifiés après chaque mise en ligne                                                                              |
| C7  | réussi               | L'auteur s'est connecté                                                                                                                                                  |
| C8  | réussi               | Projet créé, construit, vérifié et fusionné en test : `specs/062-online-trial/trial.md`                                                                                  |
| C9  | réussi               | Une spec proposée et lancée depuis ChatGPT, le 27 décembre 2026                                                                                                          |
| C10 | réussi               | Historique de Neon : pause environ 5 min après la dernière activité, deux pauses de plus de six heures le 27 décembre. L'origine du réveil de 21:38 UTC n'est pas connue |

## Reste au réglage du compte de l'auteur

GitHub ne prévient pas encore Pono : l'application GitHub n'est abonnée à aucun événement. Pono relit l'état quand on ouvre l'écran.
