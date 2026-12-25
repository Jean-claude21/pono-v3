# 046 — tool-stacks

## Le validé relu

- Maquette « usine » du 24 décembre, onglet « Ma pile » : une ligne par rôle, un choix par ligne, « Aucun », et « Relier ton compte »
  quand l'outil choisi n'est pas relié. « Chaque nouveau projet les reprend ; tu peux en changer un dans le projet, ou le dire dans
  le chat. » « Un changement ici ne touche pas les projets déjà créés. »
- 045 : un outil dit ses rôles, un seul déroulement pour choisir. 038d : la base se fixe à la création.

## Constat

Chaque projet repart de zéro : l'hébergement, les e-mails, l'audience se choisissent un par un, à chaque fois. Une application créée
depuis le chat naît donc sans hébergement, et ne se met pas en ligne.

## Choix

1. **Un outil par défaut par rôle**, gardé dès le clic. L'outil peut se choisir avant d'être relié : la ligne dit ce qui manque et
   mène au bon endroit.
2. **Le strict nécessaire** : un compte n'est demandé que s'il y en a plusieurs, un lieu que s'il y en a plusieurs, une adresse
   d'envoi pour les e-mails. Un outil qui crée un lieu neuf pour chaque projet n'en demande jamais.
3. **À la création**, le projet prend la pile, rôle par rôle, par le même déroulement que le choix à la main.
4. **Un outil qui refuse n'arrête pas la création** : le projet est prêt, et sa page dit quel outil manque, pourquoi, et comment le
   reprendre.
5. **La base est à part**, car définitive : « Celle de Pono » est le choix de départ. Si la pile demande un compte qui manque, la
   création s'arrête avant de rien créer et le dit.
6. **Un dépôt importé ne reçoit rien** : il a déjà ses outils. Seule la base suit la pile.
7. **Dans le chat**, le même outil lit et change la pile ; créer un projet y dit ce qui a été pris et ce qui manque.

## Hors de cette spec

Plusieurs piles par personne ; appliquer la pile aux projets déjà créés.

## Grille UX

| Question de la personne                | Réponse                                                                   |
| -------------------------------------- | ------------------------------------------------------------------------- |
| À quoi sert cet écran ?                | une phrase en haut : tes outils par défaut, repris par chaque projet neuf |
| Pourquoi cette ligne n'est pas prête ? | ce qui manque est écrit sur la ligne, avec le geste                       |
| Est-ce que je casse mes projets ?      | non, et c'est écrit                                                       |
| Mon projet neuf, qu'a-t-il pris ?      | dit avant de créer, puis visible dans ses outils                          |

## Critères (réussi / échoué)

| #   | Critère                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------ |
| C1  | Choisir, changer, enlever un outil par rôle ; gardé et relu ; vrais logos                                          |
| C2  | Un outil non relié se choisit ; la ligne mène à ce compte ; une fois relié, la ligne est prête sans rien refaire   |
| C3  | Plusieurs comptes ou lieux : demandés ; un seul : pris ; un lieu neuf par projet : jamais demandé                  |
| C4  | Un projet créé reçoit chaque outil prêt, avec ses valeurs pour l'application                                       |
| C5  | Un outil qui refuse : projet prêt, manque nommé avec sa raison, repris d'un clic ; les autres outils sont pris     |
| C6  | La base de la pile sert à la création ; compte manquant : rien n'est créé, la raison est dite ; « Pono » reste dit |
| C7  | Changer la pile ne change aucun projet existant ; retirer un compte la laisse lisible                              |
| C8  | Dans le chat : lire et changer la pile ; créer un projet dit ce qui a été pris et ce qui manque                    |
| C9  | Une autre personne ne lit ni ne change rien ; la pile est dans la copie de mes données                             |
| C10 | Clavier ; 1920, 1366, 1024 et 390 sans débordement, clair et sombre, français et anglais                           |
| C11 | Essai réel : un projet créé avec un vrai compte de la pile                                                         |
| C12 | Contrôles, tests, Impeccable, CI                                                                                   |
