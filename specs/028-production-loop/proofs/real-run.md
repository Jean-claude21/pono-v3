# 028 — essai réel (23 décembre 2026)

Projet « Essai 028 », bases Neon et hébergeur Netlify de la personne, agent Claude. Une page `/menu` a été
écrite avec une panne ordinaire : un plat n'a pas encore de prix. Poussée directement sur `staging` du dépôt
d'essai, comme le ferait une personne qui code à la main.

| Étape                             | Constat                                                                                | Heure    |
| --------------------------------- | -------------------------------------------------------------------------------------- | -------- |
| Version avec la panne en ligne    | la page d'accueil répond, rien ne le laisse voir                                       | 18:47:10 |
| Un visiteur ouvre `/menu?email=…` | « Cette page a un problème », en français ; réponse 500                                | 18:48    |
| Le signal                         | un seul, malgré deux visites et deux chemins (page, navigation) ; `?email=` absent     | 18:48:06 |
| La spec 002                       | proposée seule, avec le message, la page et la fonction fautive (`dearest`)            | 18:48    |
| À décider                         | dans « À régler d'abord »                                                              |          |
| « Oui » au clavier                | Claude construit                                                                       |          |
| Correction prête                  | cause trouvée (plat sans prix), corrigée aussi pour l'affichage, test ajouté           | 18:50    |
| « Oui » pour la version de test   | signal : « acceptée, à mettre en ligne », pas « réparé »                               | 18:52    |
| Mise en ligne                     | `/menu` répond 200 ; signal « réparé »                                                 | 18:53:17 |
| Faux jeton, jeton absent          | 401, 401 ; le jeton n'est pas dans la page servie                                      |          |
| Visite à l'heure pile             | faite seule                                                                            | 19:00:01 |
| Revenir à la version d'avant      | `/menu` casse de nouveau ; le signal repasse « à mettre en ligne », sans nouvelle spec | 12,6 s   |
| Chat : lire les signaux           | outil `signals` : le constat, cité comme une donnée, et la spec qui le répare          |          |
| Retirer, effacer le projet        | sites, clés, dépôt et signaux supprimés ; les 35 autres sites sont intacts             |          |

Du premier visiteur au site réparé : **5 min 11 s**, deux « oui » compris.

Avant cela, une première correction (spec 001) a été abandonnée dans la console : le problème est passé
« ignoré », comme prévu.

## Les cinq sortes d'erreur (C2)

Application de départ servie avec `npm run serve`, devant un faux récepteur : une route, une fonction du
serveur, un chargement, un affichage et un clic sont dits. Une requête d'un autre site est refusée (403).

## Défauts trouvés par cet essai, corrigés

1. Le nettoyage prenait les chemins de fichiers de la trace pour des adresses e-mail.
2. Le navigateur n'avait pas la vraie trace d'une fonction du serveur : elle est captée à la source.
3. Avec « construire la correction » sans « construire la spec suivante », la file tournait sans fin (test).
4. La correction d'un site cassé était rangée après des relectures anciennes.
5. « Rien à signaler » s'affichait pour une application qui ne dit pas ses erreurs.
6. Un problème ignoré ne pouvait plus être corrigé.
7. L'agent ne montrait pas la page réparée au vérificateur.
8. La copie des données d'une personne oubliait ses publications (défaut de la 025).
