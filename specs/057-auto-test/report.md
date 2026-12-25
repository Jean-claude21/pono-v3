# 057 — rapport

## Ce qui change

Un quatrième choix d'autonomie : « Mettre en test sans demander ». Quand tous les contrôles sont bons, Pono met lui-même la spec dans
la version de test et continue. Au moindre doute, elle attend la personne. La mise en ligne attend toujours son « oui ».

## Critères

| #   | Résultat | Preuve                                                                                                                                                                                   |
| --- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | réussi   | test : la spec arrive en test sans réponse de la personne, son bilan part                                                                                                                |
| C2  | réussi   | test : critère raté ou incertain, contrôle illisible, problème grave, dépendances non lues, contrôle qui ne part pas, code rouge, aucun contrôle du code : elle attend, une seule alerte |
| C3  | réussi   | test : deux messages de GitHub en même temps, une seule fusion ; sans message, la personne est prévenue une fois                                                                         |
| C4  | réussi   | test : les six origines du dehors attendent ; demande, routine et contrôle suivent le niveau                                                                                             |
| C5  | réussi   | test : conflit, l'agent l'intègre, tout est relu avant la fusion                                                                                                                         |
| C6  | réussi   | test : son « oui » d'abord, une seule fusion, une seule décision                                                                                                                         |
| C7  | réussi   | `proofs/history-l-en.webp`, `proofs/history-p.webp` ; le code de la mise en ligne n'est pas touché                                                                                       |
| C8  | réussi   | tests de 035 à 052 inchangés ; un niveau rebaissé agit tout de suite                                                                                                                     |
| C9  | réussi   | 1920, 1366, 1024 et 390 sans débordement, clair et sombre, français et anglais ; test du chat                                                                                            |
| C10 | réussi   | types, règles, textes, format, Impeccable, tests ; la CI juge la pull request                                                                                                            |

## Trouvé pendant l'essai

- L'accueil ne se lisait plus (requête mal fermée) : corrigé, avec un test.
- « Tu l'as gardée » s'affichait pour une spec mise en test par Pono : la phrase dit maintenant qui l'a fait.
- Une spec qui attend seulement GitHub se disait « en construction » dans le tableau : elle dit « vérifie ».

## Pas prouvé

- La boucle entière avec un vrai agent et de vrais contrôles GitHub : l'adresse publique de développement est limitée et les dépôts
  d'essai privés n'ont plus de minutes. La fusion elle-même est celle du « oui » de la personne, déjà essayée pour de vrai.
- Les écrans montrent un compte de démonstration : l'état d'attente et la ligne d'historique y sont posés à la main.
