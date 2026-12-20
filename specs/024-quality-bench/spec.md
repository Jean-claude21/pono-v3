# 024 — Banc de qualité

## 1. Ce qui est déjà validé (relu avant d'écrire)

- D-007 : « banc de qualité » retenu pour la v3.
- ROADMAP 024 : « applications de référence reconstruites et jugées à l'aveugle à chaque changement
  de skill ».
- P9 (rapport P9-P10) : la qualité se mesure à l'aveugle, sur une même demande, entre versions
  désignées par des lettres (6,5 → 8,3 quand la consigne de design est revenue). C'est la méthode à
  reprendre, automatisée.
- D-030 (018) : skills = données de `packages/skills` ; vérificateur séparé (autre session, dossier
  vide, sans outils, ne voit que critères et captures) ; « juger selon la demande, jamais reprocher ce
  qui a été demandé ».
- D-037 / D-038 : les applications partent du starter et de ses fonctionnalités prêtes.
- Mémoires : coûts visibles par l'administrateur seulement (minutes pour les personnes) ; aucun nom
  de fournisseur dans les textes de Pono ; tâches au plus horaires, la base dort.

## 2. Analyse de l'existant

- La 018 sait déjà : lancer une spec, laisser l'agent regarder son rendu, photographier les pages
  (bureau, téléphone) et faire juger les critères par une session séparée.
- Rien ne garde de mesure dans le temps : un changement de skill (ou de consigne, de starter) peut
  faire baisser la qualité sans que personne le voie. P9 a été fait à la main, une fois.
- Les skills changent par PR sur `packages/skills` : leur contenu donne une empreinte.

## 3. Choix

1. **Références = données** (`features/bench/references/*.yaml`, schéma vérifié) : nom, idée,
   demande, critères, pages à photographier. Trois au départ, une par mode : `vitrine` (Persuade :
   atelier, tarifs, horaires, contact), `comptes` (inscription et compte, fonctionnalités prêtes),
   `tableau` (Operate : suivi de commandes, liste filtrable).
2. **Un projet de banc par référence**, à l'administrateur (`bench-<id>`, départ « Application
   Pono »), créé au premier passage puis réutilisé. Chaque passage lance la demande comme une spec,
   construite par l'agent comme pour une personne (même consigne, mêmes skills, `look`).
3. **Juge à l'aveugle** : une session séparée, dans un dossier vide et sans outils, reçoit les
   captures de la version nouvelle et de la dernière gardée, sous les lettres A et B tirées au sort,
   et la demande. Il note chaque version de 0 à 10 sur quatre axes (design, clarté, fidélité à la
   demande, téléphone) et dit laquelle est meilleure. Sans version précédente, il note la seule.
   Pono remet les lettres à leur place après la réponse.
4. **Empreinte des skills** : SHA-256 du contenu de `packages/skills/catalog`. Un passage la garde.
   Au démarrage du serveur, si `PONO_BENCH=auto` et que l'empreinte diffère du dernier passage fini,
   un passage part (une requête au démarrage, aucune boucle). L'administrateur peut aussi le lancer.
5. **Résultat** : par référence, la note nouvelle, la précédente, l'écart, la préférée du juge et sa
   phrase ; « en baisse » quand la nouvelle perd 1 point ou plus, ou que le juge préfère l'ancienne.
   Les captures du dernier passage jugé de chaque référence sont gardées (pour la comparaison
   suivante) ; les plus anciennes sont effacées.
6. **Après le jugement**, la spec du banc est abandonnée (sa PR fermée) : le projet de banc reste au
   starter, chaque passage repart du même point.
7. **Administration** : une carte « Banc de qualité » : dernier passage (empreinte courte, date,
   état), une ligne par référence (notes, écart, préférée, phrase), bouton « Lancer le banc ».

## 4. Grille UX (Administration, Operate)

| Écran / moment   | Question de l'administrateur | Réponse                                                                |
| ---------------- | ---------------------------- | ---------------------------------------------------------------------- |
| Carte du banc    | La qualité a-t-elle baissé ? | « En baisse » en clair sur la ligne concernée, sinon note et écart     |
| Carte du banc    | Quand, sur quelles skills ?  | Date et empreinte courte du passage                                    |
| Passage en cours | Où en est-il ?               | Une ligne par référence : construction, jugement, jugé, échec (raison) |
| Lancer           | Est-ce que ça coûte ?        | Le bouton dit qu'il lance trois constructions de l'agent               |
| Téléphone        | Lisible ?                    | Une colonne, aucun débordement                                         |

## 5. Critères (chacun réussi / échoué)

| #   | Critère                                                                                                                                        |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Les références sont des données au schéma vérifié ; une référence fausse est refusée en une phrase                                             |
| C2  | Empreinte des skills stable, qui change quand une skill change ; démarrage automatique seulement avec `PONO_BENCH=auto` et une empreinte neuve |
| C3  | Un passage crée (ou reprend) le projet de banc de chaque référence et y lance la demande comme une spec                                        |
| C4  | Le juge est une session séparée sans outils ; les lettres A/B sont tirées au sort et remises à leur place ; réponse illisible → « illisible »  |
| C5  | Résultats gardés (notes, écart, préférée, phrase) ; « en baisse » calculé ; captures du dernier passage gardées, les anciennes effacées        |
| C6  | Après jugement, la spec du banc est abandonnée                                                                                                 |
| C7  | Administration : carte du banc, fr et en, bureau et téléphone, sans débordement ni texte en dur ; réservée à l'administrateur                  |
| C8  | Essai réel : un passage complet sur les trois références avec l'agent, puis un second après une modification de skill, jugé à l'aveugle        |
| C9  | CI verte                                                                                                                                       |

## 6. Hors de la 024

- Juger avec un autre modèle que l'agent (même limite que la 018).
- Lancer le banc depuis la CI de GitHub : elle n'a ni sandbox ni agent ; le démarrage du serveur
  après une mise en production joue ce rôle.
