# Feuille de route de Pono v3

Validée le 17 décembre 2026. Chaque spec : branche `NNN-slug` tirée de `staging`, PR, CI verte,
décision D-xxx, preuves. À la fin de chaque phase : bilan, leçons, feuille de route réajustée.
La v3 est en production depuis le 30 décembre 2026 (034) ; la v2 est arrêtée et gardée pour un retour. Version lisible par les machines :
`.pono/plan.yaml`.

Légende : ✅ livrée · 🔨 en cours · ⏳ à faire · ⏸ attend l'auteur

## Avant le code : les preuves restantes

Elles ne bloquent que les specs qui en dépendent (indiquées entre parenthèses).

| #   | Preuve                                                                                                                          | Bloque                | État           |
| --- | ------------------------------------------------------------------------------------------------------------------------------- | --------------------- | -------------- |
| E1  | T1 : abonnement de l'auteur branché de bout en bout (relier : 004 livré ; faire travailler : 007)                               | 007                   | ✅ 18 décembre |
| E2  | T2 : expiration du jeton et quotas                                                                                              | 004, 007              | ✅ 18 décembre |
| E3  | T4 : injection et exfiltration                                                                                                  | 006                   | ✅ 18 décembre |
| E4  | T5 : application GitHub (jeton d'une heure, un dépôt, aucun workflow)                                                           | 008                   | ✅ 17 décembre |
| E5  | Base depuis le sandbox (5432 ou pilote HTTP) et branche Neon par spec                                                           | 008                   | ✅ 18 décembre |
| E6  | Vérificateur séparé, essai à l'aveugle                                                                                          | 018                   | ✅ 20 décembre |
| E7  | Structure validée et OK final de l'auteur                                                                                       | —                     | ✅ 17 décembre |
| E8  | Connecteur avec OAuth dans ChatGPT et claude.ai, écran compris                                                                  | 011                   | ✅ 20 décembre |
| E9  | Connexion GitHub réelle de la v3 : application GitHub (OAuth) avec l'adresse de retour de la v3, créée par l'auteur dans GitHub | 003 (essai réel), 008 | ✅ 17 décembre |

## P0 · Socle : le tuyau tourne

| Spec              | Contenu                                                                                                               | État |
| ----------------- | --------------------------------------------------------------------------------------------------------------------- | ---- |
| 001 repo-skeleton | monorepo, `features/`, `packages/`, contrôles d'architecture, CI, branches protégées, documentation de référence      | ✅   |
| 002 platform      | config, journal en ajout seul, événements, base pg en TCP, RLS forcée, migrations ; design de Nettio dans la console  | ✅   |
| 003 accounts      | connexion à la console, comptes, rôles, administration                                                                | ✅   |
| 004 keys          | coffre scellé, abonnement relié par collage depuis la console, quotas affichés (servi au sandbox par le relais : 006) | ✅   |
| 005 projects      | créer un projet : dépôt, bases Neon, fiche (sandbox : 006 ; relier l'assistant en un clic : 011)                      | ✅   |
| 006 work-sandbox  | pause, arrêt, liste réseau, environnement construit, relais du modèle (jeton hors du sandbox), aperçu                 | ✅   |
| 007 work-agent    | pilote ACP (Claude Code, Codex), filtre des commandes, rejeu ignoré, reprise                                          | ✅   |
| 008 git           | miroir, bundles, contrôles, poussée, PR vers staging, branche Neon par spec                                           | ✅   |
| 009 specs         | cycle de vie d'une spec, décisions, file simple                                                                       | ✅   |
| 010 proofs        | capture par commit, `share_progress` par ACP, faits vérifiés, fil en direct, CI                                       | ✅   |
| 011 connector     | outils P0, OAuth, instructions, repli texte et image                                                                  | ✅   |
| 012 chat-screens  | cadre des écrans MCP Apps, aperçu, fil du travail                                                                     | ✅   |
| 013 monitoring    | erreurs et santé de Pono, minutes pour la personne, coûts en Administration                                           | ✅   |
| 013b e8-fixes     | correctifs de l'essai E8 : spec bloquée, aperçu sans cadre, règle par commande, spec redonnée, quotas, titres         | ✅   |
| 013d project-ci   | CI générique posée par Pono à la création (l'agent ne la touche pas) ; C9 réussi le 2026-12-20 sur essai-c9           | ✅   |

Fin de P0 (J1) : une spec courte demandée depuis ChatGPT est construite, la PR vers staging a sa
CI verte et les preuves arrivent dans le chat.

### Bilan de P0 (20 décembre 2026)

- **Tenu** : une spec courte demandée depuis ChatGPT et depuis claude.ai est construite, relue en
  captures dans le chat et fusionnée sur staging par le « oui » de la personne (E8, 0 refus à tort).
- **Pas tenu** : « la PR vers staging a sa CI verte ». Un projet créé n'avait aucune CI et l'agent
  n'a pas le droit d'en écrire une. Corrigé par la 013d : Pono pose lui-même une CI générique. Il
  reste une action de l'auteur (droit « Workflows » de l'application GitHub) pour la voir tourner.
  Fait le 20 décembre : sur essai-c9, la PR de l'agent a son job « checks » vert. J1 est tenu.
- **Leçons** : les vrais assistants trouvent ce que les tests ne trouvent pas (13 défauts en E8) ;
  un aperçu en cadre dépend des cookies de l'hébergeur ; une règle de sécurité se lit commande par
  commande ; l'agent ne voit pas son propre rendu tant qu'il n'a pas de navigateur (018).
- **Réajusté** : 013d ajoutée ; 018 élargie (navigateur dans le sandbox, relecture en captures) ;
  018b sources d'images ajoutée ; 022b effacer un projet ajoutée (aujourd'hui, rien dans Pono
  n'efface un projet : le nettoyage des essais E8 s'est fait à la main).

## P1 · Méthode : l'ingénierie

La méthode est une **donnée** vérifiée par un schéma (D-027, 20 décembre) : Pono fournit des
méthodes de base, chacun peut écrire la sienne ; le moteur reste du code de Pono, les scripts ne
tournent que dans le projet (CI, sandbox). 017, 018 et 019 ajoutent leur section à la méthode.

| Spec                   | Contenu                                                                                                                                                                                                         | État |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 014 plan-files         | `brief.md`, `plan.yaml`, `DECISIONS.md`, `LEARNINGS.md` lus et écrits par PR                                                                                                                                    | ✅   |
| 015 methods            | méthodes écrites en données (schéma) : cadrage (5 questions au plus), phases du workflow, exigences ; six méthodes de base ; la personne écrit les siennes ; fiche et premier plan                              | ✅   |
| 016 roadmap            | feuille de route en Phases, Tableau, Calendrier, Jalons, Texte ; dates facultatives ; adresse d'agenda ; bande des phases dans le chat                                                                          | ✅   |
| 017 spec-authoring     | spec, critères, `tasks.md` montrés avant le code ; écran « spec à valider » ; section « spec » de la méthode ; dire « limite d’usage atteinte, reprise à… » au lieu de « rien poussé » (constat 016)            | ✅   |
| 018 quality-loop       | skill de design obligatoire, navigateur dans le sandbox et relecture en captures par l'agent, CI rouge → reprise, vérificateur séparé ; section « qualité » de la méthode                                       | ✅   |
| 018b image-sources     | images du site : photos de la personne, banques libres, génération ; fichier des crédits dans le dépôt                                                                                                          | ✅   |
| 019 plan-loop          | bilan, plan réajusté, décisions et leçons, spec suivante proposée ; section « bilan » de la méthode                                                                                                             | ✅   |
| 020 project-page       | page du projet : aperçu, fil, captures, « oui »                                                                                                                                                                 | ✅   |
| 021 app-secrets        | secrets de l'application donnés dans la console, scellés                                                                                                                                                        | ✅   |
| 022 import-project     | importer un dépôt existant (D-035)                                                                                                                                                                              | ✅   |
| 022b delete-project    | effacer un projet depuis la console ou le chat : dépôt (au choix), bases, sandbox, lignes ; confirmation écrite (D-036)                                                                                         | ✅   |
| 023 starters           | starter « Application Pono » (fr/en, pages légales sur faits) ; contact et e-mails prêts (D-037)                                                                                                                | ✅   |
| 023b auth-payments     | fonctionnalités prêtes connexion (mot de passe oublié, conditions, double saisie, afficher/masquer) et paiement                                                                                                 | ✅   |
| 024 quality-bench      | applications de référence reconstruites et jugées à l'aveugle à chaque changement de skill                                                                                                                      | ✅   |
| 024b chat-agent        | choisir l'agent d'une spec depuis le chat ; la ligne de la spec dit son agent (constat J2)                                                                                                                      | ✅   |
| 024c verifier-journeys | le vérificateur voit des parcours joués (remplir, cliquer) ; vérification, juge et bilan réveillent le sandbox (constats J2)                                                                                    | ✅   |
| 024d branch-release    | Pono libère la base d'une branche qu'il fusionne ou abandonne ; une file arrêtée repart au démarrage (constat J2)                                                                                               | ✅   |
| 024e j2-gaps           | un parcours par critère (plus de limite à 4) ; avant / après des pages touchées jugé par le vérificateur ; agent en attente de limite placé en dernier ; le bilan ne propose rien « à compléter » (constats J2) | ✅   |

Fin de P1 (J2) : une application à plusieurs rôles, une dizaine de specs enchaînées depuis
ChatGPT, qualité tenue de la première à la dernière. Dès J2, Pono se construit avec Pono.

### Bilan de P1 (21 décembre 2026)

Rapport : `pono-strategie/v3/preuves/rapport-j2.md` (essai-j2, atelier vélo à trois rôles, 7 sur 9
critères réussis).

- **Tenu** : dix specs sur staging, toutes proposées, validées et fusionnées depuis l'assistant (30
  décisions, source assistant) ; sept venues du bilan ; CI verte avant chaque fusion ; rôles isolés
  et prouvés par les tests du projet ; aucune commande de l'agent refusée à tort (0 sur 324) ; les
  critères échoués repris par « change » avant la fusion (005, 007, 013).
