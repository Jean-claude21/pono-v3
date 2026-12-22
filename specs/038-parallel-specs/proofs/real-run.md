# 038 — essai réel (22 décembre 2026, heures UTC)

Projet d'essai : essai-j2. Départ : la 019 est à relire (préparée par la routine de 036). Tout est fait
par le chat, avec le connecteur de Pono.

| Heure | Fait                                                                                             |
| ----- | ------------------------------------------------------------------------------------------------ |
| 04:03 | 020 (export CSV) et 021 (compteur) demandées, indépendantes. La 020 démarre, la 019 est à relire |
| 04:04 | « Change » sur la 019 pendant le travail : gardé. Aperçu de la 019 : refusé avec la raison       |
| 04:05 | 020 livrée (PR 16), puis vérifiée                                                                |
| 04:06 | La demande sur la 019 part avant la 021, puis la 019 est vérifiée                                |
| 04:08 | 021 construite et livrée (PR 17). Trois specs à relire en même temps, trois CI vertes            |
| 04:10 | Aperçu de la 019 : sa branche revient à la place de la 021, l'application répond 200 (36 s)      |
| 04:10 | « Oui » sur la 019 : sur staging, son bilan démarre                                              |
| 04:11 | « Oui » sur 020 et 021 : deux vrais conflits. L'agent intègre staging dans l'une, puis l'autre   |
| 04:16 | « Oui » sur la 020 : sur staging. « Oui » sur la 021 : nouveau conflit, intégré de nouveau       |
| 04:18 | « Oui » sur la 021 : sur staging                                                                 |

À aucun moment deux travaux ne se sont chevauchés.

## Trouvé et corrigé pendant l'essai

1. **Parcours illisibles** : la consigne donnée à l'agent montrait un format qui n'est pas du YAML. Avec
   le format corrigé, le vérificateur passe de 0 à 5 critères réussis sur 7 pour la 019.
2. **Listes** : un parcours sait maintenant choisir dans une liste (vérifié dans un vrai navigateur).
3. **« Maintenant »** montrait la spec dont la demande attend, pas celle que l'agent construit.
4. **Proposition en double** : le bilan de la 019 a proposé l'export CSV, déjà ouvert en 020. Le bilan
   reçoit maintenant la liste des specs ouvertes. La proposition en trop (022) est abandonnée.
5. **Pages derrière une connexion** : l'agent n'avait écrit aucun parcours pour 020 et 021, donc leur
   vérification est restée incertaine. La consigne le demande maintenant.

Les corrections 4 et 5 sont couvertes par des tests ou par la consigne, pas rejouées en réel.
