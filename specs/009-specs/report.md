# 009 — Rapport des critères

| Critère                  | Résultat   | Preuve                                                                                                                                                                                                  |
| ------------------------ | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1 États                 | réussi     | `specs.test.ts` : chaque réponse seulement à sa porte (valider, relire, bloquée, file) ; titre tiré de la demande                                                                                       |
| C2 Proposer et valider   | réussi     | `specs.test.ts` : spec proposée sans travail ; « oui » → en cours sur sa branche ; décision gardée avec sa porte, son auteur et sa source ; second « oui » refusé                                       |
| C3 Lancer                | réussi     | `specs.test.ts` et essai réel : « Lancer » valide d'office et démarre ; numéros 001, 002 suivant le dépôt                                                                                               |
| C4 File                  | réussi     | `specs.test.ts` : une spec à la fois jusqu'à staging ; « mettre en tête » change l'ordre ; essai réel : la seconde demande attend « Dans la file » puis démarre seule au « oui » de la première         |
| C5 À relire, oui, retour | réussi     | `specs.test.ts` : retour sur la même branche, bloquée puis relancée, fusion refusée gardée, fusion ; **deux décisions simultanées : une seule passe**                                                   |
| C6 Webhook               | réussi     | `specs.test.ts` : PR fusionnée → sur staging (et la file repart), fermée → abandonnée, autre dépôt ignoré ; signature : 008                                                                             |
| C7 Décisions             | réussi     | `specs.test.ts` : modification refusée par la base ; journal par événement, sans le texte des demandes                                                                                                  |
| C8 Isolement et accès    | réussi     | `specs.test.ts` : 404 sur la spec et le projet d'un autre compte, 401 sans session, 403 depuis une autre origine                                                                                        |
| C9 Bout en bout réel     | réussi     | Projet réel : demande → spec 001 → travail réel → PR n° 1 → « retour » → nouveau commit sur la même PR → « oui » → **PR n° 1 fusionnée dans `staging` sur GitHub** (2 commits) ; la spec 002 part seule |
| C10 Captures             | réussi     | `proofs/` : fiche (à décider, file), spec à relire, sur staging ; ordinateur, téléphone, sombre, anglais ; aucun débord                                                                                 |
| C11 CI verte             | voir la PR | job `check`                                                                                                                                                                                             |

Écarts trouvés pendant l'essai réel, corrigés :

1. **Deux décisions passaient en même temps.** Le « retour » prépare le travail pendant quelques
   secondes (miroir, bundle) avant de marquer la spec « en cours » ; un « oui » arrivé entre les deux
   a fusionné la PR sans la correction, et la correction a ouvert une seconde PR. Désormais chaque
   décision réclame la spec par son numéro de version avant toute étape longue ; la seconde reçoit
   « décision impossible à cette étape ». Test ajouté.
2. **La file avançait dès « à relire »** : un « retour » aurait été refusé (un autre travail en cours)
   et la spec suivante serait partie d'un staging sans la précédente. La file attend maintenant que
   la spec soit sur staging ou abandonnée.
3. **La carte Sandbox appelait la base de la branche « relais du modèle »** : le serveur donne
   maintenant le rôle de chaque hôte (relais, registre, base de la branche).
4. Page de la spec : nom de l'agent et dates des décisions lisibles ; note « à décider » entière sur
   téléphone.

Nettoyage : deux projets d'essai réels effacés (dépôts et bases 404, sandboxes supprimés), journal
sans secret.
