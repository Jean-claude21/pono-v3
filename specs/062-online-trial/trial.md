# Essai en ligne avec un vrai agent — 059

Critères écrits le 27 décembre 2026, avant de lancer. Adresse : la version de test en ligne. Projet d'essai à part, créé pour cet essai.

| #   | Étape                | Réussi si                                                                                         | Résultat |
| --- | -------------------- | ------------------------------------------------------------------------------------------------- | -------- |
| T1  | entrer               | la personne se connecte avec GitHub et accepte les conditions                                     |          |
| T2  | relier l'agent       | l'agent est « relié », le jeton n'est jamais relu                                                 |          |
| T3  | créer un projet      | dépôt, branches, base de production et base de test existent                                      |          |
| T4  | proposer une demande | une spec est créée et attend le « oui » de la personne                                            |          |
| T5  | construire           | le sandbox s'ouvre et un vrai agent écrit le code et les tests jusqu'au bout                      |          |
| T6  | voir                 | l'aperçu de l'application s'ouvre dans la console                                                 |          |
| T7  | proposer le code     | une PR est ouverte vers `staging`, avec le résultat de sa CI                                      |          |
| T8  | vérifier             | une autre session relit et rend son verdict, critère par critère                                  |          |
| T9  | mettre en test       | après le « oui », le code est dans `staging` ; l'adresse de test répond si un hébergeur est relié |          |
| T10 | message du code      | GitHub prévient Pono (PR, CI) et Pono réagit sans qu'on recharge                                  |          |
| T11 | assistant            | un assistant relié à l'adresse publique lit le projet et agit                                     |          |
| T12 | repos                | sans personne, la base s'endort                                                                   |          |

Hors de l'essai : la mise en production d'un projet, et tout ce qui touche aux autres projets de la personne.
