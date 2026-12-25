# 051 — rapport

## Ce qui change

Tu choisis combien de visiteurs ton application doit tenir en même temps, et tu lances un essai. En moins d'une minute, Pono dit
combien elle en tient, avec une ligne par nombre essayé. Il n'ouvre que la version de test. L'essai peut aussi partir seul à chaque
nouvelle version de test, et proposer la correction.

## Critères

| #   | Résultat | Preuve                                                                                                                      |
| --- | -------- | --------------------------------------------------------------------------------------------------------------------------- |
| C1  | réussi   | tests : tient 25 sur un site qui en accepte 30, s'arrête à 50, 100 n'est jamais essayé                                      |
| C2  | réussi   | tests : une seule adresse ouverte, celle de test ; sans elle, refus dit dans la console et le chat                          |
| C3  | réussi   | tests : autre site, déconnexion, fichiers et page cassée écartés                                                            |
| C4  | réussi   | tests : coupée, avertit, bloque ; une seule correction tant que la première est ouverte ; elle suit le niveau du projet     |
| C5  | réussi   | tests : refus de l'hébergeur (429) compté à part, rien n'est proposé                                                        |
| C6  | réussi   | tests : double clic, deux essais en tout, redémarrage                                                                       |
| C7  | réussi   | essai réel : 47 secondes, quatre appels de la page en tout, le résultat arrive seul                                         |
| C8  | réussi   | tests ; console : « tient 10, tu en veux 50 » avec « Je mets en ligne quand même » (`proofs/publish.webp`, résultat simulé) |
| C9  | réussi   | tests : autre compte 404, autre site 403, RLS                                                                               |
| C10 | réussi   | 1920, 1366, 1024 et 390 sans débordement, clair et sombre, français et anglais, clavier gardé ; chat                        |
| C11 | réussi   | vraie version de test chez son hébergeur : 100 visiteurs, 1 299 pages, 0 erreur, 95 pages sur 100 en moins de 0,4 s         |
| C12 | réussi   | types, règles, textes, format, Impeccable, tests ; la CI juge la pull request                                               |

## Pas prouvé

- L'essai qui part seul après une vraie publication de la version de test : prouvé par les tests des deux côtés (la publication
  prévient, l'essai part), pas d'un bout à l'autre chez l'hébergeur.
- Un vrai site qui ne tient pas : celui de l'essai est presque vide. Les résultats bas viennent des tests et d'une ligne simulée.
- Les visiteurs partent tous du serveur de Pono : une limite par adresse chez l'hébergeur peut arriver plus tôt qu'avec de vrais
  visiteurs. C'est le cas dit à part (429).
