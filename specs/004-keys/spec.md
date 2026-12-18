# 004 — Clés : relier son abonnement d'agent, quota visible

**Phase** : P0 · **Branche** : `004-keys` · **Décision** : D-014 · **Date** : 2026-12-18

## Pourquoi

Pono fait travailler l'agent de la personne avec **son propre abonnement** (Claude Code ou Codex),
jamais avec une clé d'API facturée à l'usage. Avant de lancer un premier travail (006), il faut
recevoir cette connexion, la garder sans jamais pouvoir la relire en clair hors du lanceur, et
montrer le quota consommé. L'essai réel de cette spec, avec l'abonnement de l'auteur, est l'étape E1.

## Ce qui est livré

1. `packages/platform/vault.ts` : coffre AES-256-GCM, clé `PONO_SECRETS_KEY` (32 octets en base64),
   valeur liée à son compte et à son agent (données associées) : copiée sur un autre compte, elle
   ne s'ouvre pas.
2. Feature `keys` : tables `agent_connections` et `agent_quotas`, RLS forcée ; contrôle de ce qui
   est collé (jeton d'abonnement Claude `sk-ant-oat…`, fichier de connexion Codex par ChatGPT) ;
   clé d'API refusée ; journal sans la valeur.
3. Routes console seulement : `GET /v1/agents`, `PUT /v1/agents/:agent`, `DELETE /v1/agents/:agent`.
   Aucun outil MCP ne touche aux connexions.
4. `openConnection` (portée système) : seul le lanceur de travail (006) ouvre la valeur.
   `recordQuota` : le lanceur y range le quota lu après chaque travail.
5. Console : page **Agents** (navigation), une carte par agent avec son vrai logo.
6. Confidentialité : connexions chiffrées et quotas décrits (page datée du 2026-12-18).

## Grille UX

| Question de la personne       | Réponse à l'écran                                                         |
| ----------------------------- | ------------------------------------------------------------------------- |
| Mon abonnement est-il relié ? | État en tête de carte : « Relié depuis le … » (vert) ou « Pas relié »     |
| Comment le relier ?           | Deux étapes numérotées : la commande à copier, puis le champ de collage   |
| Est-ce sûr ?                  | Une ligne sous les cartes : chiffré, jamais réaffiché, sert à vos travaux |
| Ai-je collé la bonne chose ?  | Message précis : pas un jeton, clé d'API refusée, pas le fichier Codex    |
| Combien me reste-t-il ?       | Jauge par fenêtre et date de remise à zéro, ou « pas encore mesuré »      |
| Comment arrêter ?             | « Déconnecter partout », confirmé sur place ; « Remplacer » pour changer  |

Le jeton Claude se saisit dans un champ masqué avec « Afficher / Masquer » ; le fichier Codex, dans
une zone de texte sans correction automatique.

## Critères (écrits avant l'exécution)

| #   | Critère              | Réussi si                                                                                                                                                                                                                           |
| --- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Coffre               | Scellé puis ouvert à l'identique ; autre contexte, valeur altérée ou autre clé : refus                                                                                                                                              |
| C2  | Contrôle du collage  | Jeton d'abonnement et fichier Codex acceptés ; clé d'API et texte quelconque refusés, avec code                                                                                                                                     |
| C3  | Jamais en clair      | En base `v1:` seulement ; l'API ne renvoie jamais la valeur ; le journal ne la contient pas                                                                                                                                         |
| C4  | Isolement            | Un compte ne lit aucune connexion d'un autre ; une valeur copiée sur un autre compte ne s'ouvre pas                                                                                                                                 |
| C5  | Déconnexion          | Après « Déconnecter partout », `openConnection` ne rend plus rien                                                                                                                                                                   |
| C6  | Quota                | La dernière mesure par fenêtre est montrée                                                                                                                                                                                          |
| C7  | Accès                | Sans session : 401 ; conditions non acceptées : 403 ; coffre absent : 503 `vault_unconfigured`                                                                                                                                      |
| C8  | Parcours navigateur  | Membre → Agents → clé d'API refusée → jeton accepté (« Relié ») → quota absent puis mesuré → déconnexion confirmée → « Pas relié » ; Codex : mauvais fichier refusé, bon fichier accepté ; la valeur n'apparaît jamais dans la page |
| C9  | Téléphone et anglais | Pas de débordement horizontal sur téléphone ; page entière en anglais                                                                                                                                                               |
| C10 | Captures             | Agents vide, erreur, relié avec quota, confirmation ; ordinateur et téléphone ; clair et sombre                                                                                                                                     |
| C11 | CI verte             | Job `check` vert sur la PR                                                                                                                                                                                                          |
| C12 | E1, premier temps    | L’auteur relie son vrai abonnement depuis la console (locale tant que la v3 n’est pas déployée) : son jeton passe le contrôle ; le bout en bout d’E1 finit avec 007                                                                 |
