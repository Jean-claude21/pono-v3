# Pono v3 — Constitution

> Gouverne le cycle Spec Kit (specify → clarify → plan → tasks → analyze → implement). Tout agent
> s'y conforme. Sources : `PRODUCT.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, `docs/DECISIONS.md`.

## Ligne directrice

Pono apporte l'ingénierie à ceux qui construisent avec l'IA : la personne décide dans son chat, son
agent construit selon une méthode éprouvée, et rien ne part sans sa parole.

Test de chaque ajout : sert-il la méthode ? passe-t-il par le seul tuyau ? la personne garde-t-elle
la décision ? Une réponse non, et on n'ajoute pas.

## Principes

### I. Un seul tuyau — NON NÉGOCIABLE

Une spec = une branche = une PR. Chat, plan, boucles et plages de travail autonome ne font que
créer des specs. Rien n'atteint `staging` sans le « oui » de la personne, ni `main` sans son
« mets en production ». Une boucle ou un agent ne valide jamais et ne met jamais en production.

### II. Aucun fournisseur dans le cœur — NON NÉGOCIABLE

Un nom de fournisseur n'apparaît que dans `packages/adapters/` et dans la racine de composition
(`apps/server/src/main.ts`). Les features parlent à des ports. Chaque port a une suite de contrat,
jouée contre le faux et contre le vrai service.

### III. La sécurité vit dans la base et dans le coffre — NON NÉGOCIABLE

Chaque table porte son propriétaire et sa politique RLS dans la migration qui la crée. Aucun
secret en clair : ni dépôt, ni journal, ni réponse, ni chat. Aucune clé GitHub ni de déploiement
dans un sandbox.

### IV. La base dort quand rien ne se passe

`/health` ne touche jamais la base. Aucune interrogation répétée de la base : webhooks d'abord,
événements en mémoire, tâches planifiées à l'heure pile.

### V. Rien n'est affirmé sans preuve

Un test commence par ses critères écrits. Une spec est finie quand ses preuves sont écrites (tests,
captures, mesures). Le chat ne croit jamais l'agent sur parole : Pono vérifie les faits.

### VI. La forme d'une app Pono

Un dossier par feature, nommé pour le besoin de la personne, atteint par son seul `index.ts`.
`domain.ts` est pur. Les routes sont minces. Aucun texte visible en dur : tout passe par les
messages. Code en anglais ; `docs/` en français ; écrans en français et en anglais.

### VII. Léger par construction

Peu d'outils MCP (une douzaine au plus), pas d'écran par boucle, ce qui varie devient une donnée.
On livre la version la plus simple qui aide réellement quelqu'un.

## Workflow

- Branches durables `staging` et `main`, protégées (PR obligatoire, CI requise, administrateurs
  compris). Une spec = une branche `NNN-slug` tirée de `staging` = une PR vers `staging`.
  Production : PR `staging` → `main` sur l'OK de l'auteur. Correctif urgent : `hotfix/<slug>`.
- Chaque spec livre : `specs/NNN-slug/spec.md` (avec la grille UX quand il y a un écran),
  `tasks.md`, ses tests, ses preuves, une entrée D-xxx dans `docs/DECISIONS.md`, une ligne dans
  `docs/ROADMAP.md`, et met à jour `.pono/plan.yaml`.
- Le design passe par la skill Impeccable. Aucune ligne « Co-Authored-By » dans les commits.
- À la fin de chaque phase : bilan, leçons dans `docs/LEARNINGS.md`, feuille de route réajustée.

**Version** : 1.0.0 | **Ratifiée** : 2026-12-17
