# 011 — connector : Pono dans l'assistant de la personne

Date : 2026-12-18. Dépend de : 005 à 010. Architecture §5, D-002 (le chat cadre, lance, montre et
fait décider), preuve P10 (connecteur prototype dans ChatGPT).

## Ce que la personne gagne

Elle fait tout depuis **son assistant** (ChatGPT, claude.ai, Claude Code, Codex) : créer un projet,
demander un changement, suivre le travail avec les captures, dire « oui » ou « retour ». La console
ne sert qu'à relier son abonnement et à voir le détail. Relier Pono à l'assistant tient en un geste :
ajouter l'adresse du connecteur, puis accepter dans Pono.

## Livrables

1. **Serveur MCP** `/mcp` (HTTP, JSON-RPC), avec des **instructions** pour l'assistant : cadrer
   avant de lancer, ne jamais dire « oui » à la place de la personne, montrer les captures, le
   numéro de spec visible mais jamais exigé.
2. **OAuth** pour l'assistant : métadonnées publiées (ressource protégée, serveur d'autorisation),
   inscription automatique du client, code avec PKCE (S256), jeton d'accès d'une heure et jeton de
   renouvellement tournant (30 jours), gardés seulement hachés. Écran de consentement dans la
   console (« Autoriser <assistant> à utiliser Pono en ton nom ») ; refuser est possible. Une
   connexion se retire depuis la console (page Agents, « Assistants reliés »).
3. **Outils P0** (une dizaine au plus) : `list_projects`, `start_project`, `project_status`,
   `request_change` (la demande de la personne vaut sa parole : la spec part), `propose_spec`
   (l'assistant propose, la personne valide), `decide` (oui, retour, abandon : seulement sur la
   parole de la personne), `list_specs`, `wait_progress` (attend jusqu'à 50 s le prochain
   événement, sans interroger la base en boucle), `show_preview` (lien de l'aperçu et dernière
   capture). Le projet se nomme par son nom ou son slug, la spec par son numéro.
4. **Repli texte et image** : chaque outil répond en texte clair ; les captures arrivent en images
   (un assistant sans écran voit quand même ce que l'agent a fait).
5. **Décisions de l'assistant** gardées avec la source « assistant » (009).

Hors de 011 : écrans dans le chat (012), cadrage par type de projet (015), autonomie (035).

## Grille UX (dans l'assistant)

| Ce que dit la personne                   | Ce que fait l'assistant avec Pono                            |
| ---------------------------------------- | ------------------------------------------------------------ |
| « Crée-moi un site pour ma boulangerie » | `start_project`, puis cadrage court, puis `request_change`   |
| « Où en est-on ? »                       | `project_status` / `wait_progress`, avec la dernière capture |
| « Montre-moi »                           | `show_preview` : le lien et l'image                          |
| « Oui » / « Change ceci »                | `decide` avec sa parole, jamais sans                         |

## Critères (écrits avant l'exécution)

| #   | Critère               | Réussi si                                                                                                                                                                                         |
| --- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Métadonnées           | Ressource protégée et serveur d'autorisation publiés ; `/mcp` sans jeton → 401 avec l'adresse des métadonnées                                                                                     |
| C2  | OAuth complet         | Vraie base : inscription, autorisation avec session, consentement, code (PKCE S256), jeton, renouvellement ; code rejoué, mauvais vérifieur, mauvaise adresse de retour, client inconnu : refusés |
| C3  | Refus et retrait      | La personne refuse : l'assistant reçoit `access_denied` ; connexion retirée dans la console : jeton refusé aussitôt                                                                               |
| C4  | Outils                | Liste des outils et leurs schémas ; chaque outil sur vraie base (projets, specs, décisions source « assistant ») ; un compte ne voit rien d'un autre                                              |
| C5  | Attente et images     | `wait_progress` rend le prochain événement sans interroger la base en boucle ; `show_preview` et `wait_progress` rendent la capture en image                                                      |
| C6  | Jetons gardés hachés  | Aucun jeton ni code en clair en base ni dans le journal                                                                                                                                           |
| C7  | Client OAuth réel     | Par script, sur Pono lancé en local : inscription, consentement dans la vraie console, jeton, outils appelés jusqu'à une PR                                                                       |
| C8  | Assistants réels (E8) | ChatGPT et claude.ai : connecteur ajouté par l'auteur, demande → PR → « oui » depuis le chat ; sinon, étape de l'auteur écrite                                                                    |
| C9  | Captures d'écran      | Consentement, assistants reliés ; ordinateur et téléphone ; sombre ; anglais                                                                                                                      |
| C10 | CI verte              | Job `check` vert sur la PR                                                                                                                                                                        |