- **Pas tenu** : « qualité tenue de la première à la dernière » : une régression d'espacement sur
  l'inscription est passée la CI, le vérificateur et le bilan, parce qu'aucun ne compare avec la
  version d'avant (correctif 015 en file dans essai-j2 ; cause traitée par 024e). La partie ChatGPT
  (J2-9) attend une session de l'auteur : l'essai a été mené depuis Claude Code.
- **Leçons** : les parcours trouvent ce que la CI laisse passer (005) ; une ressource libérée
  seulement par un webhook fuit quand le webhook manque (024d) ; quatre parcours ne suffisent pas à
  une spec à plusieurs rôles ; un bilan peut proposer des textes provisoires si on ne l'interdit pas.
- **Repris le 22 décembre** : la régression est corrigée (015), J2-8 est réussi ; reste J2-9.
- **Réajusté** : 024b, 024c, 024d ajoutées et livrées pendant l'essai ; 024e ajoutée avant P2.

## P2 · Production et bascule

| Spec                   | Contenu                                                                        | État |
| ---------------------- | ------------------------------------------------------------------------------ | ---- |
| 025 release-staging    | porte 1 : fusion vers staging, déploiement, santé                              | ✅   |
| 026 release-production | porte 2 : contrôles fixes, migrations compatibles, retour arrière code + base  | ✅   |
| 027 notifications      | e-mail, format unique À décider ; écran « À décider »                          | ✅   |
| 027b quota-wait        | un agent à sa limite apparaît dans « À décider », avec la date de reprise      | ✅   |
| 028 production-loop    | webhooks (CI, erreurs, santé) → signal → spec de correction proposée           | ✅   |
| 028b error-tools       | Sentry et GlitchTip reliés par la personne : les mêmes erreurs, dans son outil | ✅   |
| 029 custom-domains     | domaine personnalisé de l'application                                          | ✅   |
| 030 handover           | reprendre son projet et partir (code, base, domaine)                           | ✅   |
| 031 data-protection    | sauvegardes, conservation du journal, export et suppression d'un compte        | ✅   |
| 032 billing            | offres, paiement, accès à Pono                                                 | ⏸    |
| 033 migrate-v2         | script unique de migration des données de la v2, essayé à blanc                | ✅   |
| 034 switchover         | bascule de pono.kete.digital sur l'OK de l'auteur, puis arrêt de la v2         | ✅   |

