# 016 — tâches

1. [x] Relire ce qui a été validé : maquette v2 134, D-010, D-026, mémoire « assistant d'abord ».
2. [x] Grille UX et critères C1 à C13 écrits avant le code (`spec.md`).
3. [x] Contrat : dates facultatives `milestone`, `not_before`, `due` ; `Roadmap`, `RoadmapResponse`,
       `CalendarResponse`.
4. [x] `@pono/plan` : `dateProblems` dans le contrôle du plan, `roadmap` (fonction pure),
       `calendarFile` (iCalendar, lignes pliées à 75 octets) ; tests.
5. [x] Feature `@pono/roadmap` : table `calendars` (condensé du jeton, RLS forcée),
       `GET /v1/projects/:slug/roadmap`, `POST /v1/projects/:slug/calendar`,
       `GET /v1/calendars/:token.ics` ; test sur une vraie base.
6. [x] Console : page `/projects/:slug/roadmap` (ligne d'état, bandeau, cinq vues, `?view=`), carte
       sur la page du projet, styles en classes `rm-*`, téléphone.
7. [x] Chat : bande des phases dans l'écran progress de `project_status` ; consigne de l'assistant
       sur les dates ; consigne de l'agent sur les dates.
8. [x] Textes fr et en ; page de confidentialité (adresse d'agenda).
9. [x] Essai réel sur `essai-015` : dates ajoutées au plan par une spec réelle, vues, carte, agenda.
10. [x] D-028, ROADMAP, `.pono/plan.yaml`, LEARNINGS, rapport et preuves.
