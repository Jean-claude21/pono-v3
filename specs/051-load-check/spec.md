# 051 — load-check

## Le validé relu

- Maquette « usine », étape Charge : « Beaucoup de visiteurs simulés sur la version de test, jamais sur la version en ligne. » Trois
  niveaux, et un bouton « Lancer un essai maintenant » : « Tu lis combien de visiteurs elle tient. »
- Vision : la charge se lance à la demande, sur la version de test.

## Constat

Rien ne dit si une application tient plus d'un visiteur. La personne le découvre en ligne.

## Choix

1. **Combien de visiteurs en même temps** : 5, puis 10, 25, 50, 100, quelques secondes chacun, une page par seconde et par visiteur.
   L'essai s'arrête au premier nombre qui n'est pas tenu.
2. **« Tenir »** : 1 % d'erreurs au plus et 95 pages sur 100 en moins de deux secondes. Le premier démarrage est ouvert à part, il ne
   compte pas.
3. **Seulement la version de test** que Pono a faite, seulement des lectures, seulement les pages qu'un visiteur sans compte atteint
   depuis l'accueil. La fonctionnalité ne reçoit jamais l'adresse en ligne.
4. **Le nombre voulu** se choisit : 10, 25, 50 ou 100. 25 au départ.
5. **Les niveaux** disent quand l'essai part seul, car il a besoin d'une version de test publiée, donc après le « oui » de la spec :
   - Coupée : seulement quand la personne le lance ;
   - Avertit : à chaque nouvelle version de test ;
   - Bloque : pareil, et Pono propose la correction quand le nombre voulu n'est pas tenu. Elle part ou attend selon l'autonomie
     du projet, comme toute proposition.
6. **Avant la mise en ligne**, un nombre voulu non tenu est un avertissement que la personne peut accepter, jamais un blocage.
7. **L'hébergeur qui refuse** (réponse 429) est dit à part : c'est la limite de son offre, pas le code. Aucune correction n'est proposée.
8. **Une limite pour tous** : un essai par projet, deux en tout en même temps.
9. **Où** : la carte « Contrôles » (Réglages), l'avant mise en ligne (Publier), et le chat.

## Hors de cette spec

Les pages derrière une connexion, l'envoi de formulaires, plus de 100 visiteurs. L'écran « Usine » (056).

## Grille UX

| Question de la personne            | Réponse                                                         |
| ---------------------------------- | --------------------------------------------------------------- |
| Mon application tient combien ?    | un nombre, en premier, sans jargon                              |
| Est-ce assez ?                     | comparé au nombre qu'elle a choisi                              |
| Est-ce que ça gêne mes visiteurs ? | non, dit sous le bouton : jamais la version en ligne            |
| Qu'est-ce qui a cassé ?            | une ligne par nombre de visiteurs : temps, erreurs, tenu ou non |
| Combien de temps ?                 | moins d'une minute, écrit pendant l'essai                       |

## Critères (réussi / échoué)

| #   | Critère                                                                                                          |
| --- | ---------------------------------------------------------------------------------------------------------------- |
| C1  | Un essai dit le plus grand nombre tenu ; il s'arrête au premier non tenu                                         |
| C2  | Seule l'adresse de la version de test est ouverte ; sans elle, l'essai est refusé et c'est dit                   |
| C3  | Pages du même site seulement, sans déconnexion ni fichier ; une page cassée n'est pas comptée                    |
| C4  | Coupée, Avertit, Bloque : l'essai part seul ou non à une nouvelle version de test ; correction proposée une fois |
| C5  | L'hébergeur qui limite est dit, sans correction proposée                                                         |
| C6  | Un seul essai par projet, deux en tout ; un redémarrage de Pono ne laisse rien « en cours »                      |
| C7  | La fin est montrée sans interroger la base en boucle                                                             |
| C8  | Avant la mise en ligne : avertissement si le nombre voulu n'est pas tenu, jamais un blocage                      |
| C9  | Un autre compte ne lit ni ne lance rien                                                                          |
| C10 | Console aux 4 tailles, clair et sombre, français et anglais, clavier ; même chose depuis le chat                 |
| C11 | Essai réel sur une vraie version de test                                                                         |
| C12 | Contrôles, tests, Impeccable, CI                                                                                 |
