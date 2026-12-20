# Architecture de Pono v3

Validée par l'auteur le 17 décembre 2026. Schémas : `docs/schemas-v3.html` (schéma 0 pour le flux
de la personne). Historique des choix : `docs/DECISIONS.md`.

## 1. Les quatre plans

| Plan                       | Rôle                              | Contenu                                                                                       |
| -------------------------- | --------------------------------- | --------------------------------------------------------------------------------------------- |
| A. Interfaces              | là où la personne parle et décide | son assistant (connecteur MCP + écrans MCP Apps), la console, la PR GitHub, les notifications |
| B. Plan de contrôle (Pono) | méthode, file, clés, portes       | `apps/server` et sa base                                                                      |
| C. Exécution               | là où l'agent travaille           | un sandbox par projet : agent de la personne (ACP), aperçu, skills                            |
| D. Ressources du projet    | ce qui appartient au projet       | dépôt (code, `plan.yaml`, specs, décisions, leçons), bases Neon, hébergement                  |

## 2. Le modèle : neuf objets

Projet, Plan (dans le dépôt), **Spec** (= branche = PR, l'unité du tuyau), Travail (une tentative
de l'agent), Étape (commit, capture, avancement), Décision (oui, retour, mets en production),
Signal (CI, erreur, panne), Boucle (déclencheur → spec, en données), Mise en ligne (staging,
production). Les catalogues (agents, skills, mesures, actions, fournisseurs) sont des données.

## 3. Le seul tuyau

Proposée → Validée → En cours → Vérifiée (CI + vérificateur séparé) → À relire → Sur staging
(« oui ») → En production (« mets en production ») → Fermée (bilan). Un retour relance la même spec ;
une CI rouge fait reprendre l'agent ; une panne en production devient un signal puis une spec de
correction. Seule la personne fait passer une spec « Sur staging » ou « En production ».

## 4. Le code

### Arborescence

```
apps/
  server/                Hono : MCP, API de la console, webhooks, orchestrateur
    src/main.ts          racine de composition : seul endroit où les adaptateurs sont branchés
  web/                   TanStack Start : la console, routes minces
features/                un dossier par besoin de la personne (paquet @pono/<nom>)
  accounts/  projects/  plan/  methods/  specs/  work/  git/  proofs/
  releases/  loops/  connector/  keys/  notifications/
packages/
  platform/              config, erreurs, événements, journal, base (pg en TCP, RLS)
  contracts/             schémas zod : outils MCP, API, plan.yaml, brief, événements
  adapters/<fournisseur> un paquet par fournisseur, qui implémente un port
  design/                système d'interface
  i18n/                  messages fr et en (paraglide)
  testing/               faux de chaque port, suites de contrat
  skills/                skills installées dans le sandbox
migrations/              SQL versionné
```

### L'intérieur d'une feature

```
features/releases/
  README.md         ce qu'elle fait et ses règles (moins de 40 lignes)
  domain.ts         règles pures : aucun réseau, aucune base, aucun fournisseur
  application.ts    cas d'usage
  ports.ts          ce dont elle a besoin
  server.ts         routes HTTP et outils MCP : session vérifiée, entrée validée
  events.ts         ce qu'elle publie
  ui/               ses écrans, utilisés par apps/web
  index.ts          sa seule porte d'entrée (champ "exports" du paquet)
  *.test.ts         preuves de son comportement
```

`application.ts`, `ports.ts`, `server.ts`, `events.ts` et `ui/` arrivent quand la feature en a
besoin (« petit d'abord »). `README.md`, `index.ts` et `domain.ts` sont toujours là.

### Les règles (vérifiées par `pnpm check:architecture`)

1. Une feature n'importe une autre que par son nom de paquet (`@pono/specs`), jamais ses fichiers.
2. `domain.ts` n'importe que des fichiers voisins, `zod` et `@pono/contracts`.
3. Un nom de fournisseur n'apparaît que dans `packages/adapters/`, `apps/server/src/main.ts` et
   les logos de `packages/design/icons/` (montrer un logo n'appelle aucun fournisseur), et les pages
   légales de `apps/web/src/legal/` (la loi demande d'y nommer les vrais prestataires).
4. Un adaptateur n'importe aucune feature.
5. Chaque feature a son `README.md` (moins de 40 lignes), son `index.ts` et son `domain.ts`.
6. Aucun texte visible en dur dans `apps/web` (`pnpm check:strings`).
7. Chaque table créée par une migration active **et force** la sécurité par ligne (RLS) dans le
   même fichier.

### Données et portée (D-011)

Toute lecture ou écriture passe par `withAccount(db, compte, …)` ou `withSystem(db, …)` : une
transaction qui fixe `pono.account_id` et `pono.scope`, lus par les politiques RLS. La RLS est
forcée, donc le propriétaire des tables y obéit aussi ; hors de toute portée, une table ne montre
rien. Le rôle du serveur ne doit pas contourner la RLS : la production refuse de démarrer sinon.
Migrations : fichiers `.sql` numérotés dans le dossier `migrations/` du paquet ou de la feature,
appliqués une fois par `pnpm migrate`, jamais modifiés après coup (somme de contrôle).

### Sens des dépendances

`apps` → `features` → (`platform`, `contracts`, `i18n`, `design`, ports) ; `adapters` →
(`contracts`, ports) ; `platform` et `contracts` ne dépendent d'aucun autre paquet Pono.

### Communication

Appel direct par l'`index.ts` quand la réponse est attendue ; événements typés pour le reste. Le
journal (ajout seul) est écrit avant le traitement d'un événement : un redémarrage reprend sans
perte. Aucune interrogation répétée de la base.

### Tests

| Couche           | Test                                                                |
| ---------------- | ------------------------------------------------------------------- |
| `domain.ts`      | unitaires purs                                                      |
| `application.ts` | avec les faux de `packages/testing`                                 |
| adaptateurs      | suite de contrat par port, contre le faux et contre le vrai service |
| bout en bout     | preuves avec critères enregistrés                                   |

La CI joue les tests sur une vraie base Postgres.

### Déploiement

Une image : la console sur le port 3000 (seul port exposé) et le serveur à côté. L'orchestrateur
vit dans le processus serveur ; on ne le sépare que si un redémarrage gêne les travaux.

## 5. Le connecteur MCP et les écrans

Outils (une douzaine au plus) : `project_status`, `wait_progress`, `show_preview`, `list_specs`,
`request_change`, `decide`, `start_project`, `propose_plan`, `propose_spec`, `autonomy`, `loop`.
Le numéro de spec n'est jamais exigé, mais reste visible. Authentification OAuth.

Écrans MCP Apps, chacun avec un repli texte et image : aperçu, fil du travail, fiche et feuille de
route, spec à valider, À décider, réglages d'autonomie, boucle écrite. Côté agent, Pono donne par
ACP l'outil `share_progress`.

## 6. Sécurité

Aucune clé GitHub ni de déploiement dans le sandbox : Pono échange par bundles et pousse lui-même.
Le jeton d'abonnement n'entre jamais dans le sandbox : l'agent n'a qu'un laissez-passer, que le
relais de Pono échange contre le vrai jeton (D-016, preuve E3). Environnement de l'agent construit
à la main, liste réseau (relais et registre de paquets seulement), commandes
refusées (`git push`, `curl` externe, `.github/workflows`). Le sandbox ne reçoit que la base de la
branche de sa spec, jamais celle de production : une branche Neon du projet de staging, avec son
propre mot de passe, jointe par WebSocket sur 443 (le port 5432 est fermé), son seul hôte dans la
liste réseau (D-018, preuve E5). Pono contrôle les commits (CI, secrets, taille) sur sa propre copie
avant de les pousser avec un jeton d'une heure limité au dépôt.
