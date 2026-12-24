# 045 — tool-roles

## Le validé relu

- 24 décembre : les outils sont rangés par rôle ; un outil peut avoir plusieurs rôles et se relie une seule fois ; chacun
  choisit par projet, aussi par une phrase dans le chat. « Tout doit être générique, proprement. »
- D-054 : une clé est essayée avant d'être gardée, puis scellée ; aucune réponse ne la rend. La base se choisit à la création.
- D-056 : l'agent lit les outils par une liste choisie, jamais avec la clé.
- D-069 : une nouvelle catégorie apparaît dans le schéma sans y toucher.

## Constat

| Où                  | Ce qui n'est pas générique                                  |
| ------------------- | ----------------------------------------------------------- |
| Un outil            | n'a qu'une catégorie : le relier deux fois pour deux usages |
| La base de données  | la liste des catégories est écrite dans deux contraintes    |
| Choisir un outil    | un bloc de code par catégorie (e-mails, erreurs, audience)  |
| Ce que reçoit l'app | les noms des clés sont mêlés au déroulement                 |
| Le chat             | dit les outils choisis, mais ne sait pas en choisir un      |

## Choix

1. **Un outil dit les catégories qu'il remplit.** Un compte relié apparaît dans chacune, avec une seule clé.
2. **Un seul déroulement pour toutes** : choisir le lieu, ouvrir chez l'outil, donner ses valeurs à l'application, noter
   le choix. L'outil rend des valeurs ; une table dit sous quel nom et où l'application les reçoit.
3. **Restent à part, exprès** : la base (fixée à la création) et l'hébergement (tenu tant qu'un site y vit).
4. **La base de données ne connaît plus la liste.** Ajouter une catégorie : une ligne de catalogue, ses mots, un adaptateur.
5. **Dans le chat** : `choose_tool`, sur la parole de la personne, avec un compte déjà relié. Jamais une clé.
6. Un échec à mi-chemin ne laisse rien chez l'outil ; un choix remplacé libère ce qu'il avait fait.

## Hors de cette spec

« Ma pile » (046, attend la maquette), le paiement relié (047), n'importe quel MCP (048).

## Critères (réussi / échoué)

| #   | Critère                                                                                      |
| --- | -------------------------------------------------------------------------------------------- |
| C1  | Un compte à deux catégories se relie une fois, apparaît dans les deux et sert chacune à part |
| C2  | Quitter une catégorie ne touche pas l'autre ; le compte reste tant qu'une seule sert         |
| C3  | E-mails, erreurs et audience passent par le même code ; leurs effets sont inchangés          |
| C4  | Un échec après l'ouverture libère ce qui a été fait chez l'outil ; aucun choix noté          |
| C5  | Des comptes existants sont repris, sans perte, même deux du même nom dans deux catégories    |
| C6  | Le chat choisit et quitte un outil par son nom ; plusieurs lieux possibles : il les donne    |
| C7  | Aucune clé dans une réponse, un journal ou le chat                                           |
| C8  | La console garde ses écrans ; clavier et largeurs inchangés                                  |
| C9  | Un essai réel dans la console et par le chat, sur un vrai compte                             |
| C10 | Contrôles, tests, CI verts                                                                   |
