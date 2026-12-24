# 043 — rapport

| #   | Critère                                                              | Résultat  | Preuve                                                                     |
| --- | -------------------------------------------------------------------- | --------- | -------------------------------------------------------------------------- |
| G1  | Écrit dans la console et le chat, relu en phrase                     | réussi    | `real-run.md` ; `domain.test.ts`, `connector/goals.test.ts`                |
| G2  | Cible atteinte, chiffre absent, date passée : refusés avec la raison | réussi    | `connector/goals.test.ts`, `goals.test.ts`                                 |
| G3  | Premier essai avec la cible, le chiffre, les mots de la personne     | réussi    | `real-run.md`                                                              |
| G4  | Un essai à la fois ; attend la mise en ligne puis une période        | réussi    | `goals.test.ts` ; date de mise en ligne : `releases.test.ts`               |
| G5  | L'essai suivant reçoit les précédents et leur effet                  | réussi    | `goals.test.ts`                                                            |
| G6  | Arrêts justes ; prévenu une fois                                     | réussi    | `goals.test.ts`, `inbox.test.ts` ; « atteint » et « arrêté » en vrai       |
| G7  | Construire dans une plage et le budget                               | en partie | `specs.test.ts` ; aucun agent réel, voir plus bas                          |
| G8  | Un seul en cours ; isolation                                         | réussi    | `goals.test.ts`, avec le rôle restreint ; second refusé en vrai            |
| G9  | Une lecture par jour ; aucun réveil sans objectif ; reprise          | réussi    | `goals.test.ts` ; reprise en vrai                                          |
| G10 | Copie, suppression, confidentialité                                  | réussi    | `privacy.test.ts` ; pages légales fr et en                                 |
| G11 | Écrans, clavier, débordement                                         | réussi    | 17 états, 4 largeurs, 2 langues : 0 débordement ; Impeccable sans remarque |
| G12 | Un objectif réel propose une spec, puis s'arrête atteint             | réussi    | `real-run.md`                                                              |
| G13 | Contrôles, tests, CI                                                 | réussi    | suite verte ; CI : voir la PR                                              |

## Dit franchement

- **Aucun essai n'a été construit par un agent réel**, ni son effet lu après une vraie période. Le premier manque vient du
  tunnel de développement (limite mensuelle) ; le second demande au moins sept jours. L'enchaînement complet est prouvé
  par les tests, sur Postgres, avec une horloge simulée.
- L'essai réel a reculé des dates à la main : sans cela, Pono attend sept jours de mesure avant le premier essai.
- Un objectif prend des semaines : sept jours par essai au moins, trente sur trente jours.
- Un retour en arrière après la mise en ligne fausse l'effet lu : Pono compte depuis la première mise en ligne.
- Quand un objectif finit, la spec encore proposée reste dans « À décider ». La personne la valide ou l'abandonne.
- Un chiffre qui dépend de la saison ou d'une publicité bouge sans Pono : l'écran dit que ce n'est pas une preuve.

## Trouvé en route

- Après « Garder cet objectif », le clavier perdait sa place. Il revient au titre.
- Le « avant » d'un essai jamais mis en ligne prenait le chiffre de l'arrivée. Corrigé, avec un test.
- « Mesuré depuis trop peu de jours » ne disait pas jusqu'à quand. La date est maintenant écrite.
- L'icône du calendrier était invisible en thème sombre. Corrigé.
