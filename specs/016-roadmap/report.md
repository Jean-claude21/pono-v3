# 016 — rapport

Date : 2026-12-20. Essai réel sur `essai-015` : `proofs/real-run.md`. Suite complète : 182 réussis,
1 ignoré ; `pnpm check` vert.

| #   | Critère         | Résultat   | Preuve                                                                                                      |
| --- | --------------- | ---------- | ----------------------------------------------------------------------------------------------------------- |
| C1  | Dates du plan   | ✅ réussi  | `roadmap.test.ts` (plan) : « demain » et 2027-02-30 en une phrase chacun, le plan reste lu ; réel : PR #2   |
| C2  | Modèle          | ✅ réussi  | `roadmap.test.ts` (plan) : phases, jointure « 3 » = « 003 », colonnes, hors plan, décision, événements      |
| C3  | API             | ✅ réussi  | `features/roadmap/roadmap.test.ts` (vraie base) : staging, problèmes, autre compte 404, sans session 401    |
| C4  | Page, vues      | ✅ réussi  | captures `01` à `10` ; la vue est dans l'adresse (`?view=board`…), flèches entre les onglets                |
| C5  | Page du projet  | ✅ réussi  | capture `11` : cartes gardées, carte « Feuille de route » après les specs (décision non répétée)            |
| C6  | Calendrier      | ✅ réussi  | captures `03`, `04`, `09` : jalon, échéance, passages sur staging, aujourd'hui marqué, mois suivant         |
| C7  | Agenda          | ✅ réussi  | test sur vraie base + réel : condensé seul, montré une fois, ancienne adresse 404, ical.js lit 4 événements |
| C8  | Chat            | ✅ réussi  | `project_status` réel : bande des phases ; captures `12` à `14` (fr, en sombre, 380 px)                     |
| C9  | Textes          | ✅ réussi  | `check:strings` vert ; messages `roadmap_*` et `screen_phase_*` en fr et en ; captures en et fr             |
| C10 | Téléphone       | ✅ réussi  | captures `07` à `09` et `14` : rien ne déborde, cinq onglets tiennent, tableau « À décider » en tête        |
| C11 | Essai réel      | ✅ réussi  | `proofs/real-run.md` : dates ajoutées par une vraie spec et une PR, vues justes, agenda lu                  |
| C12 | Confidentialité | ✅ réussi  | `content.fr.ts`, `content.en.ts` : « L'adresse d'agenda d'un projet », empreinte seule                      |
| C13 | CI              | voir la PR |                                                                                                             |

Constats :

1. Les problèmes du plan sont écrits en anglais (ils servent aussi à l'agent et aux PR, 014) : la
   console les montre tels quels sous un titre en français. À traduire si des personnes non
   anglophones les voient souvent.
2. Quand le quota de l'agent est atteint, la spec dit « Le dernier travail n'a rien poussé » au lieu
   de « quota atteint, reprise à 02:10 » : texte trompeur venu de 009, inscrit dans la 017 (ROADMAP).
3. L'écran du chat montre en tête la spec 001 quand deux specs sont sur staging (choix existant de 012) ; la bande des phases, elle, est juste.
