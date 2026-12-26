# 059 — online-staging

## Le validé relu

- L'auteur a demandé la version de test en ligne (26 décembre 2026). La production (v2) ne bouge pas : la bascule reste la 034.
- Règles : base de staging à part, 0,25 CU, `/health` sans base, secrets hors du dépôt, aucune adresse secrète dans les textes.

## Constat

La v3 n'a jamais quitté l'ordinateur de l'auteur. Un agent dans un sandbox ne peut pas y revenir, un assistant en ligne non plus. Une
bonne partie des essais avec un vrai agent attend donc une adresse publique.

## Choix

1. **Une image, un seul port ouvert.** La console répond au public ; l'API reste à l'intérieur, derrière elle.
2. **Les migrations passent avant le démarrage**, avec le compte propriétaire. Le serveur travaille avec un autre compte, qui obéit aux
   règles d'isolation. Une migration en échec empêche le démarrage : l'ancienne version reste en ligne.
3. **Si l'un des deux processus tombe, l'image s'arrête** et l'hébergeur la relance. Jamais une console sans API.
4. **La porte est fermée aux inconnus.** `PONO_SIGN_IN_LOGINS` nomme les comptes admis, avec les administrateurs. Vide : tout le monde,
   comme aujourd'hui. Un compte refusé ne crée rien et lit pourquoi.
5. **Une version de test ne se trouve pas dans un moteur de recherche** : `PONO_STAGE=staging` ajoute l'en-tête `noindex`.
6. **La connexion locale n'existe pas en ligne** : elle est déjà ignorée en mode production.

## Hors de cette spec

La production, les données de la v2, le paiement.

## Critères (réussi / échoué)

| #   | Critère                                                                                                   |
| --- | --------------------------------------------------------------------------------------------------------- |
| C1  | l'image se construit et démarre sur une base vide : migrations appliquées, `/health` répond               |
| C2  | le compte du serveur ne contourne pas l'isolation des comptes ; le propriétaire ne sert qu'aux migrations |
| C3  | si l'API ou la console s'arrête, l'image s'arrête                                                         |
| C4  | un compte absent de la liste est refusé, rien n'est créé, la page le dit en français et en anglais        |
| C5  | un compte de la liste, un administrateur, ou tout le monde si la liste est vide : la connexion marche     |
| C6  | l'adresse publique répond en https, avec `noindex` ; la connexion locale est absente                      |
| C7  | l'auteur se connecte avec GitHub sur l'adresse publique                                                   |
| C8  | un agent réel construit une spec dans un sandbox, depuis l'adresse publique, jusqu'à la version de test   |
| C9  | un assistant relié à l'adresse publique lit et agit                                                       |
| C10 | la base dort : aucune requête quand personne ne se sert de Pono, hors heure pile                          |
