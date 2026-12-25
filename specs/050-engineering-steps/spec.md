# 050 — engineering-steps

## Le validé relu

- Maquette « usine » : cinq contrôles après la construction (Tests, Rendu, Sécurité, Relecteur, Charge), chacun « Coupée », « Avertit »
  ou « Bloque ». « Bloque » : en échec, l'agent corrige avant de continuer.
- Quatre modèles : Essai rapide, Site vitrine, Application avec comptes, Application critique. Une étape changée : « Réglage à toi ».
- Toujours actifs : le coffre, la sauvegarde avant une mise en ligne, le retour arrière, le « oui » avant la mise en ligne.

## Constat

| Contrôle | Aujourd'hui                                                             |
| -------- | ----------------------------------------------------------------------- |
| Tests    | la CI du projet ; rouge, l'agent corrige ; rien à régler                |
| Rendu    | le vérificateur juge les critères ; un échec est montré, jamais corrigé |
| Sécurité | rien, sauf les secrets et les fichiers de CI refusés à la livraison     |

## Choix

1. **Une étape est une donnée** : un fichier dit son nom, comment elle tourne et ce que lit la session qui juge. Les modèles aussi.
   Le relecteur (052) et la charge (051) s'ajouteront par le même chemin ; ils n'apparaissent pas avant d'exister.
2. **Le réglage vit dans Pono**, pas dans le dépôt : l'agent y écrit et pourrait couper ses propres contrôles. Une méthode peut
   encore couper le rendu, comme avant.
3. **Tests** : « Bloque » garde le contrôle d'aujourd'hui. « Avertit » fait tourner les tests à part, sans rien arrêter. « Coupée » ne
   les lance plus. Dans les trois cas le code doit se construire. Pono réécrit pour cela son propre fichier de contrôles ; un dépôt
   importé avec sa CI la garde, et seule la correction par l'agent se règle.
4. **Rendu** : « Bloque » renvoie à l'agent les critères en échec, avec leur raison. « Incertain » n'est pas un échec.
5. **Sécurité** : une session séparée lit les changements de la PR et la liste des dépendances connues comme dangereuses, calculée
   par le gestionnaire de paquets, pas par l'agent. Elle répond par une liste de problèmes, graves ou à savoir. Seul un problème
   grave est un échec.
6. **Un seul retour à l'agent** : les échecs des étapes qui bloquent partent ensemble, sur la même branche, puis tout est rejugé.
   Autant de fois que la méthode le permet (deux par défaut). Ensuite la spec attend la personne, avec ce qui reste en échec.
7. **La personne garde la main** : « Bloque » arrête l'agent, jamais elle. Elle peut dire oui, demander un changement, abandonner.
8. **Une étape qui n'a pas pu tourner** le dit ; elle n'est ni réussie ni échouée.
9. **Les projets existants ne changent pas** : tests « Bloque », rendu « Avertit », sécurité « Coupée ». Un nouveau projet prend le
   modèle de sa méthode, sinon « Application avec comptes ».
10. **Où** : carte « Contrôles » dans les Réglages du projet, jusqu'à l'écran « Usine » (056) qui la reprendra ; résultats dans
    l'onglet « Contrôles » de la spec ; tout se règle et se lit aussi dans le chat.

## Hors de cette spec

La charge (051), le relecteur (052) et le modèle « Application critique », qui sans eux ne différerait en rien ; le dessin de l'usine et le niveau « Met en test sans demander » (056).

## Grille UX

| Question de la personne                | Réponse                                                   |
| -------------------------------------- | --------------------------------------------------------- |
| Qu'est-ce qui est contrôlé ?           | une ligne par étape, avec son niveau                      |
| Lequel choisir ?                       | un modèle nommé par usage, avec une phrase                |
| Que change « Avertit » ou « Bloque » ? | la conséquence est écrite sous chaque choix               |
| Est-ce que ça me bloque, moi ?         | non, c'est dit dans la carte                              |
| Qu'est-ce qui a été trouvé ?           | la spec le montre, le plus grave d'abord, avec le fichier |
| Pourquoi l'agent a recommencé ?        | l'historique de la spec dit quelles étapes ont échoué     |

## Critères (réussi / échoué)

| #   | Critère                                                                                                    |
| --- | ---------------------------------------------------------------------------------------------------------- |
| C1  | Un projet existant se comporte comme avant, sans rien régler                                               |
| C2  | Un modèle règle toutes les étapes ; une étape changée donne « Réglage à toi »                              |
| C3  | Tests : les trois niveaux changent vraiment ce qui tourne sur le dépôt ; une CI importée n'est pas touchée |
| C4  | Rendu « Bloque » : un critère en échec renvoie l'agent, avec la raison ; « Avertit » non                   |
| C5  | Sécurité : les changements et les dépendances sont lus ; un problème grave est montré avec son fichier     |
| C6  | Les échecs de plusieurs étapes partent ensemble ; après le dernier essai permis, la personne décide        |
| C7  | Pendant les contrôles et après un échec, la personne peut toujours répondre                                |
| C8  | Une étape impossible ou illisible est dite, sans relancer l'agent ni rester en cours                       |
| C9  | L'agent ne peut pas changer ces réglages ; un autre compte non plus                                        |
| C10 | Console aux 4 tailles, clair et sombre, français et anglais, clavier ; même chose depuis le chat           |
| C11 | Essai réel : fichier de contrôles réécrit et exécuté par GitHub ; une vraie session de sécurité            |
| C12 | Contrôles, tests, Impeccable, CI                                                                           |
