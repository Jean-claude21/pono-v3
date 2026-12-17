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

## 2026-12-17 — Comptes (spec 003)

- Avec « à jour » exigé sur `staging` et sur `main`, la mise en production par commit de fusion
  bloque la suivante : garder l'option sur la branche d'intégration seulement (D-012).
- Un contrôle « nom de fournisseur interdit » doit laisser passer deux usages légitimes : le logo
  d'un outil et les pages légales, que la loi oblige à nommer les prestataires.
- Chez Nettio, le bouton principal prend la couleur du texte ; l'accent ne sert qu'aux signaux.
  Lire la feuille entière avant d'affirmer où va l'accent.
- Reconstruire la console (`pnpm check` lance `vite build`) pendant qu'elle tourne casse la page
  ouverte : les anciens fichiers JavaScript disparaissent, la page reste inerte et un bouton
  « inactif tant que la case n'est pas cochée » ne s'active jamais. Relancer la console après
  chaque build local avant un essai par l'auteur.
- Une application GitHub ne lit `/user/emails` qu'avec la permission « Email addresses » ; sans
  elle, l'e-mail d'un profil masqué n'arrive pas. Les pages légales disent « quand GitHub la
  communique ».
