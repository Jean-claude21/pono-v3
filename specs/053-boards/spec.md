# 053 — boards

## Le validé relu

- Maquette « usine » validée le 24 décembre : l'Accueil s'ouvre sur le tableau ; un seul tableau par projet, dans l'onglet
  Specs (« Tableau » / « Liste ») ; la vue « Tableau » du Plan le rejoint.
- Colonnes : Prévu, En cours, À toi, Livré, Effet. Un panneau à droite, les mêmes onglets pour chaque carte.
- L'existant reste : « À décider », « E-mails », les listes des specs et la page complète d'une spec ne perdent rien.
- Un écran ne montre jamais un réglage qui ne marche pas, ni une date inventée.

L'écran des usines prévu ici (ROADMAP) est découpé : 053 les tableaux ; 054 « Améliorer » et la Vue d'ensemble ; 055 les
skills à plusieurs fichiers ; « Usine » vient avec ses moteurs (049 à 052).

## Constat

| Où          | Problème                                                                                     |
| ----------- | -------------------------------------------------------------------------------------------- |
| Accueil     | dit ce qui attend la personne, pas ce qui se construit, ce qui est prévu ni ce qui est livré |
| Specs, Plan | deux façons de voir le même travail, et la page change pour lire une spec                    |
| En cours    | la personne ne peut rien dire à l'agent avant qu'il ait fini                                 |
| Prévu       | elle ne choisit pas quand une spec validée commence                                          |

## Choix

1. **Le tableau se calcule à la lecture** (`GET /v1/me/board`, `?project=`) : aucune colonne rangée à la main, aucun état en
   double. Rien n'interroge la base en boucle : il se relit à l'ouverture, au retour sur la page et après une réponse.
2. **À toi** = exactement ce que liste « À décider ». Les clés d'un projet font une carte.
3. **Prévu** : validée et en file (« Après la 024 »), ou datée. Le tableau d'un projet y ajoute les specs de son plan pas
   encore demandées, lues dans le dépôt ; le tableau global ne lit pas tous les dépôts.
4. **En cours** : la dernière étape dite par l'agent, sinon « Construit » ou « Vérifie ».
5. **Livré** : « En test », ou « En ligne » quand la version en ligne la contient. **Effet** : seulement un essai de but dont
   l'effet a été lu.
6. **Écrire à l'agent pendant qu'il travaille** : le message est gardé et part dès qu'il a fini son tour, avant toute relecture.
   La console dit « dès qu'il a fini », pas « tout de suite ».
7. **Choisir la date de départ** d'une spec prévue : à l'heure pile, par l'unique réveil du serveur. « Commencer maintenant »
   retire la date.
8. **Mettre en pause** = arrêter l'agent ; la spec passe dans « À toi », où elle reprend avec un mot.
9. **Code** : les fichiers de la pull request, lus chez GitHub quand on ouvre l'onglet ; un clic montre ce qui a changé.
10. **Reprendre la main** : les deux commandes pour ouvrir la branche chez soi. Ce que la personne y pousse passe avant ce que
    l'agent avait laissé de côté : c'est déjà la règle de la 010.
11. **Partout** : dans le chat, `queue` prend une date et `decide` transmet un mot à l'agent au travail.

## Hors de cette spec

Les cartes du tableau dans le chat, l'onglet « Améliorer », le dessin de l'usine. Les projets partagés gardent leur page.

## Grille UX

| Question de la personne                 | Réponse                                                       |
| --------------------------------------- | ------------------------------------------------------------- |
| Où en sont tous mes projets ?           | Accueil, une vue ; « Par projet » pour les comparer           |
| Qu'est-ce qu'on attend de moi ?         | la colonne « À toi » ; au téléphone, c'est la colonne ouverte |
| Puis-je répondre sans changer de page ? | oui, dans le panneau ; Échap le ferme et rend la place        |
| Que fait l'agent maintenant ?           | l'étape sur la carte ; le fil complet à un clic               |
| Et si la carte n'est pas une spec ?     | le panneau dit ce que c'est et mène là où ça se règle         |
| Rien nulle part ?                       | les premiers pas, comme avant                                 |

## Critères (réussi / échoué)

| #   | Critère                                                                                                       |
| --- | ------------------------------------------------------------------------------------------------------------- |
| C1  | Chaque spec est dans une seule colonne, la bonne, pour chaque état possible ; les abandonnées n'y sont pas    |
| C2  | « À toi » contient les mêmes attentes que « À décider », ni plus ni moins                                     |
| C3  | Un compte ne voit que ses projets ; `?project=` ne montre que celui-là ; un projet d'un autre : introuvable   |
| C4  | « En ligne » et « Effet » viennent de la version en ligne et des essais lus, jamais d'une supposition         |
| C5  | Un mot écrit pendant le travail part une fois, au tour suivant, avant la relecture ; un second s'y ajoute     |
| C6  | Une spec datée ne part pas avant son heure, ne bloque pas les autres, part une fois ; « maintenant » l'efface |
| C7  | Les fichiers et leurs lignes viennent de la pull request ; un compte étranger n'y accède pas                  |
| C8  | Panneau : décider, demander un changement, dater, pauser, écrire ; le tableau suit la réponse                 |
| C9  | Clavier : ouvrir, Échap, focus rendu à la carte ; « Voir les N autres » ; filtre par projet                   |
| C10 | 1920, 1366, 1024 et 390 sans débordement, clair et sombre, français et anglais                                |
| C11 | Plan → « Tableau » mène au tableau du projet ; les anciennes adresses marchent                                |
| C12 | Essai réel sur les vrais projets d'essai : tableau, panneau, fichiers d'une vraie pull request                |
| C13 | Contrôles, tests, Impeccable, CI                                                                              |
