# 016 — essai réel (2026-12-20)

Projet réel `essai-015` (dépôt GitHub privé, plan créé en 015). API et console locales, tunnel
public fixe, agent Claude Code dans le sandbox. Les jetons et adresses sont masqués ici.

## 1. Les dates ajoutées au plan par une vraie spec (C1, C11)

1. `decide` « yes » sur la spec 001 (MCP) : PR #1 fusionnée sur `staging`.
2. `request_change` (MCP) : « Ajoute des dates au plan : jalon de la phase 1 le 9 janvier 2027,
   phase 2 le 6 février, phase 3 le 6 mars ; p1.2 au plus tard le 30 décembre 2026 ».
3. Premier travail arrêté en 4 s : quota de l'agent atteint (`waiting_quota`, reprise à 02:10 UTC).
   Relancé à 02:10 par `decide` « change » : PR #2.
4. Diff de la PR #2 : `milestone: "2027-01-09"`, `"2027-02-06"`, `"2027-03-06"` sur les phases,
   `due: "2026-12-30"` sur p1.2, spec 002 listée `done` sous p1, D-002 dans `DECISIONS.md`. Le texte
   de la PR de Pono : « .pono/plan.yaml reads well. Plan: phase 1 of 3 … 2/7 specs done ».
5. `decide` « yes » : PR #2 sur `staging`.

## 2. Les vues (C4, C5, C6, C10)

Captures `01` à `11` : ligne d'état « Phase 1 sur 3 · Maquette · Specs faites : 2 sur 7 · jalon le
9 janvier 2027 » ; phases avec jalons et échéance ; tableau (5 à faire, 2 faites, 002 « À décider »
avant le « oui », capture `10`) ; calendrier (passages sur staging le 20, échéance le 30, jalon le
9 janvier) ; jalons en frise et en liste ; texte du fichier ; téléphone 390 px sans débordement ;
carte sur la page du projet.

## 3. L'adresse d'agenda (C7, C11)

| Étape                                       | Résultat                                                                                                  |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `POST /v1/projects/essai-015/calendar`      | 201, adresse `https://…/v1/calendars/•••.ics`                                                             |
| Jeton en clair dans `calendars`             | absent ; seul le condensé SHA-256 est gardé                                                               |
| Lecture par le tunnel public, sans session  | 200, `text/calendar; charset=utf-8`                                                                       |
| Analyse par ical.js (moteur de Thunderbird) | « essai-015 · Feuille de route », 4 événements                                                            |
| Événements                                  | 30 déc. « Au plus tard · Maquette des pages » ; 9 janv., 6 févr., 6 mars « Jalon · … », journées entières |
| Nouvelle adresse                            | l'ancienne répond 404, la nouvelle 200                                                                    |
| Jeton faux                                  | 404                                                                                                       |

## 4. Le chat (C8)

`project_status` (MCP) rend le texte « Plan: phase 1 of 3, « Maquette » — 2/7 specs done » et, pour
l'écran, la bande `{current: 1, total: 3, phases: [Maquette (done, done, todo) jusqu'au 2027-01-09,
Construction, Livraison]}`. L'écran progress réel, rendu dans un hôte MCP Apps de test : captures
`12` (fr, clair), `13` (en, sombre), `14` (380 px).
