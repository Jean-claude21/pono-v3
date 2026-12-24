# 054 — improve-tab

## Le validé relu

- Maquette « usine » validée le 24 décembre : un onglet « Améliorer » (buts, boucles, chiffres), entre Publier et Outils ; la Vue
  d'ensemble en cinq étapes (Idée, Plan, Construction, En test, En ligne), avec « En ce moment ».
- L'existant reste : chaque réglage d'un but, d'une boucle et des chiffres garde sa place, même s'il demande un clic de plus.
- « But », jamais « objectif » : un seul mot, celui de la maquette et du tableau.

## Constat

| Où             | Problème                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------------ |
| Publier        | mélange deux moments : mettre en ligne, puis faire progresser ce qui est en ligne ; la page est longue |
| But            | un formulaire caché derrière un bouton ; l'histoire des essais est un tableau sans dates               |
| Vue d'ensemble | s'arrête à « En test », même quand l'application est en ligne ; montre « Ton agent » au repos          |

## Choix

1. **Un onglet « Améliorer »** : à gauche le but et son histoire, puis « Se donner un but » ; à droite les boucles et les chiffres suivis.
2. **L'histoire d'un but** : tu le fixes, chaque essai avec sa date et le chiffre qui a suivi, puis ce qu'il attend ou pourquoi il
   s'est arrêté. Les dates sont celles de la base.
3. **La phrase se remplit** : « Je veux que le chiffre … atteigne … sur … jours, en … essais au plus, d'ici le … ». La date est
   proposée (le temps de tous les essais, 30 jours au moins) et se change. Jusqu'où va Pono et la consigne : dans « Plus de réglages ».
4. **« Viser plus haut »** reprend le même chiffre et les mêmes réglages ; **« Ranger »** met le but terminé avec les autres.
5. **Une boucle** montre sa phrase et son état ; un clic montre sa dernière lecture et ses gestes. Une boucle à regarder est ouverte.
6. **Chiffres suivis** : la liste courte ; « Tout le détail » ouvre les tableaux, les pages lues et la demande d'un chiffre de plus.
7. **Pas en ligne** : l'onglet dit pourquoi il est vide et mène à Publier.
8. **Vue d'ensemble** : cinq étapes, dites depuis l'état réel. « En ce moment » n'apparaît que si l'agent travaille.
9. **Les adresses déjà envoyées** (e-mails, chat) mènent au nouvel endroit.

## Hors de cette spec

L'onglet « Usine » (056), les skills à plusieurs fichiers (055), les cartes dans le chat.

## Grille UX

| Question de la personne             | Réponse                                                |
| ----------------------------------- | ------------------------------------------------------ |
| Est-ce que ça progresse ?           | départ, aujourd'hui, but et essais, en haut            |
| Qu'est-ce que Pono a déjà essayé ?  | l'histoire, essai par essai, avec un lien vers la spec |
| Qu'est-ce qu'il attend ?            | la dernière ligne de l'histoire                        |
| Comment je recommence ?             | « Viser plus haut », la phrase est déjà remplie        |
| Mon application est-elle en ligne ? | la cinquième étape, avec la date de sa version         |
| Pourquoi c'est vide ?               | une phrase et le bouton qui mène à la suite            |

## Critères (réussi / échoué)

| #   | Critère                                                                                                  |
| --- | -------------------------------------------------------------------------------------------------------- |
| C1  | Buts, boucles et chiffres sont dans « Améliorer » et plus dans Publier ; rien d'autre n'a quitté Publier |
| C2  | Chaque geste d'avant marche encore : fixer, changer les arrêts, arrêter, voir, retirer ; boucles aussi   |
| C3  | L'histoire donne les vraies dates et les vrais chiffres ; un effet pas encore lu est dit                 |
| C4  | La phrase crée un but avec la date proposée ; une cible impossible est refusée avec sa raison            |
| C5  | « Viser plus haut » remplit la phrase ; « Ranger » met le but avec les terminés                          |
| C6  | Anciennes adresses : `?tab=publish#goals`, `#loops`, `#measures` mènent au bon endroit                   |
| C7  | Un projet pas en ligne voit pourquoi, et le chemin                                                       |
| C8  | Les cinq étapes disent la vérité pour : idée seule, au travail, à décider, au repos, en ligne            |
| C9  | 1920, 1366, 1024 et 390 sans débordement, clair et sombre, français et anglais, clavier                  |
| C10 | Essai réel sur un projet en ligne                                                                        |
| C11 | Contrôles, tests, Impeccable, CI                                                                         |
