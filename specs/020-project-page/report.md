# 020 — rapport

Date : 2026-12-20. Essai réel sur `essai-015` : `proofs/real-run.md`. Suite complète verte ;
`pnpm check` vert ; détecteur Impeccable : aucun signalement.

| #   | Critère                      | Résultat  | Preuve                                                                                                        |
| --- | ---------------------------- | --------- | ------------------------------------------------------------------------------------------------------------- |
| C1  | Bonne spec, sinon aucune     | ✅ réussi | réel : 005 à relire, 006 proposée, 006 en cours, puis carte absente après chaque « oui » ; preuves 01, 03, 04 |
| C2  | Capture en grand, vignettes  | ✅ réussi | preuves 01, 07 (capture, légende avec l'heure, vignettes) ; 03 (« La première capture arrive… »)              |
| C3  | Fil en direct sans recharger | ✅ réussi | réel : 3 → 4 lignes en 90 s sur la 005 ; fil de la 006 en direct, preuve 03                                   |
| C4  | Décisions depuis la carte    | ✅ réussi | réel : « Renvoyer à l'agent » (005), « Oui, sur staging » (005 et 006), « Valider » (006)                     |
| C5  | Aperçu dans un onglet        | ✅ réussi | réel : onglet ouvert sur l'aperçu du site pendant le travail de la 006, preuve 06                             |
| C6  | Pages changées vérifiées     | ✅ réussi | `review.test.ts` (`changedPages`) ; réel : 8 captures (005) et 4 (006), contre 2 avant                        |
| C7  | Fr, en, bureau, téléphone    | ✅ réussi | preuves 01, 02, 04, 05 ; aucun débordement mesuré ; `check:strings` vert                                      |
| C8  | Rien de retiré               | ✅ réussi | page du projet : cartes existantes gardées, carte ajoutée au-dessus ; page du travail : même fil (`Feed.tsx`) |
| C9  | Essai réel                   | ✅ réussi | deux specs suivies et décidées depuis la carte, bilan et spec suivante à chaque fois                          |
| C10 | CI                           | voir PR   | job `check` de la PR de la 020                                                                                |

Constats de l'essai, corrigés :

1. Une spec proposée (jamais lancée) affichait « Pas de capture » et « L'agent démarre » : la carte
   montre maintenant sa demande et ses critères.
2. Le fil compact reprenait tout le fil (lignes de règle, réflexion en markdown brut, capture en
   double) : il ne garde que les messages et les outils, quatre au plus, commandes sur une ligne.
3. L'ordre de la carte : capture, puis avis, puis décisions, puis fil.

Constats ouverts :

- Le vérificateur ne juge que des images : les critères qui demandent un clic (formulaire envoyé,
  erreur affichée) restent « incertain ». Piste : un vérificateur qui clique (024 quality-bench).
- La carte montre les captures de l'agent, pas celles du vérificateur (non gardées) : une page
  changée peut ne pas y figurer.
- Sans spec suivante, les leçons du bilan restent dans le bilan (constat de la 019, inchangé).
- Claude n'a pas été réessayé depuis la levée de sa limite : l'essai a tourné avec Codex.
