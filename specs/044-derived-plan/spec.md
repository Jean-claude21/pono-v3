# 044 — derived-plan

## Le validé relu

- Décision du 12 décembre (généricité, point 5) : les blocs du Plan du projet sont **déduits des outils réellement utilisés**
  et de leurs usages, boucles comprises. Dans la v2, six étapes fixes : un projet sans base, ou avec un outil d'une autre
  nature, s'affichait mal.
- Restent fixes, exprès : les deux portes (« oui » vers le test, puis « mets en production »).
- Parcours validé : des onglets, la pleine largeur, le même style. Un schéma est un vrai schéma : boîtes et flèches nommées.
- Outils : chacun ses comptes ; un outil porte son vrai logo.
- Ne pas confondre : l'onglet « Plan » est la feuille de route. Ici, c'est « Schéma » : de quoi l'application est faite.

## Constat

La réponse à « qu'est-ce qui fait tourner mon application ? » est éparpillée : l'hébergeur dans Outils, les bases dans
« Le projet possède », les services dans Clés, le domaine et les boucles dans Publier. Rien ne dit ce qui sert vraiment et ce
qui est seulement choisi.

## Choix

1. **Un schéma en boucle**, quatre boîtes et quatre flèches : Construire → « ton oui » → Version de test → « tu publies » →
   En ligne → « chiffres et erreurs » → Surveiller → « une spec proposée » → Construire.
2. **Chaque bloc vient d'un fait** déjà connu de Pono, jamais d'une liste :
   - Construire : les agents qui ont travaillé, le dépôt, les contrôles.
   - Test et En ligne : le site, la base, le domaine, les outils choisis, les services appelés avec une clé.
   - Surveiller : Pono, les outils d'erreurs et d'audience, chaque boucle, l'objectif en cours, avec ce qu'ils lisent.
3. **Servir ou attendre** : un outil choisi après la dernière mise en ligne ne sert pas encore. Il est montré « Pas encore en
   service », avec ce qu'il faut faire.
4. **Un problème se voit là où il est** : clé refusée, boucle dont l'outil a été retiré.
5. **Rien d'inventé** : une boîte vide dit pourquoi et mène au bon endroit. Aucun outil manquant n'est réclamé.
6. Chaque bloc mène à l'endroit où il se règle, ou à sa page chez l'outil.
7. Lecture seule de ce que Pono sait : aucun appel à un service, aucun réveil, aucune donnée nouvelle.
8. **Dans le chat** : le même contenu, en texte.

## Écran

Projet → Outils → « Schéma », deuxième vue.

| Personne              | Question                                 | Réponse de l'écran                                     |
| --------------------- | ---------------------------------------- | ------------------------------------------------------ |
| Fondatrice            | « De quoi mon site est-il fait ? »       | la boîte « En ligne » : site, base, domaine, services  |
| Personne neuve        | « Que se passe-t-il quand je dis oui ? » | la flèche « ton oui » mène à la version de test        |
| Personne qui paie     | « Chez qui, à quel nom ? »               | chaque bloc dit le compte, ou « chez Pono »            |
| Personne qui s'étonne | « J'ai relié l'outil, rien n'arrive »    | « Pas encore en service » : remettre en ligne          |
| Développeur invité    | « Qui surveille quoi ? »                 | chaque boucle dit ce qu'elle lit                       |
| Personne au téléphone | « Je lis la même chose ? »               | les mêmes boîtes, l'une sous l'autre, flèches vers bas |

## Critères (réussi / échoué)

| #   | Critère                                                                                                 |
| --- | ------------------------------------------------------------------------------------------------------- |
| M1  | Un projet neuf, un projet en test et un projet en ligne donnent chacun le schéma de leurs faits         |
| M2  | Un outil ou un service nouveau apparaît sans changer le code du schéma                                  |
| M3  | Choisi mais pas encore en service : dit, et la mise en ligne suivante le change                         |
| M4  | Problème d'un compte, boucle sans sa source : montrés sur le bon bloc                                   |
| M5  | Boucles et objectif : ce qu'ils lisent, leur niveau ou leur pause ; un objectif fini n'y est plus       |
| M6  | Aucun appel à un service extérieur ; aucune valeur de clé ; le projet d'une autre personne n'est pas lu |
| M7  | Le chat dit la même chose, fr et en                                                                     |
| M8  | Console : bureau et téléphone, clavier, aucun débordement, vrais logos, Impeccable                      |
| M9  | Essai réel : le schéma d'un vrai projet en ligne correspond à ce qui existe chez les services           |
| M10 | Contrôles, tests et CI verts                                                                            |

## Hors de cette spec

- Déplacer ou dessiner des blocs à la main. Régler un outil depuis le schéma : chaque bloc mène à son réglage.
- Les services appelés sans clé, ou dont la clé n'a pas d'adresse connue : Pono ne les voit pas, et le dit dans le rapport.
