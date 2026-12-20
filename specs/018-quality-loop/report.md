# 018 — rapport

Date : 2026-12-20. Essai réel sur `essai-c9` : `proofs/real-run.md`. Suite complète : voir la PR ;
`pnpm check` vert.

| #   | Critère         | Résultat    | Preuve                                                                                                   |
| --- | --------------- | ----------- | -------------------------------------------------------------------------------------------------------- |
| C1  | Section qualité | ✅ réussi   | `methods.test.ts` : six méthodes de base ; valeurs fausses en une phrase ; `effectiveMethod`             |
| C2  | Skills          | ✅ réussi   | `skills.test.ts` : licences, adaptation v3 (`look`), aucune trace des outils v2                          |
| C3  | Installation    | ✅ réussi   | `work.test.ts` (faux sandbox) ; réel : skill lue au journal dans les deux travaux                        |
| C4  | Outil `look`    | ✅ réussi   | `work.test.ts` : image rendue, 390 px, chemin hors application refusé ; réel : 12 appels                 |
| C5  | Vérificateur    | ✅ réussi   | `work.test.ts` : dossier vide, `mcpServers: []`, critères et 4 captures, pas listé ; réel : 2 verdicts   |
| C6  | Verdict gardé   | ✅ réussi   | `specs.test.ts` (vraie base) : RLS, journal avec comptes seulement ; verdict caché pendant un travail    |
| C7  | Verdict montré  | ✅ réussi   | captures 01 à 06 (console fr, en, téléphone ; chat fr, en sombre, 380 px) ; `verdict.test.ts`            |
| C8  | CI rouge        | ✅ réussi\* | tests (adaptateur, specs : reprise, limite, attente du vérificateur) ; réel par livraison signée simulée |
| C9  | E6 à l'aveugle  | ✅ réussi   | réel : réussi, **échoué** (lien retiré), réussi, raisons justes                                          |
| C10 | Textes          | ✅ réussi   | `check:strings` vert ; messages `verdict_*`, `screen_verdict_*`, `spec_failure_ci_red` fr et en          |
| C11 | Essai réel      | ✅ réussi   | `proofs/real-run.md`                                                                                     |
| C12 | CI              | voir PR     | job `check` de la PR de la 018                                                                           |

\* C8 : la livraison venait de l'essai, signée avec le vrai secret, par l'adresse publique. GitHub
n'envoie encore aucun événement à l'application de développement (adresse `example.invalid`, aucun
abonnement) : l'auteur doit les régler pour que GitHub le fasse lui-même.

Constats :

1. Le vérificateur ne voyait que `/` : il capture maintenant aussi les pages que l'agent a regardées.
2. La console ne transmettait pas les webhooks : corrigé (valait aussi pour les fusions de PR).
3. Une reprise sans changement cachait le verdict : corrigé.
4. Quand la personne demande un changement qui contredit un critère (« retire le lien »), le critère
   reste celui de la spec dans Pono et le vérificateur le dit échoué ; l'agent, lui, a réécrit son
   `spec.md`. Mettre à jour les critères avec un changement est à prévoir (019, bilan).
