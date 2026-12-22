# 038b — guided-flow

## Le validé relu

- Flux validé par l'auteur (22 décembre 2026) : relier → raconter → valider le plan → voir → décider
  → publier → améliorer. Une prochaine action par page, l'image d'abord, « oui » et « changer » sans
  défiler, les branches et les PR dans les détails, l'accueil groupé par projet.
- Maquette validée le même jour : `pono-strategie/v3/maquette-flux/index.html`, avec quatre
  corrections : demander un changement depuis la vue d'ensemble, « Décision suivante », l'accueil par
  priorité, les clés en langage clair.
- Le style de Pono ne change pas (D-010) : `pono.css` reste intact, les ajouts vont dans
  `pono-shell.css`. Seuls la structure et le rangement changent.
- Règles : garder tout ce qui existe ; français et anglais ; clavier ; toute la largeur sur grand
  écran ; onglets partout où des éléments se classent.

## Constat (mesuré sur un écran de 1920 × 950, essai-j2)

| Page           | Largeur utilisée | Hauteur du contenu |
| -------------- | ---------------- | ------------------ |
| Projet         | 620 px sur 1675  | 7983 px            |
| Spec           | 620 px           | 3291 px            |
| Agents         | 620 px           | 2862 px            |
| Administration | 620 px           | 2821 px            |
| Accueil        | 620 px           | 1873 px            |

## Découpage

La maquette montre aussi des écrans dont le moteur n'existe pas encore. Un onglet n'apparaît que le
jour où il sert : aucun bouton vide dans le produit.

| Spec                 | Contenu                                                                 |
| -------------------- | ----------------------------------------------------------------------- |
| **038b** (celle-ci)  | parcours, onglets, pleine largeur, accueil, décision, décision suivante |
| 038c decision-proofs | les images du vérificateur gardées et montrées critère par critère      |
| 038d connected-tools | Connexions → Outils, choix par projet, outils auto-hébergés             |
| 038e skills          | menu Skills, activation par projet, ajout                               |
| 025, 026             | onglet Publier : version de test, version en ligne, retour arrière      |

## Choix

1. **Le contenu prend toute la largeur** ; seule la longueur des lignes de texte est limitée.
2. **Une barre d'onglets sous le titre**, la même partout. Chaque onglet a son adresse (`?tab=`), et
   sa vue quand il en a (`&view=`) : retour, rechargement et lien partagé la retrouvent.
3. **Les anciennes adresses marchent** : `#secrets`, `#photos`, `/roadmap` et `/agents` mènent au bon
   endroit, car elles sont écrites dans des chats et des e-mails.
4. **Rien n'est perdu en changeant d'onglet** : un texte commencé reste dans son champ, et la demande
   de changement est la même dans la vue d'ensemble et dans Specs.
5. **La décision se prend sur la page de la spec** ; la vue d'ensemble y mène. Elle garde le direct de
   l'agent pendant qu'il travaille.
6. **Si une vérification échoue, « Changer… » passe devant « Oui, je garde »** ; « oui » reste permis :
   Pono conseille, il ne bloque pas.
7. **Décision suivante** : d'abord dans le même projet, puis les clés manquantes, puis la plus
   ancienne. Elle n'est proposée que si la réponse a vraiment été prise ; un « oui » suivi d'un
   conflit montre le conflit.
8. **À l'accueil, « À régler d'abord »** : clés manquantes et specs arrêtées, car quelque chose ne
   marche pas. « Ensuite » : ce qui est à relire ou à valider. Les clés d'un projet font une ligne.
9. **Une clé connue porte un nom clair**, son nom technique à côté. Une clé inconnue garde son nom.
10. « Sur staging » devient « En test » dans la console et le chat de la personne.

## Grille UX

| Page           | Onglets                                                                     |
| -------------- | --------------------------------------------------------------------------- |
| Accueil        | À décider · E-mails ; première visite : relier, relier, raconter            |
| Projet         | Vue d'ensemble · Plan · Specs · Outils · Réglages                           |
| Spec à relire  | Voir · Vérifications · Demande · Compte rendu · Détails ; décision à droite |
| Spec à valider | Ce qui sera construit · Détails ; décision à droite                         |
| Travail        | Fil · Compte rendu · Consigne ; état et actions à droite                    |
| Connexions     | Assistants · Agents                                                         |
| Administration | Santé · Qualité · Coûts et minutes · Comptes                                |

| Question de la personne          | Réponse à l'écran                                 |
| -------------------------------- | ------------------------------------------------- |
| Que dois-je faire maintenant ?   | Accueil, puis « À toi de décider » dans le projet |
| Est-ce que ça marche ?           | Spec, Voir puis Vérifications                     |
| Et après ma réponse ?            | « Décision suivante », et combien il en reste     |
| Comment demander autre chose ?   | Vue d'ensemble, « Demander un changement »        |
| Où donner une clé, une photo ?   | Projet, Outils                                    |
| Où régler l'autonomie, effacer ? | Projet, Réglages                                  |

## Critères (réussi / échoué)

| #   | Critère                                                                                      |
| --- | -------------------------------------------------------------------------------------------- |
| C1  | À 1920 px, chaque page connectée occupe toute la largeur du panneau                          |
| C2  | Aucun onglet d'essai-j2 ne dépasse deux écrans de haut, sauf une liste qui grandit           |
| C3  | Toutes les cartes d'avant sont encore là, chacune à un seul endroit                          |
| C4  | Recharger, revenir en arrière et ouvrir l'adresse d'un onglet rendent le même onglet         |
| C5  | `#secrets`, `#photos`, `/roadmap?view=board` et `/agents` mènent au bon endroit              |
| C6  | Un texte commencé est encore là après un passage par un autre onglet                         |
| C7  | Les onglets se parcourent au clavier, l'onglet courant est annoncé                           |
| C8  | Aucun débordement horizontal à 1920, 1366, 1024 et 390 px, en français et en anglais         |
| C9  | Un projet en création ou en échec montre toujours son état, ses étapes et l'effacement       |
| C10 | « Oui » et « Changer… » sont visibles sans défiler à 1366 × 720 et sur téléphone             |
| C11 | Après une réponse prise, « Décision suivante » ouvre la bonne décision ; un refus l'explique |
| C12 | L'accueil sépare « À régler d'abord » et « Ensuite », avec l'image de chaque projet          |
| C13 | L'image d'un projet n'est lisible que par son compte                                         |
| C14 | Un compte sans projet voit les trois premières étapes avec leur état réel                    |
| C15 | Contrôles, tests, Impeccable et CI au vert                                                   |
