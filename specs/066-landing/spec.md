# 066 — landing

## Le validé relu

- L'auteur a demandé, le 29 décembre 2026, de refaire la page d'accueil publique et de passer la v3 en production (034).
- Design : celui de la console, déjà validé. Pas de nouvelle direction.
- Textes : que des faits. Français et anglais, choix de langue en haut, pages légales au pied, le nom mène à l'accueil.

## Constat

La v3 n'a pas de page publique : un visiteur arrive sur la connexion. Les conditions d'utilisation disent encore que la console ne
propose que la connexion, ce qui est faux depuis longtemps.

## Grille

| Visiteur                               | Question                             | Réponse de la page                                                      |
| -------------------------------------- | ------------------------------------ | ----------------------------------------------------------------------- |
| Une personne qui a une idée            | Qu'est-ce que ça m'apporte ?         | La promesse, puis trois étapes sans mot technique                       |
| Quelqu'un qui construit pour un client | Est-ce que je peux m'y fier ?        | Une vérification réelle : le défaut trouvé, la correction, ce qui reste |
| Un développeur                         | Avec quoi ça marche, et si je pars ? | Les outils reliés, le code sur son GitHub, le départ                    |
| Tous                                   | Est-ce ouvert, et combien ?          | L'accès réel du serveur, et le fait qu'aucun paiement n'existe          |

## Choix

1. `/` montre la page à un visiteur, la console à une personne connectée.
2. La preuve vient d'un essai de Pono par ses auteurs, et la page le dit. Aucun témoignage, aucun chiffre de clients.
3. Le bouton suit la porte du serveur : fermée, on demande un accès ; ouverte, on commence avec GitHub.
4. La page ne promet pas que Pono fait monter un chiffre : elle dit ce qu'une boucle fait.
5. Aucun tarif : le paiement n'existe pas (032).
6. Les conditions disent l'accès réel ; leur version change, chacun les accepte de nouveau.

## Critères (réussi / échoué)

| #   | Critère                                                                                |
| --- | -------------------------------------------------------------------------------------- |
| L1  | Un visiteur voit la page sur `/` ; une personne connectée voit sa console, comme avant |
| L2  | Français et anglais, changement en haut, choix gardé                                   |
| L3  | Porte fermée : « Demander un accès » ; porte ouverte : « Commencer avec GitHub »       |
| L4  | Chaque affirmation correspond au code ou à un essai réel                               |
| L5  | Ordinateur et téléphone, clair et sombre, sans débordement ; tout s'atteint au clavier |
| L6  | Les quatre pages légales sont au pied, l'adresse de contact aussi                      |
| L7  | Les conditions ne disent plus rien de faux, et sont demandées de nouveau               |
| L8  | `pnpm check` et suite complète verts                                                   |
