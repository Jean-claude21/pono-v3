# 010 — proofs : ce que la personne voit de ce que l'agent a fait

Date : 2026-12-18. Dépend de : 007 (fil), 008 (livraison), 009 (spec). Preuves P10 (prototype).

## Ce que la personne gagne

Elle n'a pas à croire l'agent sur parole : à chaque commit et à chaque étape annoncée par l'agent,
elle voit **une capture de l'application** telle qu'elle est dans le sandbox ; à la fin, elle voit
**les faits vérifiés par Pono** (commits, fichiers, lignes, contrôles, aperçu qui répond) et **l'état
de la CI** de la PR. Ces preuves sont celles que le chat montrera (011, 012).

## Livrables

1. **Aperçu** : Pono lance l'application du dossier de travail sur le port 3000 du sandbox
   (`npm start` si le projet en a un, sinon un petit serveur de fichiers) et la relance après chaque
   commit. Lien signé d'une heure (006).
2. **Capture par commit** : le pont voit chaque commit de l'agent (événement du dépôt, pas
   d'interrogation de Pono) ; Pono relance l'aperçu, prend une capture et ajoute au fil une étape
   « commit » avec son message et l'image, sans jamais retarder l'agent.
3. **`share_progress`** : un outil MCP que Pono donne à l'agent par ACP (servi par le relais,
   protégé par le laissez-passer) ; l'agent dit en une phrase ce qui est maintenant visible ; Pono
   relance l'aperçu, capture, et ajoute l'étape au fil. Le pont ne journalise jamais l'en-tête.
4. **Captures** : gardées par Pono (image compressée, taille bornée), visibles seulement par le
   compte du projet.
5. **Faits vérifiés** : à la livraison, Pono écrit ce qu'il a constaté lui-même : nombre de
   commits, fichiers, lignes ajoutées et retirées, contrôles passés (CI, secrets, taille), aperçu qui
   répond. Montrés sur le travail et la spec, et dans le corps de la PR.
6. **CI** : l'état des contrôles de la PR (aucun, en cours, vert, rouge, avec le lien) lu chez
   l'hébergeur quand la personne ouvre la spec (cache d'une minute), jamais en boucle.
7. **Console** : dans le fil, les étapes avec leur image (agrandissable) ; sur la spec, faits
   vérifiés, état de la CI et dernière capture.

## Grille UX

| Question de la personne          | Réponse à l'écran                                                  |
| -------------------------------- | ------------------------------------------------------------------ |
| À quoi ça ressemble maintenant ? | Fil : à chaque commit ou étape, l'image de l'application           |
| L'agent dit qu'il a fini, vrai ? | Spec : « Vérifié par Pono » — commits, fichiers, lignes, contrôles |
| La CI passe ?                    | Spec : « CI verte / rouge / en cours / aucune », avec le lien      |

## Critères (écrits avant l'exécution)

| #   | Critère            | Réussi si                                                                                                                           |
| --- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Commit vu          | Pont (test réel de `bridge.cjs` en local) : un commit dans le dossier donne une ligne « commit » avec le sha et le message          |
| C2  | Journal propre     | Le pont ne garde ni laissez-passer ni en-tête d'autorisation dans son journal                                                       |
| C3  | Étapes et captures | Vraie base : commit et `share_progress` → étape gardée aussitôt, capture attachée ensuite ; l'agent n'attend pas                    |
| C4  | MCP de l'agent     | `share_progress` refusé sans laissez-passer ou avec un laissez-passer révoqué ; outil listé ; réponse à l'agent                     |
| C5  | Faits vérifiés     | Vrai git : commits, fichiers, lignes ajoutées et retirées exacts ; contrôles listés ; corps de la PR                                |
| C6  | CI                 | Adaptateur : aucun, en cours, vert, rouge lus depuis les contrôles de l'hébergeur ; cache d'une minute                              |
| C7  | Isolement          | Une capture d'un autre compte : 404 ; sans session : 401                                                                            |
| C8  | Réel               | Vrai projet : l'agent commite et appelle `share_progress` ; captures réelles de l'application dans le fil ; faits et CI sur la spec |
| C9  | Captures d'écran   | Fil avec images, spec avec faits et CI ; ordinateur et téléphone ; sombre ; anglais                                                 |
| C10 | CI verte           | Job `check` vert sur la PR                                                                                                          |