Fin de P2 (J3) : la v3 en production, la v2 arrêtée.

## P3 · Autonomie

| Spec                   | Contenu                                                                                                           | État |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------- | ---- |
| 035 autonomy-settings  | niveau de la boucle Plan, plages de travail autonome configurables, budget, autre agent ; console et chat (D-049) | ✅   |
| 036 rhythm-loop        | routine de l'assistant qui prépare la spec suivante, résumé par e-mail et dans le chat au moment choisi (D-050)   | ✅   |
| 037 assistant-fallback | à la limite d'un agent : l'autre continue, sinon reprise à l'heure pile après la levée (D-048)                    | ✅   |
| 038 parallel-specs     | plusieurs specs ouvertes, un agent à la fois ; demandes gardées, conflits intégrés, aperçu par spec (D-051)       | ✅   |
| 039 project-members    | plusieurs personnes par projet, avec des rôles                                                                    | ✅   |
| 040 operator-access    | accès de l'opérateur avec l'accord de la personne                                                                 | ✅   |

### Parcours de la personne (réajusté le 22 décembre 2026)

Constat de l'auteur en parcourant la console : tout marche, mais rien ne guide. Deux oublis de la v3
par rapport à la v2 sont aussi réparés ici : les outils branchés et les skills. Maquette validée :
`pono-strategie/v3/maquette-flux`.

