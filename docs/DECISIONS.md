# Décisions de Pono v3

Chaque décision une seule fois. Les décisions de la v2 restent dans le dépôt `pono` ; celles qui
sont reprises ici le disent.

## D-001 — Pono v3 repart d'un dépôt neuf (2026-12-14, validée)

La v2 est devenue trop lourde (64 outils MCP, règles empilées, chat qui code à distance). La v3 est
construite dans ce dépôt privé, seulement à partir de ce qui est validé. La v2 reste en production,
gelée, jusqu'à la bascule (spec 034).

## D-002 — Les sept décisions d'architecture (2026-12-15, validées)

1. L'agent de la personne travaille dans le sandbox, avec son abonnement, piloté par ACP.
2. ACP est le protocole pour tous les agents (adaptateurs officiels épinglés).
3. ~~Une tâche = une branche = une PR~~ → remplacée par D-005.
4. Le chat ne code plus : il cadre, lance, montre et fait décider.
5. Un sandbox par projet.
6. Jeton GitHub court limité au dépôt, aucun droit sur les workflows, liste réseau ; aucune clé
   GitHub dans le sandbox (Pono échange par bundles et pousse lui-même, preuve P4).
7. Arrêt et pause automatiques du sandbox.

## D-003 — Ligne directrice (2026-12-17, validée)

Pono apporte l'ingénierie à ceux qui construisent avec l'IA : la personne décide dans son chat, son
agent construit selon une méthode éprouvée, et rien ne part sans sa parole. Tout ajout doit servir
la méthode, passer par le seul tuyau et laisser la décision à la personne.

## D-004 — Les boucles (2026-12-17, validées)

Plan, Qualité et Production d'abord ; Rythme et Objectifs ensuite. Une boucle ne fait que créer une
spec ou faire reprendre un travail ; elle ne valide jamais et ne met jamais en production. Niveau
d'autonomie par boucle (signaler, proposer, construire) ; Production propose par défaut. Plages de
travail autonome configurées librement par la personne, jamais imposées ni nommées. Un budget par
boucle, puis file d'attente et bascule d'assistant.

## D-005 — Corrections de l'architecture (2026-12-17, validées)

1. L'unité du tuyau est la **spec** : une spec = une branche = une PR ; les tâches sont des étapes
   dans `tasks.md` ; une petite demande devient une spec courte.
2. Deux portes : « oui » → `staging` ; « mets en production » → `staging` → `main`.
3. CI obligatoire sur la PR, branches protégées.
4. Une branche Neon par spec ; migrations compatibles en avant et en arrière ; retour arrière du
   code et de la base.
5. Vérificateur séparé de l'agent.
6. Le bilan écrit les décisions et les leçons dans le dépôt.
7. La spec et ses critères sont montrés avant le code.
8. Specs en parallèle en P3.

## D-006 — Forme du code (2026-12-17, validée)

Monolithe modulaire dans un monorepo pnpm. Un seul niveau métier, `features/`, nommé pour le besoin
de la personne (forme d'app validée en v2, D-120), partagé par `apps/server` (Hono) et `apps/web`
(TanStack Start). Chaque feature est un paquet `@pono/<nom>` dont le seul point d'entrée est
`index.ts`. Fournisseurs dans `packages/adapters/<nom>`, branchés seulement dans
`apps/server/src/main.ts`. Règles vérifiées par `pnpm check:architecture`.

## D-007 — Ajouts à la feuille de route (2026-12-17)

Retenus : abonnement à Pono, secrets de l'application, import d'un dépôt, reprise du projet,
sauvegardes et données personnelles, suivi de Pono, banc de qualité, starters et fonctionnalités
prêtes, domaine personnalisé, plusieurs personnes par projet, accès de l'opérateur avec accord.
Pono se construit avec Pono dès la fin de P1. Le connecteur MCP est découpé : outils et OAuth
(011), écrans MCP Apps (012 puis un écran par spec concernée).

## D-008 — Travail autonome (2026-12-17)

L'auteur autorise l'implémentation autonome de la v3, specs enchaînées, jusqu'à la fusion
`staging` → `main`, toujours par PR avec CI verte. Les preuves qui ont besoin de l'auteur (E1) sont
signalées, jamais contournées.

## D-009 — Squelette du dépôt (spec 001)

Workspaces pnpm `apps/*`, `features/*`, `packages/*`, `packages/adapters/*`. TypeScript strict
exécuté directement (tsx côté serveur, Vite côté console), sans étape de compilation des paquets :
chaque paquet expose ses sources par `exports`, ce qui interdit aussi les imports profonds.
`/health` du serveur ne touche pas la base. CI : types, lint, format, architecture, textes, tests
sur une vraie base Postgres, recherche de secrets.
