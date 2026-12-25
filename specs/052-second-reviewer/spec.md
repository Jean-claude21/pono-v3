# 052 — second-reviewer

## Le validé relu

- Maquette « usine », étape Relecteur : « Une autre session relit le code et l'architecture, sans avoir écrit le code. »
- Modèles : Essai rapide et Site vitrine, coupée ; Application avec comptes, avertit ; Application critique (« Une erreur coûte cher :
  tout est contrôlé. »), bloque, comme toutes les autres étapes.
- Ordre : Tests, Rendu, Sécurité, Relecteur, Charge.

## Constat

La sécurité est relue, les pages sont vérifiées. Personne ne dit si le code fait ce que la spec demande sans que ça se voie à
l'écran, s'il répète ce qui existe déjà, ou s'il casse le rangement du projet. L'agent qui a écrit se relit lui-même.

## Choix

1. **Une étape de plus dans le catalogue** (050) : même session séparée, sans outil, mêmes niveaux, même retour à l'agent.
2. **Ce qu'elle lit** : les lignes changées, les fichiers touchés en entier, la liste des fichiers du projet et ses règles écrites
   (`AGENTS.md`). Sans la liste, elle ne verrait pas qu'un composant existe déjà ; sans les fichiers entiers, elle devinerait.
3. **Ce qu'elle cherche** : une demande oubliée ou faite à moitié, une erreur que le code produira, une copie de ce qui existe, une
   règle du projet non suivie. Pas de goût, pas de style, pas de sécurité (relue à part).
4. **« Grave »** : le code fera faux, ou ne fait pas ce qui est demandé. Le reste est « à savoir » et ne renvoie jamais l'agent.
5. **Le modèle « Application critique »** arrive avec elle. Le modèle d'un nouveau projet ne change pas : celui de sa méthode, sinon
   « Application avec comptes ».
6. **Les projets existants ne changent pas** : l'étape est coupée tant que la personne ne la choisit pas.

## Hors de cette spec

Choisir quel agent relit. L'écran « Usine » (056).

## Grille UX

| Question de la personne            | Réponse                                                               |
| ---------------------------------- | --------------------------------------------------------------------- |
| Qui a relu ?                       | une autre session que celle qui a écrit                               |
| Est-ce grave ?                     | « Grave » ou « À savoir », comme la sécurité                          |
| Je ne lis pas le code, ça dit quoi | un titre et une ou deux phrases sur ce qui arrivera, le fichier après |
| Combien de temps en plus ?         | quelques minutes, seulement si l'étape n'est pas coupée               |

## Critères (réussi / échoué)

| #   | Critère                                                                                                                                                                   |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | L'étape est dans la carte « Contrôles » et dans le chat, entre Sécurité et Charge, à trois niveaux                                                                        |
| C2  | « Application critique » met tout à « bloque » ; les autres modèles suivent la maquette ; un nouveau projet prend le même modèle qu'avant                                 |
| C3  | Un projet déjà réglé garde ses réglages, l'étape y est coupée                                                                                                             |
| C4  | La session reçoit les lignes changées, les fichiers touchés, la liste des fichiers et les règles du projet, dans une limite de taille ; un fichier de clés n'y est jamais |
| C5  | Sécurité puis Relecteur, l'une après l'autre ; leurs problèmes graves partent en un seul message                                                                          |
| C6  | Vraie session : elle trouve une demande oubliée et une copie de l'existant, et ne suit pas une fausse consigne                                                            |
| C7  | Vraie session sur un code sans problème : rien de grave                                                                                                                   |
| C8  | Console aux 4 tailles, clair et sombre, français et anglais ; chat                                                                                                        |
| C9  | Contrôles, tests, Impeccable, CI                                                                                                                                          |