| Spec                 | Contenu                                                                                                               | État |
| -------------------- | --------------------------------------------------------------------------------------------------------------------- | ---- |
| 038b guided-flow     | onglets, pleine largeur, accueil par priorité, décision sans défiler, « Décision suivante », première visite          | ✅   |
| 038c decision-proofs | les images du vérificateur gardées et montrées critère par critère                                                    | ✅   |
| 038d connected-tools | chacun relie ses comptes par catégorie (en ligne ou auto-hébergés) et choisit par projet ; MCP d'abord, clé API sinon | ✅   |
| 038e skills          | menu Skills : celles de Pono, les siennes, ajout (dossier, zip, GitHub, annuaire), activation par projet              | ✅   |
| 038f mcp-tools       | l'agent utilise le MCP des outils reliés, par le relais de Pono : la clé n'entre pas dans le sandbox ; avant P4       | ✅   |

### Ordre des prochaines specs

038b → 038c → 038d → 038e → 038f → 025 → 026 → 028 → 028b → 029 → 030 → 039 → 040 → 034 → 041 à 044. La 032
(paiement) est mise de côté par l'auteur ; elle revient avant l'ouverture au public. 025 et 026
s'appuient sur 038d : l'hébergeur est celui que la personne a relié et choisi pour le projet.

Fin de P3 (J4) : une plage de travail autonome réelle livre des specs qui attendent le « oui ».

## P4 · Objectifs

| Spec              | Contenu                                                                 | État |
| ----------------- | ----------------------------------------------------------------------- | ---- |
| 041 measures      | catalogue de mesures en données, outil d'audience (Umami, PostHog)      | ✅   |
| 041b own-measures | l'application dit ses propres chiffres (inscriptions, commandes)        | ✅   |
| 042 written-loops | boucle écrite en phrase, faisabilité en trois réponses, modèles ; écran | ✅   |
| 043 goals         | objectifs chiffrés, arrêt sur critères ou limite                        | ✅   |
| 044 derived-plan  | plan déduit des outils réellement utilisés                              | ✅   |

Fin de P4 (J5) : une boucle écrite par la personne produit une spec utile.

## P5 · L'usine

Validée dans son principe le 24 décembre 2026 : une seule usine, trois niveaux de contrôle, une boucle réglable, des
outils rangés par rôle. Schéma : `pono-strategie/v3/usine-pono.html`. Les écrans attendent la maquette.

