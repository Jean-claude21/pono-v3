# 057 — auto-test

## Le validé relu

- Maquette « usine », premier « Ton oui », troisième choix : « Met en test sans demander. Tu regardes sur la version de test, quand tu
  veux. » Les deux autres : « Propose, puis attend » et « Construit, puis attend ».
- Vision : l'usine continue seule après le code. La mise en ligne garde le « oui », toujours.

## Constat

Les deux premiers choix existent (035). Le troisième non : aujourd'hui, tout s'arrête à « À relire », même quand chaque contrôle est
bon. L'écran « Usine » (056) ne peut pas montrer un réglage qui n'agit pas.

## Choix

1. **Un quatrième niveau d'autonomie** : `test`. Pono construit comme au niveau « construire » (plages, budget), puis met lui-même la
   spec dans la version de test.
2. **Seulement si tout est bon** : aucun contrôle en échec, tous les critères réussis, aucun problème grave, chaque contrôle choisi a
   vraiment tourné, et les contrôles du code sont verts. Au moindre doute, la spec attend la personne, comme avant.
3. **Contrôles du code pas encore finis** : Pono attend leur fin (le message de GitHub), et relit une fois à l'heure suivante. Toujours
   pas verts : la personne décide.
4. **Ce que la personne a voulu elle-même suit aussi ce niveau** : ses demandes, le bilan, la routine, un contrôle de la charge.
5. **Ce qui vient de dehors attend toujours son « oui »** : une issue, une sonnette, une demande d'un membre, une réparation. Un
   inconnu ne doit pas pouvoir faire entrer du code. Les boucles et les buts gardent la promesse écrite dans leur phrase.
6. **C'est écrit** : l'historique de la spec dit que Pono l'a mise en test, sans « oui » de la personne.
7. **La mise en ligne ne change pas** : elle attend toujours son « oui ».

## Hors de cette spec

L'écran « Usine » (056). Mettre en ligne seul.

## Grille UX

| Question de la personne        | Réponse                                               |
| ------------------------------ | ----------------------------------------------------- |
| Qu'est-ce qui entre sans moi ? | la version de test seulement, écrit sous le choix     |
| Et si c'est mauvais ?          | au moindre échec, la spec t'attend                    |
| Qui a mis cette spec en test ? | « Mise en test par Pono » dans l'historique           |
| Comment revenir en arrière ?   | choisir un autre niveau ; il s'applique tout de suite |

## Critères (réussi / échoué)

| #   | Critère                                                                                                                                   |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Niveau `test`, tout est bon : la spec arrive seule dans la version de test, la suivante continue                                          |
| C2  | Un critère raté ou incertain, un problème grave, un contrôle qui n'a pas tourné, un contrôle du code rouge ou absent : la personne décide |
| C3  | Contrôles du code en cours : Pono attend leur fin, puis met en test ; une heure après sans réponse, la personne décide                    |
| C4  | Issue, sonnette, membre, réparation, boucle, but : jamais mis en test sans elle                                                           |
| C5  | Conflit avec une autre spec : l'agent l'intègre, tout est contrôlé de nouveau                                                             |
| C6  | La personne répond pendant ce temps : sa réponse gagne, rien n'est fait deux fois                                                         |
| C7  | L'historique dit que Pono l'a fait ; la mise en ligne attend toujours son « oui »                                                         |
| C8  | Les autres niveaux se comportent comme avant                                                                                              |
| C9  | Console (carte Autonomie) et chat, français et anglais                                                                                    |
| C10 | Contrôles, tests, Impeccable, CI                                                                                                          |
