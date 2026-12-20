# 012 — Rapport des critères

| Critère                 | Résultat                | Preuve                                                                                                                                                                                                                                                                         |
| ----------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1 Ressources           | réussi                  | `connector.test.ts` : `resources/list` et `resources/read` rendent `ui://pono/progress` et `ui://pono/preview` au type `text/html;profile=mcp-app`, avec leur politique                                                                                                        |
| C2 Outils reliés        | réussi                  | `connector.test.ts` : `project_status`, `wait_progress` → écran du fil ; `show_preview` → écran d'aperçu ; données d'écran avec le projet, la spec, les étapes                                                                                                                 |
| C3 Hôte de référence    | réussi                  | `proofs/host-012.json` : chaque écran, servi d'une autre origine que l'hôte, s'initialise, reçoit le vrai résultat (2 captures réelles), demande sa taille (606 px)                                                                                                            |
| C4 Décision par l'écran | réussi                  | Clic sur « Oui, sur staging » dans l'écran → `tools/call decide` {projet, spec 001, « yes »} relayé par l'hôte → **PR fusionnée, spec sur staging**                                                                                                                            |
| C5 Rien d'extérieur     | réussi                  | `connector.test.ts` : aucune ressource extérieure, aucun jeton ; cadre autorisé seulement pour les aperçus, donné par l'adaptateur ; le script de chaque écran compile tel quel                                                                                                |
| C6 Captures             | réussi                  | `proofs/` : fil (clair, sombre, anglais, 390 px), aperçu ; aucun débord (720 px dans un cadre de 720, 358 px sur téléphone)                                                                                                                                                    |
| C7 Assistants réels     | **réussi** (2026-12-20) | E8 réussi dans ChatGPT et claude.ai : projets créés, specs proposées, lancées, changées et fusionnées dans staging depuis le chat, écrans affichés, aucune étape dans la console ; défauts trouvés corrigés en 013b (D-024). Rapport : pono-strategie/v3/preuves/rapport-e8.md |
| C8 CI verte             | voir la PR              | job `check`                                                                                                                                                                                                                                                                    |

Écarts trouvés pendant l'essai, corrigés :

1. **Résumé en markdown brut** dans l'écran : les marques (`**`, accents graves, titres) sont retirées.
2. **Un échappement perdu a rendu un écran vide** (expression régulière invalide une fois servie) :
   corrigé, et le test compile maintenant le script de chaque écran tel qu'il est servi.

Constat sur l'outil d'essai, sans lien avec Pono : ce Chromium sans écran, sous Windows, se ferme dès
qu'une iframe `srcdoc` porte l'attribut `sandbox`, même pour une page de deux mots. L'hôte de
référence sert donc les écrans depuis une autre origine, comme le font les vrais assistants.
