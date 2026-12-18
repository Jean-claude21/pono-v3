# 004 — Rapport des critères

| Critère                 | Résultat        | Preuve                                                                                                                                                                             |
| ----------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1 Coffre               | réussi          | `platform.test.ts` « 004 C1 » : aller-retour, autre contexte, valeur altérée, autre clé refusés                                                                                    |
| C2 Contrôle du collage  | réussi          | `domain.test.ts`, `keys.test.ts` (400 `api_key_refused`, agent inconnu 404) ; navigateur : messages clé d'API et mauvais fichier Codex                                             |
| C3 Jamais en clair      | réussi          | `keys.test.ts` (`v1:` en base, absent de `GET /v1/agents`, journal `{}`) ; navigateur : valeur absente de la page, avant et après rechargement ; journal sans valeur               |
| C4 Isolement            | réussi          | `keys.test.ts` : sous un rôle soumis à la RLS, aucune ligne d'un autre compte ; valeur copiée sur un autre compte : ouverture refusée                                              |
| C5 Déconnexion          | réussi          | `keys.test.ts` (connexion et quotas effacés) ; navigateur : confirmation sur place, puis « Pas relié », 0 ligne en base                                                            |
| C6 Quota                | réussi          | `keys.test.ts` (dernière mesure par fenêtre) ; navigateur : « pas encore mesuré », puis 38 % et 61 % avec la remise à zéro                                                         |
| C7 Accès                | réussi          | `keys.test.ts` : 401, 403 sans conditions, 503 `vault_unconfigured`                                                                                                                |
| C8 Parcours navigateur  | réussi          | `proofs/browser-flow.json` : visiteur → `/sign-in` ; Agents dans la navigation ; logos `l-claude` et `l-openai` ; champ masqué puis affiché ; Claude et Codex reliés ; déconnexion |
| C9 Téléphone et anglais | réussi          | débordement horizontal 0 sur les quatre vues ; textes anglais relevés ; dernière ligne au-dessus de la barre du bas (760 px < 784 px)                                              |
| C10 Captures            | réussi          | `proofs/` : vide, clé refusée, relié avec quota, confirmation (ordinateur et téléphone), sombre, anglais, confidentialité                                                          |
| C11 CI verte            | voir la PR      | job `check`                                                                                                                                                                        |
| C12 E1, premier temps   | attend l'auteur | l'auteur colle le jeton de `claude setup-token` dans la console locale (connexion GitHub réelle)                                                                                   |

Écart corrigé pendant l'essai : deux cartes côte à côte étaient trop serrées dans la colonne de
lecture (titre et jauges coupés) ; elles sont l'une sous l'autre. Les numéros d'étape manquaient
(un élément `flex` perd sa puce) : compteur CSS. Le téléphone n'avait ni navigation ni
déconnexion depuis 003 : barre du bas ajoutée.
