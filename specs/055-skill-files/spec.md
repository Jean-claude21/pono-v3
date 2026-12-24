# 055 — skill-files

## Le validé relu

- Maquette « usine » validée le 24 décembre : l'arborescence d'un skill à gauche, le fichier à droite, « Rendu » ou « Modifier » ;
  ajouter, renommer, supprimer un fichier, ajouter une image ; `SKILL.md` ne se supprime pas ; une barre « Enregistrer » quand
  quelque chose a changé.
- 038e : une skill de Pono se lit et se copie, ne se modifie pas ; une skill est privée à son compte ; lue avant d'être gardée.

## Constat

| Où            | Problème                                                                                     |
| ------------- | -------------------------------------------------------------------------------------------- |
| La page       | les fichiers l'un sous l'autre, en texte brut ; un guide de vingt pages ne se lit pas ainsi   |
| Modifier      | seul `SKILL.md` se modifie ; ses références, non                                             |
| Images        | laissées de côté à l'ajout : une skill de design perd ses exemples                           |

## Choix

1. **Un écran** : fichiers à gauche, rangés par dossier ; le fichier choisi à droite. Au téléphone, « Fichiers » ouvre la liste.
2. **Rendu** : titres, listes, tableaux, code, liens. Jamais de HTML exécuté. Un nom de fichier de la skill s'ouvre d'un clic.
3. **Modifier** : le texte exact du fichier. Rien n'est gardé avant « Enregistrer » ; « Annuler » rend tout. Quitter avec un
   changement non gardé demande d'abord.
4. **Ajouter** un fichier texte (avec son dossier) ou une image ; **renommer** ; **supprimer**. `SKILL.md` reste.
5. **Images** : PNG, JPEG, WebP, vérifiées par leur contenu et non par leur nom ; 1 Mo chacune, 4 Mo en tout. La console réduit une
   image trop grande. L'agent la reçoit comme un vrai fichier.
6. **Une skill de Pono** : même écran, en lecture ; « En faire ma version » copie tout et l'ouvre en modification.
7. **À propos** : à quoi elle sert, d'où elle vient, dans quels projets, la retirer. Rien de l'ancienne page n'est perdu.

## Hors de cette spec

Modifier une skill depuis le chat ; revenir à une ancienne version d'une skill.

## Grille UX

| Question de la personne             | Réponse                                                                |
| ----------------------------------- | ---------------------------------------------------------------------- |
| Que lit mon agent ?                 | le fichier rendu ; les autres dans la colonne                          |
| Comment je change une phrase ?      | « Modifier », écrire, « Enregistrer »                                  |
| Est-ce que c'est gardé ?            | l'état en haut : « Ta version » ou « Pas encore enregistré »           |
| Quand mon agent le verra ?          | dit dans la barre : à son prochain travail                             |
| J'ai supprimé par erreur ?          | « Annuler » rend tout tant que rien n'est enregistré                   |

## Critères (réussi / échoué)

| #   | Critère                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------ |
| C1  | Tous les fichiers d'une skill se voient par dossier et s'ouvrent ; un nom de fichier cité s'ouvre d'un clic        |
| C2  | Rendu juste (titres, listes, tableaux, code, liens) et sans danger : HTML et liens piégés restent du texte         |
| C3  | Modifier, ajouter, renommer, supprimer n'importe quel fichier, enregistrer : relu tel quel ; annuler rend tout     |
| C4  | `SKILL.md` ne se supprime ni ne se renomme ; deux fichiers du même nom, un chemin qui sort : refusés avec la raison |
| C5  | Une vraie image se garde, s'affiche et arrive à l'agent octet pour octet ; une fausse est refusée                  |
| C6  | Trop lourd : refusé, avec la raison ; une grande image est réduite avant l'envoi                                   |
| C7  | Une skill de Pono ne se modifie pas ; sa copie contient tous ses fichiers et s'ouvre en modification               |
| C8  | Quitter avec un changement non gardé demande d'abord                                                               |
| C9  | Un autre compte ne lit ni ne change rien                                                                           |
| C10 | Clavier ; 1920, 1366, 1024 et 390 sans débordement, clair et sombre, français et anglais                           |
| C11 | Essai réel : une skill d'un vrai dépôt, avec ses images, ajoutée puis modifiée                                     |
| C12 | Confidentialité à jour ; contrôles, tests, Impeccable, CI                                                          |
