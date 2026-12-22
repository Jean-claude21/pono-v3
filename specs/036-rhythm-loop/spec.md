# 036 — rhythm-loop

## Le validé relu

- B2 : la boucle Rythme vient après Plan, Qualité et Production.
- B3 : une boucle ne fait que créer une spec dans le même tuyau ; elle ne dit jamais « oui ».
- B5 : plages choisies librement, ou un lancement à n'importe quel moment ; « déclenchées par les
  routines de son assistant ». Aucun créneau imposé ni nommé.
- Schéma 0 (D · l'autonomie) : déclencheur → choisir la spec prête suivante → construire et faire
  vérifier dans le budget → **résumé envoyé au moment choisi, avec les captures** → « oui ».
- D-049 : niveau, plages et budget par projet, dans Pono.
- D-044 : un e-mail par attente nouvelle, avec un interrupteur.
- La personne parle d'abord à son assistant ; tout doit marcher dans chaque assistant, sans écran.
- L'utilisateur ne voit que des minutes.

## Constat

- Quand un bilan ne propose rien (plan épuisé, bilan illisible, projet jamais lancé), la boucle Plan
  s'arrête : personne ne choisit la spec prête suivante de la feuille de route.
- Rien ne raconte ce qui s'est passé pendant l'absence : seulement un e-mail par attente.

## Choix

1. **La routine appartient à l'assistant de la personne** (tâche programmée de ChatGPT, de Claude ou
   de Codex). Pono ne la crée pas à sa place : l'outil `routine` donne le texte à coller et la même
   consigne à chaque passage. Aucune heure n'est conseillée.
2. À chaque passage, `routine` dit projet par projet ce qui est possible, d'après les réglages :
   rien (un travail court, une parole est attendue, niveau « bilan seulement »), ou **préparer la
   spec prête suivante** : la première spec à faire de la feuille de route dont la date `not_before`
   est passée.
3. L'assistant lit les fichiers du projet, écrit la spec (critères et tâches) et l'envoie avec
   `propose_spec` et `routine: true`. Elle suit alors les mêmes règles que celle d'un bilan : attente
   du « oui », ou départ dans une plage et dans le budget au niveau « construire ».
4. Une routine ne lance rien directement et ne décide de rien. Avec `routine: true`, une deuxième
   proposition est refusée tant qu'une spec attend ou se construit.
5. **Résumé** : par compte, éteint par défaut. La personne choisit ses jours et son heure pile, dans
   son fuseau. À ce moment : un e-mail avec ce qui a avancé depuis le résumé précédent (relu, sur
   staging, arrêté, prévu), les minutes de travail et une capture par spec à relire (cinq au plus).
   Rien de nouveau : pas d'e-mail.
6. Le même résumé se demande au chat à n'importe quel moment (outil `summary`), avec les captures
   dans le résultat ; le demander ne décale pas le résumé envoyé.
7. Une seule minuterie, celle de 035 et 037 ; à l'heure pile. Aucun sondage.
8. Toutes les heures de la console sont écrites dans le fuseau de la personne, dès le premier
   affichage : le navigateur garde son fuseau dans un cookie, le serveur écrit avec (trouvé pendant
   l'essai : le serveur écrivait dans le sien, puis React signalait l'écart).
9. Le résumé et les e-mails « À décider » sont deux réglages séparés : couper l'un garde l'autre.

## Grille UX (accueil, sous « À décider »)

| Question de la personne              | Réponse à l'écran                                            |
| ------------------------------------ | ------------------------------------------------------------ |
| Qu'est-ce qui m'attend ?             | inchangé : « À décider » d'abord                             |
| Puis-je recevoir un point régulier ? | « Recevoir un résumé par e-mail » : jours et heure, choisis  |
| Quand part le prochain ?             | une phrase avec le jour et l'heure                           |
| Comment l'arrêter ?                  | un seul geste                                                |
| Et sans adresse e-mail ?             | la même phrase que pour « À décider » : le chat le donne     |
| Comment brancher mon assistant ?     | page Agents : demander « crée ma routine Pono » dans le chat |

## Critères (réussi / échoué)

| #   | Critère                                                                                       |
| --- | --------------------------------------------------------------------------------------------- |
| C1  | `routine` rend un texte à coller, sans heure conseillée, et la situation de chaque projet     |
| C2  | Spec prête suivante : première à faire, `not_before` respecté, jamais une spec déjà dans Pono |
| C3  | Une proposition de routine suit niveau, plages et budget ; jamais notée comme un « oui »      |
| C4  | Une spec en cours ou en attente : la routine n'ajoute rien                                    |
| C5  | Résumé éteint par défaut ; jours, heure et fuseau respectés, changement d'heure compris       |
| C6  | Un seul e-mail par moment, même après un redémarrage ; rien de nouveau, pas d'e-mail          |
| C7  | Captures dans l'e-mail et dans le chat ; aucune adresse ni jeton dedans                       |
| C8  | Chaque compte ne voit que ses projets                                                         |
| C9  | Une seule minuterie ; `/health` sans base                                                     |
| C10 | fr et en, bureau et téléphone, sans débordement ; Impeccable sans constat                     |
| C11 | Essai réel : une routine prépare une spec, elle se construit dans une plage, le résumé arrive |
| C12 | `pnpm check`, suite complète et CI verts                                                      |
