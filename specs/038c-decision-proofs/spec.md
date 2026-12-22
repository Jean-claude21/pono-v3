# 038c — decision-proofs

## Le validé relu

- Flux validé (22 décembre 2026) : relier → raconter → valider le plan → **voir → décider** → publier
  → améliorer. L'image d'abord. Une prochaine action par page (D-052).
- Le vérificateur donne un avis, la personne décide (018). Pono conseille, il ne bloque pas.
- 024e : les pages vues par le vérificateur servent d'« avant » à la spec suivante.
- Tout marche dans tous les assistants, avec un repli sans écran (011, 012).
- Règles : garder tout ce qui existe ; français et anglais ; clavier ; style inchangé (D-010).

## Constat

Le vérificateur regarde jusqu'à 48 images (pages sur ordinateur et téléphone, avant et après, étapes
des parcours). Il rend une phrase par critère. Ces images sont ensuite perdues : la personne lit
« Échoué : le prix manque » sans voir où. « Voir » ne montre que la dernière image de l'agent.

## Choix

1. **Le vérificateur cite les images qui prouvent chaque critère**, par leur numéro, quatre au plus.
   Une régression cite l'image d'avant et celle d'après.
2. **Pono ne garde que les images citées**, celles de la dernière vérification de la spec. Une nouvelle
   vérification les remplace, un abandon les efface, elles partent avec le projet et le compte.
3. **Une table à part** (`proofs`) : ces images ne se mêlent ni aux captures de l'agent, ni à
   l'image du projet, ni au résumé par e-mail.
4. **La source de l'image est une donnée** (page, appareil, avant ; parcours, étape, échec), pas une
   phrase anglaise : la console l'écrit dans la langue de la personne.
5. **Dans Vérifications**, chaque critère montre ses images en petit. Un critère échoué ouvre la
   dernière d'office ; un clic agrandit ou referme ; un lien l'ouvre en taille réelle.
6. **Sans image, la console le dit**, au lieu de laisser croire à une preuve. Un avis d'avant cette
   spec n'affiche rien de plus qu'avant.
7. **Dans le chat**, l'écran montre l'image des critères échoués ou incertains (trois au plus), et
   l'assistant sans écran reçoit celles des critères échoués (deux au plus).

## Grille UX (onglet Vérifications)

| Question de la personne          | Réponse à l'écran                                       |
| -------------------------------- | ------------------------------------------------------- |
| Qu'est-ce qui ne va pas ?        | l'état, la phrase, et l'image ouverte du critère échoué |
| Où est-ce, exactement ?          | la légende : page, appareil, ou parcours et étape       |
| Est-ce que c'était mieux avant ? | l'image « avant » à côté de celle d'après               |
| Est-ce vraiment vérifié ?        | l'image, ou « Aucune image ne le montre »               |
| Qu'est-ce que je fais ensuite ?  | la décision reste à droite (ou en bas sur téléphone)    |

## Critères (réussi / échoué)

| #   | Critère                                                                                   |
| --- | ----------------------------------------------------------------------------------------- |
| C1  | Le vérificateur reçoit des images numérotées et ses numéros sont lus ; un faux est ignoré |
| C2  | Seules les images citées sont gardées, avec leur source                                   |
| C3  | Une nouvelle vérification remplace les images ; un abandon les efface                     |
| C4  | Une image n'est lisible que par son compte ; sans session 401, autre compte 404           |
| C5  | La copie des données liste ces images ; l'effacement du compte les emporte                |
| C6  | Vérifications montre les images par critère ; l'image d'un critère échoué est ouverte     |
| C7  | Un critère sans image le dit ; un ancien avis s'affiche comme avant                       |
| C8  | Clavier ; aucun débordement à 1920, 1366, 1024 et 390 px, en français et en anglais       |
| C9  | Le chat montre l'image des critères échoués, avec et sans écran                           |
| C10 | L'image du projet et le résumé par e-mail restent ceux de l'agent                         |
| C11 | Un vrai vérificateur, sur un vrai projet, cite des images et la console les montre        |
| C12 | Contrôles, tests, Impeccable et CI au vert ; page de confidentialité à jour               |
