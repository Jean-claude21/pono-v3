# 013b — Rapport

Date : 2026-12-19 et 2026-12-20. Essai réel : ChatGPT (connecteur Pono V3), projets essai-011 (spec 002)
et boulangerie (spec 001), agent Claude Code, sandbox et dépôts réels. Aucun passage par la console.

## Résultat par critère

| #   | Critère             | Résultat | Preuve                                                                                                                                                                        |
| --- | ------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Spec bloquée        | ✅       | capture 51 (hôte de référence) ; en vrai dans ChatGPT : capture 55                                                                                                            |
| C2  | Secrets ignorés     | ✅       | `*.env` dans `.gitignore` ; un fichier sonde à la racine est ignoré                                                                                                           |
| C3  | Spec redonnée       | ✅       | test `specs.test.ts` (numéro, demande, critères) ; en vrai : relances de la spec 001, journal `spec.changes_requested` source `assistant`                                     |
| C4  | Quotas frais        | ✅       | test `keys.test.ts` (nouveau jeton → quotas vides)                                                                                                                            |
| C5  | Règle juste         | ✅       | tests `domain.test.ts` avec les trois commandes réellement refusées pendant l'essai ; dernier travail réel : 1 commande autorisée, 0 refusée (serveur sur 3456, `curl` local) |
| C6  | Aperçu lisible      | ✅       | captures 48 à 50 ; en vrai : capture 54 (avant : capture 53, cadre sans style)                                                                                                |
| C7  | Lien honnête        | ✅       | texte de `show_preview` (`host-013b.json`, `previewText`)                                                                                                                     |
| C8  | Titres propres      | ✅       | descriptions des outils `request_change` et `propose_spec` ; la spec 001 garde le titre écrit avant le correctif                                                              |
| C9  | Essai réel          | ✅       | captures 52 à 58 : relance, images réparées, vérification sans refus, « Oui, sur staging » ; PR n° 1 de la boulangerie fusionnée dans staging (2026-12-19 23:44:57 UTC)       |
| C10 | CI verte            | ✅       | job `check` de la PR                                                                                                                                                          |
| C11 | Relance sans commit | ✅       | test `specs.test.ts` ; en vrai : travail fini sans livraison, spec revenue `to_review` (journal `unchanged: true`), capture 56                                                |
| C12 | Captures gardées    | ✅       | test `connector.test.ts` ; en vrai : capture 57 (six pains, venus du travail précédent)                                                                                       |

## Ce que l'essai a appris en route

- La règle des téléchargements a refusé à tort trois fois : un `server.js` écrit par here-document,
  un `\n` écrit dans `curl -w` (lu dans la forme JSON de l'appel), puis `curl localhost:3107/…` sans
  `http://`. Elle lit maintenant les textes de l'appel tels qu'écrits, commande par commande, et
  reconnaît une adresse locale sans schéma ; un vrai téléchargement extérieur reste refusé.
- Une vérification qui ne change rien laissait la spec « bloquée », sans « Oui » possible : corrigé (C11).
- L'écran d'aperçu annonçait sa hauteur avant le chargement des images : il la redonne après chaque image.
- Les SVG cassés venaient de l'agent (apostrophe dans `aria-label`), mais il n'avait aucun moyen de se
  voir : pas de navigateur dans le sandbox. Reporté en 018 (navigateur et relecture en captures).

## Suites (hors champ)

- 018 quality-loop : navigateur dans le sandbox, relecture en captures par l'agent.
- Images (tes photos, banques libres, génération) : proposé, pas encore dans la feuille de route.
- Essai E8 dans claude.ai : à faire.
