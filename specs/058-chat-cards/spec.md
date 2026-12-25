# 058 — chat-cards

## Le validé relu

- Maquette « usine » validée le 24 décembre, page « Dans le chat » : trois cartes. Tous les projets, la demande de l'agent, le but.
- Tout assistant doit marcher : sans affichage des cartes, les mêmes informations viennent en texte, et « oui » s'écrit.
- Que du réel : un bouton dessiné agit, un compte vient du tableau de la console.

## Constat

Dans le chat, une carte existe pour une spec et pour l'aperçu. « Où en sont mes projets ? », « que demande l'agent ? » et « où en est mon
but ? » ne donnent que du texte.

## Choix

1. **`board`, un nouvel outil** : les comptes des cinq colonnes, puis ce qui attend la personne, le plus ancien d'abord, trois lignes au
   plus et le nombre des autres. Mêmes données que le tableau de l'accueil.
2. **`agent_requests`, un nouvel outil** : chaque geste demandé, avec le serveur, la raison et toutes ses valeurs. « Oui, une fois » et
   « Non » passent par `answer_request`, qui existe.
3. **Une demande trop longue pour être lue en entier dans la carte n'a pas de « oui »** : un lien mène à la console.
4. **`goals` montre une carte** : le chiffre au départ, le chiffre maintenant, les essais, ce que le but attend. Atteint : « Viser plus
   haut », ou « plus bas » quand moins est mieux.
5. **« Lire le plan », « Regarder », « Viser plus haut » écrivent la phrase dans le chat** à la place de la personne. Si l'assistant ne le
   permet pas, la carte donne la phrase à écrire. `project_status` reçoit `spec` pour montrer celle qui est nommée.
6. **Une réponse sans données pour la carte la referme** : elle ne reste plus sur « Pono prépare l'écran ».

## Hors de cette spec

Changer un réglage de l'usine depuis une carte. Écrire un but dans la carte : cela se dit.

## Grille UX

| Question de la personne            | Réponse                                                            |
| ---------------------------------- | ------------------------------------------------------------------ |
| Où en sont mes projets ?           | cinq comptes, puis les trois choses qui attendent depuis longtemps |
| Par quoi je commence ?             | la première ligne, avec un seul bouton                             |
| Qu'est-ce que l'agent veut faire ? | le geste, l'outil, la raison, les valeurs exactes                  |
| Et si je dis oui ?                 | fait une fois, avec ces valeurs ; la carte dit le résultat         |
| Mon but avance ?                   | départ, maintenant, essais, ce qu'il attend                        |
| Mon assistant n'affiche rien       | le texte dit la même chose                                         |

## Critères (réussi / échoué)

| #   | Critère                                                                                                             |
| --- | ------------------------------------------------------------------------------------------------------------------- |
| C1  | `board` : comptes identiques à ceux du tableau de la console, ce qui attend dans le bon ordre, le reste compté      |
| C2  | `agent_requests` : toutes les valeurs montrées ; « Oui, une fois » fait le geste une seule fois ; « Non » le refuse |
| C3  | Une demande déjà tranchée ailleurs, ou trop longue : la carte le dit, sans faux « oui »                             |
| C4  | `goals` : but en cours, atteint, terminé sans l'être, aucun but                                                     |
| C5  | Les boutons écrivent la phrase dans le chat ; sinon la carte la donne à écrire                                      |
| C6  | `project_status` avec `spec` montre cette spec                                                                      |
| C7  | Rien ne vient de dehors, aucun jeton, un texte de l'agent n'est jamais lu comme du HTML                             |
| C8  | Sans carte, le texte dit la même chose                                                                              |
| C9  | Une personne ne voit que ses projets                                                                                |
| C10 | Suit la maquette ; ordinateur et téléphone, clair et sombre, français et anglais, clavier                           |
