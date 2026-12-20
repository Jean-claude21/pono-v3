# 024 — essai réel du banc (20/12/2026)

Pono local (API sur la branche 024, base locale), sandbox réel, agent Codex, juge = Codex dans une
session séparée sans outils. Trois projets de banc créés par Pono : `bench-vitrine`,
`bench-comptes`, `bench-tableau` (dépôt, bases de production et de staging, starter application).

## Passage 1 — bouton « Lancer le banc » (empreinte df3c29b)

| Référence           | Note | Design | Clarté | Fidélité | Téléphone | Phrase du juge (résumé)                          | Captures |
| ------------------- | ---- | ------ | ------ | -------- | --------- | ------------------------------------------------ | -------- |
| Atelier Terre       | 8,5  | 9      | 9      | 6        | 10        | formulaire qui dit l'envoi indisponible          | 4        |
| Cercle de lecture   | 8,3  | 9      | 9      | 6        | 9         | « Mon espace » et l'éditeur absents des captures | 12       |
| Suivi des commandes | 9,5  | 9      | 10     | 9        | 10        | sélecteur de langue superflu                     | 2        |

Les trois specs ont été abandonnées après jugement ; le passage s'est fermé seul (« terminé »).

## Modification de skill

Une phrase ajoutée temporairement à la fin de `frontend-design/SKILL.md` (« un formulaire demandé
fonctionne de bout en bout »). Nouvelle empreinte ba4eaa4. Retirée après l'essai.

## Passage 2 — démarrage automatique (`PONO_BENCH=auto`)

Journal de l'API au démarrage : `bench at start · result: started`. Au démarrage précédent, sans
`auto` : `result: off`.

| Référence           | Lettres tirées             | Nouvelle | Ancienne (même juge) | Préférée | État          |
| ------------------- | -------------------------- | -------- | -------------------- | -------- | ------------- |
| Atelier Terre       | A = nouvelle, B = ancienne | 8,3      | 8,3                  | égales   | jugée         |
| Cercle de lecture   | A = ancienne, B = nouvelle | 8,3      | 8,5                  | ancienne | **en baisse** |
| Suivi des commandes | A = ancienne, B = nouvelle | 9,0      | 9,3                  | ancienne | **en baisse** |

- Le juge a vu les deux versions sous leurs lettres ; Pono les a remises à leur place.
- Les captures du passage 1 ont été effacées (0 gardée) ; celles du passage 2 restent (4, 12, 2).
- Six sessions de juge en tout (`works.kind = 'judge'`), toutes terminées.
- Constat honnête : la phrase ajoutée n'a pas réglé le formulaire de la vitrine ; le banc le montre.

## Captures

- `01-card-empty-desktop.webp` : carte avant tout passage.
- `02-pass1-desktop.webp` : passage 1, premières notes.
- `03-pass2-desktop.webp`, `04-pass2-phone.webp` : passage 2, deux références « en baisse ».
