# 016 — la feuille de route : le plan du projet lu en Phases, Tableau, Calendrier, Jalons

Date : 2026-12-20. Dépend de : 009, 012, 014, 015. Phase P1 (méthode). Reprend la maquette validée
en v2 le 2026-12-12 (`pono-strategie/maquette-feuille-de-route`, spec v2 134) dans le style de la v3
(D-010 : design Nettio, accent indigo).

## Ce qui a été validé (relu avant d'écrire)

| Validé                                                      | Où                          | Repris ici                                |
| ----------------------------------------------------------- | --------------------------- | ----------------------------------------- |
| Une seule source : `.pono/plan.yaml`, changé par PR         | 014 (D-026)                 | oui : Pono lit, n'écrit jamais le plan    |
| Ligne d'état « Phase n sur m · titre · x sur y · jalon »    | maquette 134                | oui                                       |
| Bandeau de la prochaine décision avec « Décider »           | maquette 134                | oui, relié à la spec de Pono              |
| Vues Phases, Tableau, Calendrier, Jalons, Texte             | maquette 134                | oui, les cinq                             |
| Dates facultatives `milestone`, `not_before`, `due`         | maquette 134                | oui, contrôlées (vraie date `AAAA-MM-JJ`) |
| Abonnement agenda par jeton dont seul le condensé est gardé | spec v2 134                 | oui                                       |
| Carte du chat : bande « Phase n sur m », Décider, Ouvrir    | maquette 134                | oui, dans l'écran progress (012)          |
| Assistant d'abord, rien ne bloque                           | mémoire « assistant first » | un plan faux s'affiche avec ses problèmes |
| Design v3 = Nettio, accent indigo, rayons 2 à 4 px          | D-010                       | oui, classes existantes de `pono.css`     |

Écarts assumés avec la maquette v2, parce que la v3 n'a pas ces données : pas de numéros d'issue
GitHub (la v3 travaille en specs numérotées), pas de cases cochées sur les critères de sortie (la
sortie d'une phase est une phrase `exit` ; la cocher viendra avec le bilan en 019), pas de
« Fonctionnalités » ni d'outils par phase.

## Grille UX (personas, bureau et téléphone)

| Personne                | Question                               | Où l'écran répond                                                                     |
| ----------------------- | -------------------------------------- | ------------------------------------------------------------------------------------- |
| Gérante (non technique) | « Où on en est ? »                     | Ligne d'état : Phase 1 sur 3 · titre · 2 specs sur 6 faites · jalon le 8 janvier      |
| Gérante pressée         | « Qu'est-ce que je dois faire, moi ? » | Bandeau : la spec qui attend sa parole, bouton « Décider » vers la spec               |
| Personne prudente       | « Quand passe-t-on à la suite ? »      | Vue Phases : la phrase de sortie de chaque phase, ses specs et leur état              |
| Développeur             | « Qui fait quoi, dans quel ordre ? »   | Vue Tableau : À faire, En cours, À décider, Fait ; numéro de spec et PR               |
| Associé, comptable      | « Quand sera-t-il prêt ? »             | Vues Calendrier et Jalons ; adresse d'abonnement pour son agenda                      |
| Agent de code           | « Le plan, exactement ? »              | Vue Texte : le fichier tel qu'il est dans le dépôt, et ses problèmes                  |
| Téléphone, au comptoir  | « Je vérifie vite »                    | Ligne d'état, bandeau, vues en onglets, phases empilées, tableau en colonnes empilées |
| Projet sans plan        | « Et maintenant ? »                    | Phrase claire : demande à ton assistant de faire le plan ; rien d'inventé             |
| Plan cassé              | « Pourquoi rien ne s'affiche ? »       | Les problèmes en une phrase chacun, la vue Texte reste lisible                        |
| Dans le chat            | « Où en est mon projet ? »             | `project_status` : bande des phases en tête de l'écran, même texte sans écran         |

Écrans : la page du projet garde tout ce qu'elle montre et gagne une carte « Feuille de route »
(ligne d'état, bande des phases, lien) ; la page `/projects/:slug/roadmap` porte les cinq vues.

## Critères (écrits avant l'exécution)

| #   | Critère         | Réussi si                                                                                                                                                                                                                                |
| --- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Dates du plan   | `milestone` (phase), `not_before` et `due` (spec) facultatifs ; une date qui n'est pas un vrai jour `AAAA-MM-JJ` donne un problème en une phrase, sans casser le reste                                                                   |
| C2  | Modèle          | Une fonction pure donne phases (fini, en cours, prévu), specs reliées aux specs de Pono par numéro, colonnes du tableau, prochaine décision, événements datés                                                                            |
| C3  | API             | `GET /v1/projects/:slug/roadmap` rend la feuille de route lue sur `staging` (sinon `main`) ; sans plan, `plan: null` ; plan faux, ses problèmes ; autre compte : 404                                                                     |
| C4  | Page, vues      | `/projects/:slug/roadmap` : ligne d'état, bandeau, cinq vues ; la vue choisie est dans l'adresse (`?view=`)                                                                                                                              |
| C5  | Page du projet  | La page du projet garde ses cartes et gagne la carte « Feuille de route » (ligne d'état, bande, lien)                                                                                                                                    |
| C6  | Calendrier      | Grille du mois avec jalons, échéances, « à partir de », passages sur staging ; mois précédent et suivant ; aujourd'hui marqué                                                                                                            |
| C7  | Agenda          | « Créer l'adresse » donne une adresse `webcal` montrée une fois ; seul le condensé est gardé ; « Nouvelle adresse » rend l'ancienne muette ; le fichier `.ics` est valide (jalons et échéances, journées entières) ; un jeton faux : 404 |
| C8  | Chat            | `project_status` : l'écran progress montre la bande des phases ; le texte garde la ligne du plan                                                                                                                                         |
| C9  | Textes          | fr et en par paraglide, aucun texte en dur ; tutoiement                                                                                                                                                                                  |
| C10 | Téléphone       | 390 px : rien ne déborde, les vues restent utilisables                                                                                                                                                                                   |
| C11 | Essai réel      | Sur un vrai projet (`essai-015`) avec dates ajoutées par PR : les cinq vues justes, carte du projet, abonnement lu par un client iCal                                                                                                    |
| C12 | Confidentialité | La page de confidentialité dit que l'adresse d'agenda est gardée en condensé (fr, en)                                                                                                                                                    |
| C13 | CI              | Job `check` vert sur la PR                                                                                                                                                                                                               |

Hors champ : changer le plan depuis la console (le plan change par l'assistant et une PR) ; cocher
les critères de sortie (019) ; la feuille de route de tous les projets à la fois.
