# 011 — Rapport des critères

| Critère              | Résultat                | Preuve                                                                                                                                                                                                                                                                         |
| -------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1 Métadonnées       | réussi                  | `connector.test.ts` et réel : ressource protégée, serveur d'autorisation (PKCE S256) ; `/mcp` sans jeton → 401 avec l'adresse des métadonnées ; CORS pour les assistants qui appellent du navigateur                                                                           |
| C2 OAuth complet     | réussi                  | `connector.test.ts` : inscription, consentement, code, jeton, renouvellement tournant ; client inconnu et adresse de retour étrangère refusés ; un mauvais vérifieur brûle le code                                                                                             |
| C3 Refus et retrait  | réussi                  | `connector.test.ts` : refus → `access_denied` sans code ; déconnexion dans la console → jeton refusé aussitôt                                                                                                                                                                  |
| C4 Outils            | réussi                  | `connector.test.ts` : 9 outils ; projets, lancement, proposition, état, « oui » transmis avec la source « assistant » ; un autre compte ne voit rien                                                                                                                           |
| C5 Attente et images | réussi                  | `connector.test.ts` : réponse immédiate sans travail en cours, capture en image ; réel : `wait_progress` attend une vraie étape (commit, étape annoncée, fin) sur les événements du travail                                                                                    |
| C6 Jetons hachés     | réussi                  | `connector.test.ts` : ni jeton, ni code, ni jeton de renouvellement en clair en base ni au journal                                                                                                                                                                             |
| C7 Client OAuth réel | réussi                  | `proofs/c7-transcript-2.json` : client scripté à travers un tunnel public, consentement dans la vraie console, `start_project` (vrai dépôt, vraies bases), `request_change`, 5 `wait_progress` avec capture, aperçu, `decide` « oui » → **spec sur staging**                   |
| C8 Assistants réels  | **réussi** (2026-12-20) | E8 réussi dans ChatGPT et claude.ai : projets créés, specs proposées, lancées, changées et fusionnées dans staging depuis le chat, écrans affichés, aucune étape dans la console ; défauts trouvés corrigés en 013b (D-024). Rapport : pono-strategie/v3/preuves/rapport-e8.md |
| C9 Captures d'écran  | réussi                  | `proofs/` : consentement (ordinateur, téléphone, sombre, anglais), assistants reliés (ordinateur, téléphone)                                                                                                                                                                   |
| C10 CI verte         | voir la PR              | job `check`                                                                                                                                                                                                                                                                    |

Écarts trouvés pendant l'essai réel, corrigés :

1. **`wait_progress` rendait la main au moindre morceau de message** : l'assistant aurait fait des
   dizaines d'appels sans rien apprendre. Il attend maintenant une vraie étape (commit, étape annoncée,
   capture) ou la fin du travail, et dit ce que l'agent a lancé entre-temps.
2. **La connexion ne ramenait pas la personne au consentement** : elle garde maintenant le retour
   (chemins de la console et `/connect?r=…` seulement, jamais un autre site).

Le projet d'essai du premier passage (`essai-011`) et celui du second (`essai-011b`) sont effacés
après l'essai des assistants réels.
