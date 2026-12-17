# 002 — Rapport des critères

| Critère                      | Résultat   | Preuve                                                                                            |
| ---------------------------- | ---------- | ------------------------------------------------------------------------------------------------- |
| C1 Migrations idempotentes   | réussi     | `foundations.test.ts` ; `pnpm migrate` deux fois sur une base neuve : 1 puis 0 fichier            |
| C2 Migration figée           | réussi     | `foundations.test.ts`                                                                             |
| C3 Migration atomique        | réussi     | `foundations.test.ts`                                                                             |
| C4 Journal en ajout seul     | réussi     | `foundations.test.ts` (propriétaire compris)                                                      |
| C5 Comptes isolés            | réussi     | `foundations.test.ts`, sous un rôle sans privilège comme en production                            |
| C6 Rôle qui contourne la RLS | réussi     | test ; serveur en production : « refusing to start », sortie 1 ; en développement : avertissement |
| C7 Secrets masqués           | réussi     | `platform.test.ts`                                                                                |
| C8 Table sans RLS forcée     | réussi     | `guards.test.mjs`                                                                                 |
| C9 Design de Nettio          | réussi     | `design.test.ts` ; `diff` avec `nettio.css` : deux lignes, celles de l'accent                     |
| C10 Langue et thème          | réussi     | navigateur : Auto → clair sur appareil clair, Sombre gardé au rechargement, EN → « Home »         |
| C11 Captures                 | réussi     | `proofs/console-{fr-dark,fr-light,en-light}-{desktop,phone}.webp`                                 |
| C12 CI verte                 | voir la PR | job `check`                                                                                       |

Point ouvert, noté dans D-011 : vérifier au premier déploiement que le rôle de la base Neon ne
contourne pas la RLS.
