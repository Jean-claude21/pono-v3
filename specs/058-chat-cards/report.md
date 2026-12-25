# Rapport

Essai du 25 décembre 2026 : la vraie API locale, les cartes affichées dans un cadre fermé par un petit hôte écrit pour l'essai, qui parle
le protocole des cartes (MCP Apps).

| #   | Résultat | Preuve                                                                                                              |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------- |
| C1  | réussi   | mêmes données que le tableau (`boardOf`) ; `board.webp` ; tests `cards` et `connector`                              |
| C2  | réussi   | vrai serveur MCP : double clic sur « Oui, une fois », un seul appel, « Fait » ; « Non » : « Refusé » ; `yes-*.webp` |
| C3  | réussi   | demande longue sans « oui » ; seconde carte ouverte sur une demande déjà tranchée : elle le dit                     |
| C4  | réussi   | atteint : but réel ; en cours et aucun : `goal-*.webp` ; terminé sans l'être : test des données et textes           |
| C5  | réussi   | phrase écrite dans le chat ; hôte qui refuse ou se tait : phrase donnée                                             |
| C6  | réussi   | `project_status` avec `spec`                                                                                        |
| C7  | réussi   | aucune requête vers l'extérieur ; du HTML écrit par l'agent reste du texte                                          |
| C8  | réussi   | tests des textes                                                                                                    |
| C9  | réussi   | une autre personne reçoit une liste vide                                                                            |
| C10 | réussi   | 720 et 340 px, clair et sombre, français et anglais, sans débordement ; bouton au clavier                           |

## Trouvé par l'essai, pas par les tests

- Les trois cartes restaient vides dans un navigateur : le nom `top` y est réservé. Corrigé, avec un test.
- Un serveur fermé depuis la demande : la carte dit « Pas fait ».

## Pas prouvé

Les cartes dans ChatGPT et claude.ai eux-mêmes : il leur faut une adresse publique, et le tunnel de développement a atteint sa limite.
