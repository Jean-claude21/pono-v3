# 074 — Rapport

Suite des critères de `spec.md`. « Base » = test sur un vrai Postgres.

| N°  | Résultat | Preuve                                                                                                                                                                             |
| --- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Réussi   | `features/goals/result-loop.test.ts` : deux mises en ligne simultanées font un seul but ; arrêté, supprimé ou écrit par la personne, il n'est pas remplacé (base)                  |
| C2  | Réussi   | Aucun essai nouveau avant la fin des 7 jours, un seul ensuite (base)                                                                                                               |
| C3  | Réussi   | 60 visites pour 100 demandées : aucun verdict, même quand la cible semble atteinte, puis 30 jours ; à 30 jours sans assez de visites, « trop peu pour conclure » et attente (base) |
| C4  | Réussi   | Baisse : choix demandé, prévenu une seule fois, et l'écran dit que ce n'est pas une preuve (base, captures)                                                                        |
| C5  | Réussi   | Cible atteinte mais 5 problèmes pour 2 permis : choix demandé avant de conclure (base)                                                                                             |
| C6  | Réussi   | 4 problèmes avant et après : rien n'est reproché ; 6 : si (base)                                                                                                                   |
| C7  | Réussi   | Deux clics à la fois font un retrait ; sans agent relié, rien ne bouge ; quand la version d'avant ne peut pas être resservie, la boucle attend la mise en ligne du retrait (base)  |
| C8  | Réussi   | Panne ouverte : aucun essai, et l'écran le dit (base, et vu dans la console locale)                                                                                                |
| C9  | Réussi   | But, essais et date : base. Les minutes par semaine sont la limite générale de travail autonome : elles retiennent le lancement de la spec, le but attend                          |
| C10 | Réussi   | Les 20 tests des buts d'avant passent sans changement                                                                                                                              |
| C11 | Réussi   | `proofs/` : 1440 et 390 pixels, français et anglais ; « Le garder » cliqué dans la console                                                                                         |
| C12 | Réussi   | `features/connector/goals.test.ts` : actions `keep` et `undo` (base)                                                                                                               |
| C13 | Réussi   | `visits` : une heure et un total, rien d'autre ; `feedback` : 10 envois par minute, champ piège, aucune page publique                                                              |
| C14 | Réussi   | `packages/starters/starters.test.ts` installe l'application avec toutes les fonctionnalités prêtes, passe leurs tests sur une vraie base et construit                              |

## Ce qui reste à voir ailleurs

- Le retrait complet (version d'avant resservie chez l'hébergeur, puis code retiré par l'agent) et le bouton « Donner mon avis » sur un vrai site : spec 076.
- Une visite est une arrivée : une personne qui revient compte deux fois. Un robot qui cache son nom est compté.
- Les captures viennent de données d'essai.
