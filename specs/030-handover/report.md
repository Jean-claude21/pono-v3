# 030 — rapport

| #   | Critère                                   | Résultat | Preuve                                                                    |
| --- | ----------------------------------------- | -------- | ------------------------------------------------------------------------- |
| C1  | Chaque chose a son vrai propriétaire      | réussi   | `handover.test.ts` ; `release.test.ts` (chat) ; `real-taken-fr-1366.webp` |
| C2  | Reprise, même adresse, site jamais coupé  | réussi   | `real-run.md` ; dans une seule organisation, voir plus bas                |
| C3  | Ensuite, tout passe par la clé            | réussi   | `real-run.md` (mise en ligne) ; `handover.test.ts`, `tools.test.ts`       |
| C4  | Coupure entre les deux bases              | réussi   | `handover.test.ts` ; `half-fr-1366.webp`                                  |
| C5  | Refus du compte : rien n'a bougé          | réussi   | `handover.test.ts`, `tool.test.ts` ; `refused-fr-390.webp`                |
| C6  | La copie se restaure à l'identique        | réussi   | `real-run.md` ; `handover.test.ts`, `database-copy.test.ts`               |
| C7  | Copie pour la personne seule, sans secret | réussi   | `handover.test.ts` ; `real-run.md`                                        |
| C8  | Quitter ne supprime rien                  | réussi   | `real-run.md`                                                             |
| C9  | Refus de quitter                          | réussi   | `handover.test.ts`                                                        |
| C10 | Fiche sans valeur secrète, que du vrai    | réussi   | `handover.test.ts`                                                        |
| C11 | Un autre compte n'y touche pas            | réussi   | `handover.test.ts`                                                        |
| C12 | Clavier, aucun débordement                | réussi   | 9 états, 4 largeurs, 2 langues : 0 défaut ; gestes faits au clavier       |
| C13 | Essai réel                                | réussi   | `real-run.md`                                                             |
| C14 | Contrôles, tests, Impeccable, CI          | réussi   | suite verte ; Impeccable sans remarque ; CI : voir la PR                  |

## Dit franchement

- **Le transfert vers le compte d'une autre personne n'est pas prouvé en réel** : l'essai est resté dans Kete. L'hôte
  l'annonce en accès anticipé. À essayer avec le premier utilisateur ; s'il est refusé, la copie SQL reste.
- Si l'offre du compte n'a plus de place, l'hôte refuse. Pono le dit, et rien ne bouge.
- La copie demande `pg_dump` 17 sur le serveur (`PONO_PG_DUMP_PATH`). À installer à la bascule (034) ; sans lui, le
  bouton n'apparaît pas.
- Après le départ, l'application envoie encore ses erreurs à une adresse de Pono qui ne les prend plus. La fiche dit
  quelles variables retirer.
- Un test de `features/work` a dépassé 60 s pendant que la machine faisait autre chose. Relancé seul : réussi en 30 s.
- Les captures `*-390` et `*-1024` montrent la carte seule, découpée par l'outil, pas tout l'écran.
- Les clés gardées par Pono s'effacent au départ. Celles du site y restent. L'écran le dit avant.
