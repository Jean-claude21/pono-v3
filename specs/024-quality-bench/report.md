# 024 — rapport

| #   | Critère                                                                     | Résultat | Preuve                                                                                                                              |
| --- | --------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Références au schéma vérifié ; une fausse refusée en une phrase             | réussi   | `bench.test.ts` « the references » : les 3 passent ; fichier faux → `bench reference 1-bad.yaml: id: …`                             |
| C2  | Empreinte stable, change avec une skill ; auto seulement si `auto` et neuve | réussi   | tests « fingerprint » et `autoBench` (off, started, same) ; essai : `result: off` puis `result: started` sur l'empreinte ba4eaa4    |
| C3  | Projet de banc créé ou repris, demande lancée comme spec                    | réussi   | essai : `bench-vitrine`, `bench-comptes`, `bench-tableau` prêts, 3 specs par passage, Codex                                         |
| C4  | Juge séparé sans outils ; A/B tirées et remises ; illisible → « illisible » | réussi   | 6 sessions `judge` ; lettres tirées dans les deux sens au passage 2 ; test « unreadable »                                           |
| C5  | Résultats gardés ; « en baisse » ; seules les dernières captures gardées    | réussi   | passage 2 : 2 références « en baisse » (préférée = ancienne) ; captures du passage 1 effacées (0), passage 2 gardé (4, 12, 2)       |
| C6  | Spec du banc abandonnée après jugement                                      | réussi   | les 6 specs à l'état `abandoned`                                                                                                    |
| C7  | Carte fr/en, bureau et téléphone, sans débordement ni texte en dur, admin   | réussi   | captures 01 à 04, débordement mesuré : non ; `check:strings` ; test : membre 403, anonyme 401, capture d'autrui 403 ; detect : rien |
| C8  | Essai réel : deux passages, le second après une modification de skill       | réussi   | `proofs/real-run.md`                                                                                                                |
| C9  | CI verte                                                                    | réussi   | PR #62 : check vert (Postgres neuf), test chronométré compris                                                                       |

## Ce qui a été corrigé pendant l'essai

- Les notes étaient en police à chasse fixe (`.num`) : chiffres tabulaires dans la police du texte.
- Les images hors écran ne se chargeaient pas (`loading="lazy"`) : retiré, il y a peu de captures.
- Un passage comparable exige le même agent : `PONO_BENCH_AGENT` (Codex par défaut).

## À savoir

- L'écart compare la nouvelle note à celle que le même juge donne, au même moment, à l'ancienne
  version : c'est la comparaison à l'aveugle qui compte, pas la note brute d'un autre jour.
- La phrase ajoutée à `frontend-design` pour l'essai n'a pas réglé le formulaire indisponible de la
  vitrine ; elle a été retirée. Le banc a fait son travail : il l'a montré.
- Un passage qui ne finit pas en trois heures est fermé au passage suivant (« expiré »).
- En local, un test chronométré de `work.test.ts` (< 300 ms) échouait aussi sur la version
  précédente pendant que de vraies constructions tournaient ; la CI, sur un Postgres neuf, le passe.
  Il masquait l'attente à corriger : `onVerified` transmet maintenant les captures.
