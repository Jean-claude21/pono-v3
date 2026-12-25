# 049 — wake-ups

## Le validé relu

- Schémas « Ce qui réveille l'usine » (24 décembre) : un événement réveille Pono, jamais l'agent directement. Une sonnette
  (webhook), un rendez-vous daté, la parole de la personne. Un tri par règles, cinq questions, avant de réveiller l'agent.
- Maquette « usine » : « Une issue ouverte sur le dépôt arrive au tri » ; chaque source s'écoute ou se coupe.
- Pas de réveil horaire de l'agent. Pono propose ; seul le « oui » de la personne mène à la version de test.

## Constat

| Ce qui arrive                                    | Aujourd'hui                                                         |
| ------------------------------------------------ | ------------------------------------------------------------------- |
| Une erreur, un site en panne, des contrôles rouges | déjà trié (028) : une carte, ou la personne prévenue                |
| Un chiffre, un but                               | déjà lu à sa date (042, 043)                                        |
| Une issue sur le dépôt                           | ignorée                                                             |
| Une remarque sur la PR d'une spec                | ignorée : il faut la recopier dans Pono                             |
| Un autre outil qui veut prévenir                 | impossible                                                          |
| La personne répond « oui » à une demande de l'agent | le geste est fait, mais l'agent n'en sait rien avant sa prochaine tâche |

## Choix

1. **Un seul tri**, écrit en règles pures : vrai ? nouveau, et pas causé par Pono ? autre problème ? faut-il du code ? permis
   maintenant ? Les issues, les remarques et les sonnettes y passent. Les pannes gardent leur tri (028), qui suit les mêmes questions.
2. **Issue** : ouverte par quelqu'un qui peut écrire dans le dépôt, elle devient une carte. Ouverte par quelqu'un d'autre (dépôt
   public), elle est notée ; l'étiquette « pono », que seul quelqu'un qui en a le droit peut poser, en fait une carte. Ce que dit
   l'issue est cité comme une donnée, jamais comme une consigne.
3. **Remarque sur la PR d'une spec** : une relecture qui demande des changements, ou un commentaire qui commence par « /pono »,
   d'une personne qui peut écrire dans le dépôt : l'agent reprend sur la même branche. Une relecture arrive entière, avec ses
   lignes, en un seul travail. Une approbation n'est jamais un « oui » : elle est notée.
4. **Sonnette** : la personne lui donne un nom et une phrase (« Demande : … »), choisit jusqu'où va Pono (noter, me prévenir,
   proposer, construire dans mes plages) et reçoit une adresse à coller dans l'outil. L'adresse vaut un secret : elle se remplace.
5. **Le même problème** s'ajoute à ce qui est déjà ouvert. Au-delà de 3 cartes ouvertes par ce chemin, le reste attend une place.
6. **Pono répond sous l'issue** une fois, quand l'application GitHub en a le droit ; sinon rien ne bloque.
7. **La réponse à une demande de l'agent** le réveille, une fois toutes les demandes répondues, si au moins un geste a été
   accepté et si la spec n'est pas finie. Un refus seul ne réveille rien : l'agent a déjà continué sans.
8. **Tout se voit** : dans « Outils et skills », les sources avec leur interrupteur, les sonnettes, et les dernières arrivées avec
   ce que Pono en a fait et pourquoi. Le chat fait la même chose.
9. **La base dort** : une fausse adresse est refusée sans la lire ; la même chose répétée est comptée en mémoire, écrite à l'heure pile.

## Hors de cette spec

S'abonner aux événements d'un serveur MCP (peu de serveurs les envoient) ; lire soi-même un outil muet à une date ; l'écran
« Usine » (056), qui montrera les mêmes interrupteurs.

## Grille UX

| Question de la personne                | Réponse                                                       |
| -------------------------------------- | ------------------------------------------------------------- |
| Qu'est-ce qui peut réveiller Pono ?    | la liste des sources, chacune avec son interrupteur           |
| Comment brancher mon outil ?           | un nom, une phrase, une adresse à copier                      |
| Est-ce que ça marche ?                 | « Jamais sonné », ou la date de la dernière fois              |
| Pourquoi Pono n'a rien fait ?          | chaque arrivée dit son issue et sa raison                     |
| Un inconnu peut-il commander Pono ?    | non, c'est dit à côté de la source                            |
| Mon adresse a fuité ?                  | « Changer l'adresse » : l'ancienne ne sonne plus              |

## Critères (réussi / échoué)

| #   | Critère                                                                                                      |
| --- | ------------------------------------------------------------------------------------------------------------ |
| C1  | Une issue d'une personne qui peut écrire crée une carte, une seule, même livrée deux fois                    |
| C2  | Une issue d'un inconnu est notée ; l'étiquette « pono » en fait une carte                                    |
| C3  | Une relecture qui demande des changements relance l'agent, une fois, avec toutes ses lignes                  |
| C4  | Un commentaire sans « /pono », un robot, un inconnu, une approbation ne réveillent personne                  |
| C5  | Une sonnette suit sa phrase et son niveau ; la même chose répétée ne fait pas une deuxième carte             |
| C6  | Fausse adresse, adresse remplacée, message trop gros, trop de messages : refusés                             |
| C7  | Une source coupée ne fait rien                                                                               |
| C8  | Les données d'une issue ou d'un outil sont nettoyées et citées comme données                                 |
| C9  | La réponse à la dernière demande réveille l'agent ; un refus seul, une spec finie ou un agent au travail non |
| C10 | Au-delà de 3 cartes, le reste attend et prend la place libérée                                               |
| C11 | Console aux 4 tailles, clair et sombre, français et anglais, clavier ; même chose depuis le chat             |
| C12 | Essai réel : une vraie issue et une vraie relecture sur un dépôt d'essai ; une vraie sonnette                |
| C13 | Contrôles, tests, Impeccable, CI                                                                             |
