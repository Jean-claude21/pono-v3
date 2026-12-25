# 049 — rapport

## Ce qui change

« Outils et skills » a une vue « Réveils ». Une issue, une remarque sur une PR ou le message de n'importe quel outil arrive à Pono, qui
trie par règles et dit ce qu'il en a fait. L'agent n'est réveillé que pour un vrai travail.

## Critères

| #   | Résultat | Preuve                                                                                                                         |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------------ |
| C1  | réussi   | essai réel : une vraie issue livrée deux fois, une seule carte, comptée une fois ; fausse signature refusée                    |
| C2  | réussi   | tests : issue d'un inconnu notée ; étiquette « pono », carte                                                                   |
| C3  | partiel  | essai réel : relecture livrée deux fois, transmise une fois ; tests : toutes ses lignes. L'agent n'a pas démarré, voir dessous |
| C4  | réussi   | essai réel : un commentaire ordinaire ignoré ; tests : robot, inconnu, approbation                                             |
| C5  | réussi   | essai réel : une carte, cinq sonneries comptées ; tests : les quatre niveaux                                                   |
| C6  | réussi   | essai réel : fausse adresse 404, ancienne adresse 404, message trop gros 413 ; test : trop de messages 429                     |
| C7  | réussi   | essai réel : sonnette coupée, rien ; source coupée au clavier ; test : une issue n'y fait rien                                 |
| C8  | réussi   | essai réel : e-mail et jeton masqués, texte de l'issue cité comme une description à lire                                       |
| C9  | réussi   | tests : dernière réponse, refus seul, spec finie, agent au travail                                                             |
| C10 | réussi   | test : trois cartes, les suivantes attendent puis prennent la place libre                                                      |
| C11 | réussi   | 1920, 1366, 1024 et 390 sans débordement, clair et sombre, français et anglais, clavier ; mêmes gestes dans le chat            |
| C12 | partiel  | vraie issue, vraie relecture, vraie sonnette sur un dépôt d'essai ; reprise par l'agent non vue                                |
| C13 | réussi   | types, règles, textes, format, Impeccable, tests ; la CI juge la pull request                                                  |

## Trouvé par l'essai et corrigé

- Une issue livrée deux fois disait « 2 fois » : seule une sonnette compte ses répétitions.
- Couper une sonnette ou changer son adresse oubliait les répétitions gardées en mémoire : elles sont écrites d'abord.
- Les vieux messages ne partaient qu'à l'arrivée d'un autre : ils partent aussi avec le ménage quotidien du journal.
- « Jamais sonné » avait la couleur d'une alerte.

## Pas prouvé, pas fait

- L'agent qui reprend la branche après une relecture, dans un vrai sandbox : il lui faut une adresse publique, absente de l'essai
  local. Le démarrage a échoué et la spec est revenue « à relire », comme prévu.
- GitHub n'a pas livré lui-même : ses messages exacts, lus dans le journal d'un webhook du dépôt d'essai, ont été signés puis livrés
  à Pono en local.
- La réponse de Pono sous l'issue : l'application d'essai n'a pas encore le droit « Issues ». Le refus n'a rien bloqué ; un test couvre
  la réponse.
