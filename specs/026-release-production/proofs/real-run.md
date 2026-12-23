# 026 — essai réel (23 décembre 2026)

Projet « Essai 026 », bases Neon et hébergeur Netlify de la personne. L'application écrit de vraies lignes :
`GET` et `POST /api/visits`. La version 1 lit une colonne que la version 2 efface
(`migrations/0002_drop_mood.sql`). Tous les gestes à l'écran sont faits au clavier.

| Étape                          | Constat                                                                                    | Durée |
| ------------------------------ | ------------------------------------------------------------------------------------------ | ----- |
| Version 1 en test              | en ligne                                                                                   | 31 s  |
| Mettre en ligne trop tôt       | bloqué : « Ils tournent encore » (contrôles du dépôt)                                      |       |
| Version 1 en ligne             | copie de la base, PR vers `main`, construction, page ouverte                               | 44 s  |
| Écrire ada, bob, chloe         | 200, trois lignes en production ; le test reste vide                                       |       |
| Version 2 en ligne             | prévient : « 0002_drop_mood.sql change ou efface… », accepté ; écrire eve : 200            | 33 s  |
| Revenir à la version d'avant   | la version 1 est resservie sans reconstruire ; elle répond 500, la colonne n'existe plus   | 13 s  |
| Remettre la base, mauvais nom  | bouton fermé ; l'API répond 422                                                            |       |
| Remettre la base, bon nom      | la version 1 répond 200 avec ada, bob, chloe ; ce qui a été écrit après la copie est parti | 3,4 s |
| Remettre la version 2 en ligne | prévient de nouveau pour la base ; la migration repasse ; écrire fay : 200                 | 28 s  |
| Chat : lire, revenir           | outil `production` : l'état, l'avertissement de base, puis le retour                       | 12 s  |
| Chat : partir sans accepter    | refusé ; une version inconnue aussi                                                        |       |
| Retirer du web                 | site et clé supprimés, adresse en 404 ; la version de test reste                           |       |
| Effacer le projet              | dépôt, sites et bases supprimés ; les 35 autres sites sont intacts                         |       |

Une ligne (« dan ») a été écrite pendant la mise en ligne, juste après la copie. Elle est partie avec la
base remise : la copie date du début de la mise en ligne, pas de sa fin.

## Défauts trouvés par cet essai, corrigés

1. Un changement poussé hors d'une spec ne pouvait pas être mis en ligne : l'écran ne comptait que les specs.
2. La fusion annule le contrôle que sa propre PR vient de lancer ; Pono le lisait comme un échec et bloquait la
   tentative suivante.
3. Revenir ne disait pas que la version d'avant aurait besoin de son ancienne base.
4. Après un retour, l'avertissement de base disparaissait à la remise en ligne : la comparaison partait de
   `main`, pas de ce que les visiteurs voient.
5. Après un retour, « Contenu » disait encore « tout ce que tu as accepté ».
6. Un bouton bloqué avait l'air actif, dans toute la console.
