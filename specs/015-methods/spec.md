# 015 — les méthodes : cadrer une idée avec une méthode écrite en données

Date : 2026-12-20. Dépend de : 005, 011, 014. Phase P1 (méthode). Reprend le cadrage validé en v2
(129 : une idée, cinq questions au plus, une fiche) et la décision du 2026-12-20 (option B) : une
méthode est une **donnée avec un schéma**, jamais du code en dur ni un script exécuté par Pono.

## La décision en une image

| Couche                  | Forme                                   | Qui l'écrit                                                   |
| ----------------------- | --------------------------------------- | ------------------------------------------------------------- |
| La méthode (le quoi)    | fichier YAML vérifié par un schéma      | Pono (méthodes de base) ; la personne (ses méthodes) ; par PR |
| Le moteur (le comment)  | code de Pono, testé                     | Pono                                                          |
| Les contrôles du projet | scripts du dépôt, lancés par CI/sandbox | le projet (CI posée en 013d)                                  |

Une méthode version 1 contient : `id`, `label`, `when` (quand elle convient), `questions` (cinq au
plus), `phases` (le workflow : titre, sortie, premières specs) et `requirements` (exigences en plus
pour l'agent). Les champs inconnus sont gardés : 017, 018 et 019 y ajouteront leurs sections.

Une méthode ne fait qu'**ajouter** : elle ne contient aucune garde de Pono, donc aucune ne peut être
retirée (CI, secrets, « oui » avant staging restent dans Pono).

## Ce que chacun gagne

- **La personne** dit son idée ; son assistant choisit la méthode qui convient, ne pose que les
  questions ouvertes, montre la fiche et les phases ; sur son accord le projet naît avec sa fiche,
  son plan et sa méthode. Un développeur écrit sa propre méthode depuis son chat et la réutilise.
- **L'agent** trouve `brief.md` rempli, un plan en phases et `.pono/method.yaml` avec ses exigences.
- **Tout assistant** passe par les mêmes outils (`frame_project`, `save_method`, `start_project`).

## Grille UX (le chat est l'écran de cette spec)

| Moment                             | Avant la 015               | Après la 015                                                                    |
| ---------------------------------- | -------------------------- | ------------------------------------------------------------------------------- |
| « Je veux un site pour mon… »      | projet créé sur une phrase | méthode reconnue, cinq questions au plus en un message, aucune si l'idée suffit |
| « Est-ce qu'il a compris ? »       | rien à relire              | fiche en cinq lignes et phases, avant toute création                            |
| « Vas-y »                          | —                          | dépôt avec fiche, plan en phases et méthode ; « phase 1 sur n »                 |
| « Je travaille toujours comme ça » | impossible                 | « enregistre ma méthode » : gardée, vérifiée, proposée aux projets suivants     |
| « Ma méthode a une erreur ? »      | —                          | chaque problème dit en une phrase, rien n'est gardé tant qu'elle est fausse     |
| « Change la méthode de ce projet » | —                          | une spec, une PR sur `.pono/method.yaml`, contrôlée dans le texte de la PR      |

## Critères (écrits avant l'exécution)

| #   | Critère             | Réussi si                                                                                                                                             |
| --- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Schéma              | `MethodFile` version 1 dans `@pono/contracts` ; contrôles en une phrase (YAML illisible avec la ligne, plus de cinq questions, champ manquant)        |
| C2  | Méthodes de base    | Six méthodes en fichiers YAML (vitrine, rendez-vous, boutique, application à comptes, outil interne, autre), toutes sans problème                     |
| C3  | Aucun type en dur   | Aucune question ni phase dans le code : le moteur ne lit que les fichiers et la bibliothèque                                                          |
| C4  | Cadrage             | `frame_project` sans méthode liste celles de base et celles de la personne ; avec une méthode, ses questions, ses phases, la marche à suivre          |
| C5  | Méthode personnelle | `save_method` vérifie, garde dans la bibliothèque de la personne, remplace la sienne au même id ; refuse un id de base ; invisible aux autres comptes |
| C6  | Création            | `start_project` avec `method`, `brief`, `phases` : `brief.md` rempli (sans section vide), plan en phases (`todo`), `.pono/method.yaml` copié          |
| C7  | Sans méthode        | `start_project` avec nom et idée marche comme avant (fiche courte, plan vide, pas de méthode)                                                         |
| C8  | Reprise             | Une création reprise après une panne écrit les mêmes fichiers (cadrage gardé avec le projet)                                                          |
| C9  | Agent               | La consigne dit de suivre les exigences de `.pono/method.yaml` et de marquer `done` une spec déjà prévue au lieu de la doubler                        |
| C10 | PR                  | Une PR qui change `.pono/method.yaml` dit « méthode lisible » ou ses problèmes, sans bloquer ; `project_files` rend la méthode                        |
| C11 | Essai réel          | Idée cadrée par `frame_project`, méthode personnelle enregistrée, projet réel créé avec elle : fiche, plan et méthode justes dans le dépôt            |
| C12 | Confidentialité     | La page de confidentialité dit que la fiche et les méthodes personnelles sont gardées (fr, en)                                                        |
| C13 | CI                  | Job `check` vert sur la PR                                                                                                                            |

Hors champ : éditer ses méthodes dans la console (plus tard) ; les sections spec, qualité et bilan
de la méthode (017, 018, 019) ; l'écran de la feuille de route (016).
