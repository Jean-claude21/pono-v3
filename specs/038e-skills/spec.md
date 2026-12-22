# 038e — skills

## Le validé relu (22 décembre 2026)

- Une page **Skills** dans le menu : celles de Pono, les miennes, en ajouter.
- Dans chaque projet, la personne active ou coupe. La méthode en propose.
- Ajouter depuis un dépôt GitHub, un dossier, un fichier zip, l'annuaire public, ou en l'écrivant.
  **La personne lit la skill en entier avant de l'ajouter.**
- Les skills utiles de la v2 reviennent. Celles de sécurité sont **toujours actives**.
- Projet → « Outils et skills ». Style inchangé.

## Constat

Pono n'a que deux skills. Seule la méthode les choisit, dans un fichier. La personne ne les voit nulle
part et ne peut pas en apporter une.

## Choix

1. **Une skill est une donnée** : un dossier avec `SKILL.md`. Celles de Pono portent en plus leur nom
   et leur phrase en français et en anglais, leur famille, et si elles sont toujours actives.
2. **Reprises de la v2, adaptées** : comptes, e-mails, pages légales, formulaire de contact, exports,
   référencement, textes vrais, base qui dort, décisions et preuves, spec avant le code, direction de
   design, pas de secrets, migrations sûres. Leurs textes ne nomment que les outils de la v3.
3. **Le choix d'un projet** : la méthode propose, la personne active ou coupe. Seuls ses écarts sont
   gardés : une méthode qui change continue de proposer.
4. **L'agent** reçoit les skills actives, avec leur phrase : il lit celle qui sert, au moment où elle
   sert. Le contexte reste léger.
5. **Une skill ajoutée est un texte donné à l'agent** : 60 fichiers et 600 Ko au plus, du texte
   seulement (le reste est laissé de côté et nommé), chemins contrôlés. Elle est privée à son compte. Elle ne coupe jamais une skill de
   sécurité et ne prend pas le nom d'une skill de Pono.
6. **Lire puis ajouter** : deux gestes. Pono ne garde rien avant le second.
7. **Annuaire** : recherche dans skills.sh, un clic de la personne par recherche.
8. **Chat** : voir les skills d'un projet, en activer ou couper une.
9. **Modifier** une skill à soi : la reprendre et l'enregistrer. Une skill de Pono se lit, sans se
   modifier ; la copier la rend sienne.

## Grille UX

| Question de la personne             | Réponse à l'écran                                       |
| ----------------------------------- | ------------------------------------------------------- |
| C'est quoi, une skill ?             | une phrase en haut de la page                           |
| Lesquelles servent dans ce projet ? | Projet → Outils et skills → Skills : une case par skill |
| Pourquoi celle-ci est active ?      | « Proposée par la méthode » ou « Toujours active »      |
| Que dit-elle ?                      | « Lire » : tous ses fichiers                            |
| Comment en ajouter une ?            | quatre entrées, puis lecture, puis « Ajouter »          |
| Est-ce risqué ?                     | la source est dite ; « lis-la : ton agent la suivra »   |

## Critères (réussi / échoué)

| #   | Critère                                                                                                                                  |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Les skills de Pono sont listées par famille, en français et en anglais, et se lisent en entier                                           |
| C2  | Par projet : la méthode propose, la personne active ou coupe, le choix tient                                                             |
| C3  | Une skill de sécurité ne se coupe pas, ni par la console, ni par l'API, ni par le chat                                                   |
| C4  | L'agent reçoit exactement les skills actives, les siennes comprises                                                                      |
| C5  | Ajout depuis GitHub, un dossier, un zip, l'annuaire et l'écriture ; lue avant d'être gardée                                              |
| C6  | Trop lourd, chemin qui sort du dossier, sans `SKILL.md` : refusé avec la raison ; un fichier qui n'est pas du texte est laissé, et nommé |
| C7  | Une skill n'est visible et utilisable que par son compte                                                                                 |
| C8  | Modifier et retirer la sienne ; la retirer la coupe partout                                                                              |
| C9  | Le chat liste, active et coupe                                                                                                           |
| C10 | Aucun texte d'une skill de Pono ne nomme un outil de la v2                                                                               |
| C11 | Clavier ; aucun débordement à 1920, 1366, 1024 et 390 px, en français et en anglais                                                      |
| C12 | Essai réel : une skill de l'annuaire ajoutée, activée, lue par un vrai agent                                                             |
| C13 | Contrôles, tests, Impeccable, CI ; copie des données et confidentialité à jour                                                           |
