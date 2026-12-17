# Leçons de Pono v3

Une leçon concrète après chaque travail important, sans secret ni donnée client. Les leçons des
preuves P1 à P10 et T3 sont dans `pono-strategie/v3/evolutions-v3.md` et dans `code/LEARNINGS.md`.

## 2026-12-17 — Squelette (spec 001)

- Un paquet par feature avec un champ `exports` qui ne publie que `index.ts` : l'outil interdit
  alors les imports profonds sans règle supplémentaire.
