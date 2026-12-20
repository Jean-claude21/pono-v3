# 023 — essai réel (20/12/2026)

## Le starter seul (C1, C5)

Copié dans un dossier, avec `contact` et `emails` : `npm install`, `npm test` (9 tests),
`npm run typecheck`, `npm run build` réussis. Serveur de développement : `/` en français par défaut,
en anglais avec le cookie `lang=en`, `/legal/notice` en 404 tant que ses faits manquent. Formulaire
de contact envoyé sans clé d'e-mails : « L'envoi des messages n'est pas encore en place : votre
message n'est pas parti. » (preuve 03, téléphone, aucun débordement).

## Projet créé depuis le chat (C2, C4)

`start_project` « essai-023 » (départ par défaut) : le premier commit porte le starter et les
fichiers de Pono (brief, plan, AGENTS.md avec la partie du starter). La CI de Pono a tourné sur
`main` et `staging` : réussie.

## Une spec construite sur le starter (C7)

Spec 001 « Page contact », lancée avec Codex. L'agent a :

- copié les fonctionnalités prêtes `emails` et `contact` depuis `~/.pono/features/` ;
- rempli `src/site.ts` avec les faits donnés (éditeur, e-mail) ;
- demandé `MAIL_API_KEY` et `MAIL_FROM` par `request_secret` (jamais dans le chat) ;
- ouvert la PR #1 vers `staging`, contrôles réussis.

Aperçu dans le sandbox (preuves 04 à 06) : FR/EN en haut, lien « Contact », ligne de confidentialité
sous le formulaire, envoi sans clé → « Votre message n'est pas parti » (fr et en) ; pied de page :
Confidentialité et Conditions d'utilisation (faits donnés) ; pas de mentions légales (hébergeur
inconnu), comme prévu.
