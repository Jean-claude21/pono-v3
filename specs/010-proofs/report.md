# 010 — Rapport des critères

| Critère             | Résultat   | Preuve                                                                                                                                                                                |
| ------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1 Commit vu        | réussi     | `bridge.test.ts` : le vrai pont, lancé en local, écrit une ligne « commit » avec le sha et le message après un vrai `git commit`                                                      |
| C2 Journal propre   | réussi     | `bridge.test.ts` : en-tête d'autorisation des outils remplacé par `[hidden]` ; ni le journal ni les lignes envoyées ne contiennent le laissez-passer                                  |
| C3 Étapes, captures | réussi     | `work.test.ts` : étape gardée en moins de 300 ms, capture (lente de 300 ms) attachée ensuite ; scripts d'aperçu écrits avant le démarrage                                             |
| C4 MCP de l'agent   | réussi     | `work.test.ts` : outil proposé seulement si l'agent annonce le MCP en HTTP ; 401 sans laissez-passer, avec un faux, puis après l'arrêt du sandbox ; `share_progress` listé et répondu |
| C5 Faits vérifiés   | réussi     | `work.test.ts` (vrai git) : 1 fichier, +1/−0, aperçu HTTP 200, écrits dans la livraison et le corps de la PR ; essai réel : 2 commits, 1 fichier, +24/−0, HTTP 200                    |
| C6 CI               | réussi     | `app.test.ts` : aucun, en cours, vert, rouge ; réel : « Aucune CI sur ce dépôt » (le gabarit avec CI vient en 023)                                                                    |
| C7 Isolement        | réussi     | `work.test.ts` : capture d'un autre compte 404, sans session 401                                                                                                                      |
| C8 Réel             | réussi     | Projet réel : Claude a commité deux fois et appelé `share_progress` deux fois ; **4 étapes, 4 vraies captures** de l'application dans le sandbox ; faits et CI sur la spec            |
| C9 Captures d'écran | réussi     | `proofs/` : fil avec images (ordinateur, téléphone, sombre), spec avec faits et CI (ordinateur, téléphone, anglais) ; aucun débord                                                    |
| C10 CI verte        | voir la PR | job `check`                                                                                                                                                                           |

Écarts trouvés pendant l'essai réel, corrigés :

1. **Aucune image au premier essai** : les scripts d'aperçu n'étaient jamais écrits dans le sandbox
   (l'étape avait disparu entre la conception et le code). Ils le sont avant chaque démarrage ; le
   test le vérifie.
2. **CI illisible** : le jeton d'une heure ne demandait pas la lecture des contrôles. Il demande
   maintenant `checks` et `statuses` en lecture seule (permissions explicites, leçon d'E4).

Limite écrite : une capture montre l'application au moment où elle est prise ; quand l'agent va plus
vite que la caméra, une capture d'un commit peut déjà montrer la suite.

Nettoyage : deux projets d'essai réels effacés, journal sans secret.
