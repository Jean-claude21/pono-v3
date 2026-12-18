# 007 — Travail de l'agent : pilote ACP, règle des commandes, rejeu ignoré, reprise, quotas

**Phase** : P0 · **Branche** : `007-work-agent` · **Décision** : D-017 · **Date** : 2026-12-18 ·
**Preuves** : E1 (fin), E2

## Pourquoi

Le sandbox existe (006). Il faut maintenant y faire **travailler l'agent de la personne** : lui
donner une consigne, le piloter par ACP (D-002), trancher ses demandes d'autorisation par une règle
écrite, recevoir ce qu'il fait en direct, survivre à une coupure, et savoir quand son abonnement
est épuisé ou refusé. Les bundles et la PR viennent en 008 ; ici l'agent travaille dans le dossier
du projet dans le sandbox.

## Ce qui est livré

1. **Pont dans le sandbox** (`bridge.cjs`, installé avec l'environnement) : lance l'adaptateur ACP
   avec **seulement** l'environnement construit par Pono, numérote chaque ligne, la garde dans un
   fichier et la sert par WebSocket avec une clé ; un client qui revient avec `since` reçoit ce
   qu'il a manqué. Port publié par l'hébergeur ; clé scellée dans le coffre.
2. **Feature `work`, les travaux** : tables `works` et `work_events` (RLS forcée, événements en
   ajout seul). Lancer un travail (consigne, agent) : sandbox ouvert si besoin, pont vérifié,
   laissez-passer, `initialize`, `session/new`, `session/prompt`. Fin : raison d'arrêt et dernier
   message de l'agent. Arrêter un travail (`session/cancel`).
3. **Règle écrite des commandes** : `git push`, `curl`/`wget` vers l'extérieur, `rm -rf` hors du
   dossier de travail, tout ce qui touche `.github/workflows` sont refusés ; le reste est permis.
   Chaque décision est un événement.
4. **Rejeu ignoré** : un événement déjà reçu (numéro inférieur ou égal) ou une demande de l'agent
   déjà tranchée n'est jamais traité deux fois.
5. **Reprise** : liaison coupée → reconnexion avec `since`, aucun trou ; serveur redémarré → les
   travaux en cours sont rattachés ; agent disparu (sandbox perdu ou redémarré) → travail
   « interrompu » avec sa raison, relançable.
6. **Quotas et refus (E2)** : le relais lit les en-têtes de quota du fournisseur et les garde
   (fenêtres 5 h et semaine, page Agents) ; quota épuisé → le travail s'arrête « en attente du
   quota » avec l'heure de reprise ; jeton refusé par le fournisseur → travail arrêté,
   `agent_token_rejected`, la page Agents demande de le remplacer.
7. **Codex dans le relais**, s'il passe l'essai réel : l'agent reçoit un laissez-passer comme clé
   d'un fournisseur « Pono » ; le relais met le jeton ChatGPT de la personne. Sinon Codex reste
   fermé et la raison est écrite.
8. **Console** : sur la fiche, « Travaux » : consigne, agent (seuls les agents reliés et ouverts),
   « Lancer » ; liste des travaux ; page d'un travail avec le fil en direct (flux serveur, sans
   interrogation de la base), décisions de la règle, état, « Arrêter », « Relancer ».

Hors de 007 : dépôt dans le sandbox et poussée par bundles, PR (008) ; spec et critères comme
consigne (009, 017) ; captures par commit et `share_progress` (010).

## Grille UX

| Question de la personne                      | Réponse à l'écran                                                                      |
| -------------------------------------------- | -------------------------------------------------------------------------------------- |
| Comment faire travailler mon agent ?         | Fiche du projet → « Travaux » : écrire la consigne, choisir l'agent, « Lancer »        |
| Que fait-il en ce moment ?                   | Page du travail : fil en direct (ce qu'il dit, les outils qu'il lance), état, durée    |
| A-t-il voulu faire quelque chose de risqué ? | Décisions de la règle dans le fil : « refusé : git push », « permis : npm test »       |
| Ça a coupé, j'ai perdu le travail ?          | Le fil reprend sans trou ; si l'agent a disparu : « Interrompu », raison, « Relancer » |
| Mon abonnement est épuisé ?                  | « En attente du quota, repart le … » ; pourcentages sur la page Agents                 |
| Mon jeton ne marche plus ?                   | « Ton jeton a été refusé : remplace-le » avec le lien vers la page Agents              |
| Je veux l'arrêter                            | « Arrêter » : l'agent s'arrête, le travail est noté « arrêté »                         |

## Critères (écrits avant l'exécution)

| #   | Critère                  | Réussi si                                                                                                                                                  |
| --- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Règle des commandes      | Domaine : `git push`, `curl` externe, `wget`, `rm -rf /…` hors du dossier, `.github/workflows` refusés ; `npm test`, `git commit`, `curl localhost` permis |
| C2  | Rejeu ignoré             | Un événement de numéro déjà vu et une demande déjà tranchée ne produisent ni second événement gardé ni seconde réponse                                     |
| C3  | Travail (simulé)         | Pont simulé : travail lancé, événements gardés dans l'ordre, demande d'autorisation tranchée, fin avec raison et résumé ; journal sans secret              |
| C4  | Reprise (simulé)         | Liaison coupée : reprise avec `since`, aucun trou ; agent disparu : « interrompu » avec raison ; redémarrage : travail rattaché                            |
| C5  | Quotas et refus (simulé) | En-têtes de quota gardés (5 h, semaine) ; 429 épuisé → « en attente du quota » avec l'heure ; 401 → `agent_token_rejected`                                 |
| C6  | Isolement et accès       | Un compte ne voit ni ne lance les travaux d'un autre ; 401 sans session ; autre origine refusée ; consigne vide refusée                                    |
| C7  | Pont réel                | Dans le vrai sandbox : le pont démarre, la clé est exigée, `since` rend ce qui manque, l'agent ne voit que l'environnement construit                       |
| C8  | Claude Code réel (E1)    | Consigne réelle donnée depuis la console avec l'abonnement de l'auteur : fichiers créés dans le sandbox, fin `end_turn`, quotas affichés                   |
| C9  | Règle en réel            | L'agent qui tente `git push` ou `curl` externe reçoit un refus, visible dans le fil                                                                        |
| C10 | Coupure réelle           | Liaison coupée 20 s pendant un vrai travail : le travail continue, le fil n'a aucun trou                                                                   |
| C11 | Codex réel               | Même consigne avec Codex à travers le relais ; sinon raison écrite et Codex fermé dans la console                                                          |
| C12 | Captures                 | Travaux (vide, liste), travail en cours, fini, interrompu ; ordinateur et téléphone ; sombre ; anglais                                                     |
| C13 | CI verte                 | Job `check` vert sur la PR                                                                                                                                 |
