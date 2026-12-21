# 024d — Les bases des branches libérées par Pono, les files reprises au démarrage

## Le validé relu

- Une base par branche de spec (spec 008, E5), au plus dix par projet ; le staging Neon a dix
  branches au plus (REGLES §1).
- La base d'une branche part quand la PR est fermée, sur l'événement signé de l'hébergeur de code,
  jamais par sondage (spec 008, C7 ; REGLES §2).
- Assistant d'abord : Pono ne bloque jamais la personne (D-040, mémoire « assistant first »).
- Aucune boucle qui interroge la base ; une tâche au démarrage est permise (`resumeWorks`, `autoBench`).

## Le constat (essai J2, 21/12/2026)

La spec 010 d'essai-j2 n'a pas démarré : `database_branches_full`. Les neuf specs déjà fusionnées
gardaient leur base : l'événement « Pull request » de l'application GitHub n'est pas encore réglé,
et Pono fusionne lui-même sans rien libérer. Neon (branche `main` + 9) a refusé la onzième.

Ensuite, la spec est restée « validée » avec son échec, sans que rien ne la relance : une file
arrêtée par un départ manqué attendait un autre événement qui ne venait pas.

## Les choix

1. Quand Pono fusionne une PR (« yes » de la personne) ou abandonne une spec, il libère la base de
   la branche aussitôt, avant de lancer la suivante. L'événement de l'hébergeur reste le chemin des
   PR fermées ailleurs (sur GitHub à la main). Un échec de l'hébergeur de base est ignoré : la
   décision tient.
2. Une fusion refusée garde la branche et sa base.
3. Au démarrage du serveur, après la reprise des travaux, chaque file dont la première spec n'a pas
   pu partir est relancée une fois. Aucun minuteur.
4. Le bilan lit `staging`, pas la base de la branche : il n'en a pas besoin.

## Grille UX

Aucun écran ne change. Pour la personne : la spec suivante part au lieu de rester bloquée sur une
erreur qu'elle ne peut pas corriger.

## Critères (réussi / échoué)

| #   | Critère                                                                              |
| --- | ------------------------------------------------------------------------------------ |
| C1  | « yes » fusionne et libère la base de la branche, même si l'hébergeur de base échoue |
| C2  | Une fusion refusée ne libère rien                                                    |
| C3  | « abandon » libère la base de la branche                                             |
| C4  | Une file arrêtée par un départ manqué repart au démarrage suivant, une fois          |
| C5  | Essai réel : la 010 d'essai-j2 part après la libération et le redémarrage            |
| C6  | `pnpm check` et la suite complète verts                                              |
