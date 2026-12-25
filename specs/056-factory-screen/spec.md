# 056 — factory-screen

## Le validé relu

- Maquette « usine » validée le 24 décembre : onglet « Usine » entre « Améliorer » et « Outils et skills ». Le dessin de l'usine, un
  modèle, et le réglage de l'étape choisie : à côté du dessin sur un grand écran, par-dessus sur un écran plus petit, en feuille basse
  au téléphone.
- « Garder l'existant » : rien n'est retiré, seulement rangé au bon endroit.
- Que du réel : un interrupteur dessiné doit agir.

## Constat

Les moteurs existent (035, 049 à 052, 057), mais dispersés : contrôles et autonomie dans Réglages, réveils dans Outils. Personne ne
voit le chemin d'une demande, ni ce qui l'arrête. Trois réglages de la maquette n'existent pas : couper les dates du plan, couper les
chiffres, choisir l'agent qui commence.

## Choix

1. **L'écran montre et règle la même chose que le reste.** Il écrit dans les réglages existants ; un changement dans le chat s'y voit.
2. **Cinq entrées** : la parole ne se coupe pas. Le plan coupé : une date ne lance plus rien, la spec reste prévue. Une issue : le
   réglage de 049. Une panne coupée : Pono prévient, sans proposer. Un chiffre coupé : buts et boucles lisent et préviennent, sans
   proposer de travail.
3. **Premier « Ton oui »** : les trois choix de la maquette. « Faire le bilan seulement » reste ; il est montré s'il est actif, et se
   choisit toujours dans Réglages.
4. **Construction** : les agents reliés, dans l'ordre ; « Inverser l'ordre » s'il y en a deux. Le second ne prend la suite que si la
   personne l'a permis (035).
5. **La carte « Contrôles » quitte Réglages** : tout ce qu'elle fait est dans l'usine, essai de charge compris. L'ancienne adresse y
   mène. L'autonomie complète (plages, budget) reste dans Réglages, avec un lien.
6. **Second « Ton oui »** : il se lit et ne se coupe pas.
7. **Dessin en SVG**, chaque étape au clavier, avec un nom qui dit son état.

## Hors de cette spec

Les cartes du chat (résumé de tous les projets, demande de l'agent, but). Ajouter une étape à soi.

## Grille UX

| Question de la personne            | Réponse                                                                    |
| ---------------------------------- | -------------------------------------------------------------------------- |
| Que devient ma demande ?           | le dessin, de gauche à droite, puis le retour quand la mesure est mauvaise |
| Où est-ce que ça s'arrête ?        | les losanges « Ton oui » et les étapes qui bloquent                        |
| Qu'est-ce qui la réveille ?        | les cinq entrées, chacune écoutée ou coupée                                |
| Comment changer une étape ?        | la toucher : son réglage s'ouvre à côté                                    |
| Je n'y connais rien                | un modèle règle tout ; une phrase dit pour qui il est                      |
| Qu'est-ce qui ne se coupe jamais ? | la phrase du bas                                                           |

## Critères (réussi / échoué)

| #   | Critère                                                                                                              |
| --- | -------------------------------------------------------------------------------------------------------------------- |
| C1  | L'onglet « Usine » suit la maquette : dessin, modèle, réglage, phrase du bas ; ordinateur, tablette, téléphone       |
| C2  | Un modèle choisi règle les cinq contrôles ; une étape changée affiche « Réglage à toi » ; relu après rechargement    |
| C3  | Plan coupé : une spec datée ne part pas à sa date, l'écran dit pourquoi ; rallumé, elle part                         |
| C4  | Chiffre coupé : un but et une boucle ne proposent plus de travail et le disent ; rallumé, ils reprennent             |
| C5  | Issue et panne : l'interrupteur change le vrai réglage, dans les deux sens                                           |
| C6  | Les trois niveaux du premier « oui » agissent ; sur « test » le dessin dit « Sans »                                  |
| C7  | Agent en premier : une nouvelle spec part avec lui ; un agent non relié n'est jamais montré                          |
| C8  | Rien de perdu : essai de charge, contrôles propres au dépôt, ancienne adresse des contrôles, autonomie dans Réglages |
| C9  | Clavier seul, lecteur d'écran (nom et état de chaque étape), français et anglais, clair et sombre                    |
| C10 | Le chat lit et change les mêmes réglages                                                                             |
| C11 | Contrôles, tests, Impeccable, CI                                                                                     |
