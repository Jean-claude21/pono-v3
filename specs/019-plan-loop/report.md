# 019 — rapport

Date : 2026-12-20. Essai réel sur `essai-c9` et `essai-015` : `proofs/real-run.md`. Suite complète
verte ; `pnpm check` vert.

| #   | Critère                   | Résultat  | Preuve                                                                                                                           |
| --- | ------------------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Méthode                   | ✅ réussi | `methods.test.ts` : section `review` des six méthodes ; `next: code` refusé en une phrase ; `next` seul garde les points         |
| C2  | Lancement du bilan        | ✅ réussi | `work.test.ts` (faux sandbox : dossier `review`, `mcpServers: []`, fichiers lus sur staging) ; réel : 2 bilans après « oui »     |
| C3  | Bilan lu et gardé         | ✅ réussi | `review.test.ts` (lecture bornée, illisible) ; `specs.test.ts` (vraie base : RLS, journal sans texte, réponse en double ignorée) |
| C4  | Spec suivante proposée    | ✅ réussi | réel : essai-015, spec 005 « Pages du site » proposée par le bilan, non lancée ; `specs.test.ts` : `signal` ne propose rien      |
| C5  | Rien de validé ni lancé   | ✅ réussi | `specs.test.ts` : aucun travail lancé par le bilan ; réel : la 005 attendait le « oui »                                          |
| C6  | Console                   | ✅ réussi | captures 01 à 06 (bilan avec et sans suite, « proposée par le bilan » ; fr, en, bureau, téléphone ; aucun débordement)           |
| C7  | Chat                      | ✅ réussi | réel : `project_status` et `list_specs` disent le bilan et la suite ; écran : captures 07 à 09 ; `review.test.ts` (connecteur)   |
| C8  | Textes et confidentialité | ✅ réussi | `check:strings` vert ; messages `review_*`, `screen_review_*` fr et en ; pages légales : le bilan gardé                          |
| C9  | Essai réel                | ✅ réussi | `proofs/real-run.md` : spec passée sur staging, bilan réel, spec suivante proposée puis validée depuis le chat                   |
| C10 | CI                        | voir PR   | job `check` de la PR de la 019                                                                                                   |

Constats de l'essai, corrigés :

1. Le bilan écrivait « aucun changement » comme un changement du plan : la consigne demande une liste
   vide.
2. La demande de la spec suivante mêlait du français et une phrase anglaise de Pono (« Also add to
   LEARNINGS.md… ») : le bilan écrit maintenant lui-même, dans la langue de la spec, la consigne
   d'écrire les leçons et les changements du plan ; Pono n'ajoute sa phrase que s'il l'a oubliée.
3. Le lien vers la spec suivante était un bouton qui se coupait : une phrase avec « Ouvrir ».
4. L'écran du chat montrait la plus ancienne spec du projet quand rien n'attendait la personne : il
   montre maintenant la dernière qui a bougé.
5. Les sous-titres du bilan dans l'écran du chat étaient trop gros.

Constats ouverts :

- **Le vérificateur n'a capturé que les pages que l'agent avait regardées** (essai-015 : Services et
  Contact absentes, trois critères « incertain »). Il devrait aussi capturer les pages ajoutées ou
  changées par la PR. À faire avec la 020 (page du projet, captures).
- Un critère proposé par le bilan (« le client a donné son accord ») ne se vérifie pas dans
  l'application, malgré la consigne. La personne le lit avant de dire oui ; les règles de spec de la
  méthode pourront le refuser plus tard.
- Sans spec suivante (plan fini), les leçons restent dans le bilan et ne sont pas écrites dans le
  dépôt.