| Spec                     | Contenu                                                                                                   | État |
| ------------------------ | --------------------------------------------------------------------------------------------------------- | ---- |
| 045 tool-roles           | un outil remplit plusieurs rôles ; un seul déroulement ; choix par le chat                                | ✅   |
| 046 tool-stacks          | « Ma pile » : ses outils par défaut, repris par chaque projet (écran : maquette)                          | ✅   |
| 047 app-payments         | le paiement de l'application comme un rôle : Moneroo et Stripe                                            | ✅   |
| 048 any-mcp              | brancher n'importe quel MCP : lire, écrire, supprimer ; par projet                                        | ✅   |
| 048b mcp-sign-in         | les serveurs MCP qui n'acceptent qu'une page de connexion (OAuth)                                         | ✅   |
| 049 wake-ups             | sonnette générique, issues et remarques de PR, un seul tri                                                | ✅   |
| 050 engineering-steps    | étapes de contrôle en données : coupée, avertit, bloque ; tests réglables                                 | ✅   |
| 051 load-check           | montée en charge sur la version de test, à la demande                                                     | ✅   |
| 052 second-reviewer      | relecture du code et de l'architecture par une autre session                                              | ✅   |
| 053 boards               | tableau de tous les projets et de chaque projet, panneau, date de départ                                  | ✅   |
| 054 improve-tab          | onglet « Améliorer » : buts, boucles, chiffres ; Vue d'ensemble en cinq étapes                            | ✅   |
| 055 skill-files          | un skill à plusieurs fichiers : arborescence, rendu, modifier, images                                     | ✅   |
| 057 auto-test            | « Met en test sans demander » : quand tous les contrôles sont bons, avant la 056                          | ✅   |
| 056 factory-screen       | l'usine dessinée et réglable, quand ses moteurs (049 à 052) existent                                      | ✅   |
| 058 chat-cards           | dans le chat : tous les projets, la demande de l'agent, le but                                            | ✅   |
| 059 online-staging       | la version de test en ligne : une image, une base à part, porte fermée                                    | ✅   |
| 060 true-checks          | le vérificateur clique juste, la carte dit ce qui s’est passé                                             | ✅   |
| 061 framing-levels       | à quoi sert la version 1 : essai, lancement ou produit complet                                            | ✅   |
| 062 online-trial         | le parcours complet en ligne avec un vrai agent, et ce qu'il a fait corriger                              | ✅   |
| 063 claude-sign-in       | se connecter avec Claude dans le projet, sans jeton à copier                                              | ✅   |
| 064 opencode             | commencer sans abonnement : un agent inclus, dans la limite d’un essai                                    | ✅   |
| 065 journeys-kept        | un parcours illisible n'efface plus les autres ; usage au clavier montré                                  | ✅   |
| 066 landing              | la page publique, dans les deux langues, avec un contrôle réel comme preuve                               | ✅   |
| 067 production-trial     | ce que le premier projet en production a montré : critères lisibles au téléphone, consigne des parcours   | ✅   |
| 068 image-library-update | la bibliothèque d'images sans alerte grave                                                                | 🔨   |
| 069 agents-as-data       | les agents déclarés en données ; aucun nom d'agent dans le moteur                                         | 🔨   |
| 070 quality-loop         | l'agent corrige seul tant qu'il progresse, et Pono dit pourquoi il s'arrête                               | 🔨   |
| 071 new-interface        | cinq onglets, le but en tête, le travail en quatre colonnes, Simple ou Technique                          | 🔨   |
| 072 objective-sheets     | on raconte son projet, Pono en déduit le but, ce qui le compte, les outils et la maquette                 | 🔨   |
| 073 instructions         | on dit en une phrase quoi suivre, quoi faire, avec quel outil ; Pono montre ce qu'il a compris            | 🔨   |
| 074 result-loop          | le but démarre seul, un changement à la fois, garder ou retirer, panne d'abord, avis et visites           | 🔨   |
| 075 upkeep               | failles lues chaque jour, un lot de paquets par mois, feuille de route avec attentes, outils et entretien | 🔨   |
| 076 live-proof           | une vraie application construite d'une phrase, puis améliorée ; tout défaut est corrigé dans Pono         | 🔨   |

Fin de P5 : une usine partie d'un modèle, réglée par la personne, fait progresser une vraie application vers son but.

### Bilan de P2, P3 et P4 (24 décembre 2026)

| Jalon                                         | État      | Pourquoi                                                                                  |
| --------------------------------------------- | --------- | ----------------------------------------------------------------------------------------- |
| J3 : la v3 en production, la v2 arrêtée       | en partie | en ligne le 30 décembre 2026, v2 arrêtée ; reste un premier projet en production          |
| J4 : une plage livre des specs qui attendent  | tenu      | essai réel de la 035 : la spec est partie seule à 03:00 et a attendu le « oui »           |
| J5 : une boucle écrite produit une spec utile | en partie | boucle et objectif réels ont proposé leurs specs ; aucune n'a été construite par un agent |

- **Reste à prouver avec un agent réel** : une mesure demandée (041b), une spec de boucle (042), un essai d'objectif (043).
  Le tunnel de développement a atteint sa limite mensuelle ; la bascule (034) lève aussi ce blocage.
- **Reste à prouver avec d'autres comptes** : deux personnes sur un projet (039), un transfert de base (030), PostHog (041).
- **Mis de côté par l'auteur** : le paiement (032), qui revient avant l'ouverture au public.
- **Attend l'auteur** : le paiement GitHub, pour que la CI des projets privés tourne, la suite du J2 dans ChatGPT (J2-9), le choix du modèle par projet (019b, proposé).

## Essais à chaque fin de phase

Connecteur et écrans essayés dans ChatGPT, claude.ai, Claude Code et Codex, avec critères
enregistrés avant l'essai.
