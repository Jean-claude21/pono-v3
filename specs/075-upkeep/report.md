# 075 — Rapport

« Base » = test sur un vrai Postgres (`features/signals/packages.test.ts`).

| N°  | Résultat | Preuve                                                                                                                                                                                                                 |
| --- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Réussi   | Vraies alertes publiques : la liste de départ de Pono, plus lodash 4.17.20, donne deux failles graves (GHSA-35jh-r3h4-6jhm, GHSA-r5fr-rjxr-66jc). La spec proposée nomme paquet, version et alerte (base)              |
| C2  | Réussi   | Quatre lectures et un redémarrage : un problème, une spec (base)                                                                                                                                                       |
| C3  | Réussi   | Ignorée, l'alerte se tait encore 60 jours après ; une nouvelle est dite (base)                                                                                                                                         |
| C4  | Réussi   | Version retirée du dépôt : le problème se ferme (base)                                                                                                                                                                 |
| C5  | Réussi   | `faultyNow` répond oui, la boucle de résultat attend (074), la phrase à l'écran le dit                                                                                                                                 |
| C6  | Réussi   | Un lot après 30 jours, jamais deux ouverts, pas d'e-mail, pas dans « À décider » (base)                                                                                                                                |
| C7  | Réussi   | Lecture réelle dans l'instance locale le 31/12 à 16:00:01 UTC : 180 paquets du vrai dépôt d'essai, aucune faille grave. Service muet, dépôt ou fichier illisible : rien n'est ouvert, rien n'est dit « à jour » (base) |
| C8  | Réussi   | Un paquet venu d'ailleurs que du registre public n'est pas envoyé (test)                                                                                                                                               |
| C9  | Réussi   | Sans `package-lock.json` : « Paquets non suivis » (base)                                                                                                                                                               |
| C10 | Réussi   | `features/plan/roadmap.test.ts`                                                                                                                                                                                        |
| C11 | Réussi   | `proofs/road-*` : 1440 et 390 pixels, français et anglais                                                                                                                                                              |
| C12 | Réussi   | L'outil `signals` dit l'état des paquets, `repair` et `ignore` valent pour les nouveaux genres                                                                                                                         |

## À savoir

- Les phases des captures sont des données d'essai, et la faille montrée à l'écran a été ajoutée dans la base locale. La ligne « 180 paquets » vient de la vraie lecture.
- L'application de la spec 076, en ligne, a été lue le 1er janvier à 09:00 UTC : 182 paquets, aucune faille grave. Aucun agent n'a donc encore eu à corriger une vraie faille sur une vraie application : cette partie n'est prouvée que par les tests.
- Corrigé au passage : au téléphone, l'état d'une spec était coupé dans la feuille de route.
