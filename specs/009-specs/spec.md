# 009 — specs : le cycle d'une spec, les décisions, la file

Date : 2026-12-18. Dépend de : 007 (travaux), 008 (branche, PR). Architecture §2 et §3, D-005.

## Ce que la personne gagne

Elle demande un changement ; Pono en fait une **spec** (une branche, une PR) qui suit un seul chemin
visible : proposée, validée, en cours, à relire, sur staging. Elle **décide** aux deux portes de
P0 : valider une spec proposée, et dire « oui » ou « retour » sur une spec à relire. Plusieurs
demandes attendent dans une **file** et partent l'une après l'autre, sans qu'elle ait à revenir.

## Livrables

1. **Feature `specs`** : table `specs` (numéro, slug, titre, demande, critères, agent, état, ordre
   dans la file, branche, PR) ; états `proposed`, `validated`, `in_progress`, `to_review`,
   `on_staging`, `abandoned`. Le numéro suit ceux du dépôt ; il reste visible, jamais exigé.
2. **Décisions** : table `decisions` en ajout seul (spec, porte, réponse, commentaire, qui, d'où :
   console ou assistant, quand). Portes :
   - spec proposée : « oui » → validée ; « abandonner » ;
   - spec à relire : « oui » → Pono fusionne la PR dans `staging` (refusée par l'hébergeur si sa CI
     l'exige et n'est pas verte : la raison est gardée) → sur staging ; « retour » + texte →
     l'agent reprend la même branche, même PR → en cours ; « abandonner ».
     Seule la personne fait passer une spec sur staging.
3. **File** : une seule spec à la fois par projet, du départ à staging ; la suivante validée démarre quand la précédente est sur staging ou abandonnée (elle part ainsi d'un staging qui la contient) (à la fin d'un travail, à une validation, à un « oui ») : par événement, jamais par
   interrogation. La personne peut mettre une spec en tête.
4. **Lien avec les travaux** : un travail appartient à sa spec (branche `NNN-slug` de la spec) ; la
   consigne de l'agent contient le numéro, le titre, la demande et les critères. Commits poussés et
   PR ouverte → « à relire » ; rien poussé ou refusé → reste « en cours », avec le résultat visible.
   PR fusionnée ou fermée sur l'hébergeur (webhook) → « sur staging » ou « abandonnée ».
5. **Console** : section « Specs » de la fiche (lancer une demande, la file, les specs et leur état,
   ce qui attend ta décision) ; page d'une spec (demande, critères, travaux, PR, décisions, boutons
   des portes). Les travaux restent visibles comme avant. Fr et en.
6. **API** pour le connecteur (011) : proposer, lister, voir, décider, mettre en tête.

Hors de 009 : rédaction de la spec et des critères par l'agent (017), vérificateur (018),
déploiement de staging et santé (025), production (026).

## Grille UX

| Question de la personne            | Réponse à l'écran                                                               |
| ---------------------------------- | ------------------------------------------------------------------------------- |
| Qu'est-ce qui attend ma décision ? | Fiche : « À décider » en tête, une ligne par spec, avec le bouton de la porte   |
| Où en est ma demande ?             | Fiche : chaque spec avec son numéro, son titre et son état ; page de la spec    |
| Qu'a fait l'agent ?                | Page de la spec : la PR, les travaux, le résumé du dernier                      |
| Je ne suis pas d'accord            | « Retour » avec un texte : même branche, même PR                                |
| J'ai plusieurs idées               | Chaque demande entre dans la file ; « mettre en tête » pour en passer une avant |

## Critères (écrits avant l'exécution)

| #   | Critère                 | Réussi si                                                                                                                                     |
| --- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | États                   | Domaine : seules les transitions du chemin sont permises ; chaque porte refusée hors de son état                                              |
| C2  | Proposer et valider     | Vraie base : spec proposée sans travail ; « oui » → validée puis en cours (travail lancé sur sa branche) ; décision gardée avec sa source     |
| C3  | Lancer                  | « Lancer » depuis la fiche : spec validée d'office et partie ; numéro suivant ceux du dépôt                                                   |
| C4  | File                    | Deux specs validées : la seconde attend, puis part seule à la fin de la première ; « mettre en tête » change l'ordre ; aucune interrogation   |
| C5  | À relire, oui, retour   | Commits poussés → à relire ; « retour » → travail sur la même branche ; « oui » → PR fusionnée → sur staging ; fusion refusée → raison gardée |
| C6  | Webhook                 | PR fusionnée sur l'hébergeur → sur staging ; fermée sans fusion → abandonnée ; signature fausse refusée                                       |
| C7  | Décisions en ajout seul | Une décision ne peut être ni changée ni effacée ; journal sans secret                                                                         |
| C8  | Isolement et accès      | Un compte ne voit ni ne décide les specs d'un autre ; 401 sans session ; autre origine refusée                                                |
| C9  | Bout en bout réel       | Projet réel : demande → spec → travail réel → PR → « retour » → nouveau commit → « oui » → PR fusionnée dans staging sur GitHub               |
| C10 | Captures                | Fiche (file, à décider), page d'une spec à relire et sur staging ; ordinateur et téléphone ; sombre ; anglais                                 |
| C11 | CI verte                | Job `check` vert sur la PR                                                                                                                    |
