# Leçons de Pono v3

Une leçon concrète après chaque travail important, sans secret ni donnée client. Les leçons des
preuves P1 à P10 et T3 sont dans `pono-strategie/v3/evolutions-v3.md` et dans `code/LEARNINGS.md`.

## 2026-12-17 — Squelette (spec 001)

- Un paquet par feature avec un champ `exports` qui ne publie que `index.ts` : l'outil interdit
  alors les imports profonds sans règle supplémentaire.

## 2026-12-17 — Socle (spec 002)

- GitHub accepte une poussée directe sur une branche protégée quand le commit poussé est la tête
  d'une PR dont la CI est verte : la PR est alors marquée fusionnée. Pour prouver qu'une poussée
  directe est refusée, pousser un commit qui n'est passé par aucune PR.
- Un superutilisateur ignore la RLS, même forcée. Les tests de politiques passent donc par
  `set local role` vers un rôle sans privilège, comme le rôle de production.
- Un fichier copié pour rester identique à sa source (la feuille de Nettio) s'exclut de Prettier :
  sinon la comparaison ligne à ligne est perdue.
