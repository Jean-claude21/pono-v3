# 041 — measures

## Le validé relu

- Modèle générique (12 décembre) : les mesures sont un **catalogue en données**, déclaré par chaque outil, MCP d'abord,
  sinon son API. Aucune liste écrite à la main dans les boucles.
- D-054 : chacun relie ses outils, en ligne ou auto-hébergés, et choisit par projet. PostHog et Umami arrivent ici.
- D-056 : Pono nomme ce qui est lu ; la clé n'entre jamais dans le sandbox.
- Règles Kete : pas de cookie de suivi sans consentement ; rien n'interroge une base en boucle ; heure pile au plus.
- La 042 écrit des boucles sur ces mesures ; la 043 des objectifs. Sans mesure réelle, elles seraient vides.

## Constat

- Pono sait si le site répond et ce qui casse. Il ne sait pas si quelqu'un vient, ni ce que les gens y font.

- Vérifié le 24 décembre sur un Umami auto-hébergé : pas de clé d'API sur cette version (404), connexion par identifiant et
  mot de passe ; `/stats` rend la période d'avant dans `comparison` ; les pages se lisent avec `type=path`.
- PostHog : `cookieless_mode: 'always'` ne pose rien, mais il faut l'activer aussi dans les réglages du projet, sinon les
  visites sont ignorées sans rien dire. Aucune clé PostHog disponible pour l'essai réel.

## Découpage

| Spec | Contenu                                                                                  |
| ---- | ---------------------------------------------------------------------------------------- |
| 041  | le catalogue, l'outil d'audience (Umami, PostHog), les mesures de Pono, l'écran, le chat |
| 041b | l'application dit ses propres chiffres (inscriptions, commandes…)                        |

## Choix

0. Umami se relie par une clé `umami_…` quand il en donne, sinon par identifiant et mot de passe, scellés de la même façon.
1. **Une mesure est une donnée** : clé, source, nom fr et en, unité (nombre, part, durée), sens du mieux (monte, descend).
   Ajouter une mesure ne change ni l'écran, ni le chat, ni plus tard les boucles.
2. **Nouvelle catégorie d'outil : audience.** Umami (en ligne ou auto-hébergé) et PostHog. Pono y crée un site par
   projet, ou reprend celui que la personne choisit.
3. **Le site en ligne seul** envoie des visites ; ni l'aperçu, ni la version de test : les essais ne sont pas des clients.
4. **Sans cookie ni empreinte.** Les deux outils sont réglés ainsi. La page de confidentialité de l'application le dit.
5. **Lecture quand quelqu'un regarde**, gardée une heure. Pas de tâche de fond dans cette spec.
6. Toujours deux périodes : les 7 derniers jours et les 7 d'avant, ou 30 et 30. Un chiffre seul ne dit rien.
7. Une source qui ne répond pas le dit, avec sa raison. Jamais un zéro à la place d'une absence.

## Mesures de départ

| Source   | Mesures                                                                                       |
| -------- | --------------------------------------------------------------------------------------------- |
| audience | visiteurs, pages vues, visites d'une seule page, durée, pages les plus vues                   |
| Pono     | pannes rencontrées en ligne, visiteurs touchés par une panne si l'outil le dit, specs livrées |

## Écrans

| Où                        | Quoi                                                                            |
| ------------------------- | ------------------------------------------------------------------------------- |
| Connexions → Outils       | relier Umami ou PostHog, clé essayée avant d'être gardée                        |
| Projet → Outils et skills | choisir l'outil d'audience du projet                                            |
| Projet → Publier          | « Fréquentation » : les mesures, la période d'avant, les pages ; ou quoi relier |

Chat : l'outil `measures`.

## Critères (réussi / échoué)

| #   | Critère                                                                                          |
| --- | ------------------------------------------------------------------------------------------------ |
| C1  | Relier Umami et PostHog : clé essayée, refus dit avec sa raison, clé scellée et jamais rendue    |
| C2  | Le site du projet est créé dans l'outil, ou repris ; un autre site du compte n'est jamais lu     |
| C3  | Le site en ligne envoie ses visites ; l'aperçu et la version de test n'en envoient aucune        |
| C4  | Aucun cookie ni stockage n'est posé par la mesure                                                |
| C5  | Les chiffres de Pono sont ceux de l'outil, sur les deux périodes                                 |
| C6  | Une source muette, vide ou refusée se dit ; jamais un faux zéro                                  |
| C7  | Ajouter une mesure au catalogue la montre partout sans toucher à l'écran ni au chat              |
| C8  | Rien ne lit l'outil quand personne ne regarde ; une lecture par heure au plus et par projet      |
| C9  | Copie et suppression du compte, confidentialité et traitement des données à jour                 |
| C10 | Console et chat, fr et en, bureau et téléphone ; clavier ; aucun débordement ; Impeccable        |
| C11 | Essai réel : une application mise en ligne, des visites réelles, les mêmes chiffres dans l'outil |
| C12 | Contrôles, tests et CI verts                                                                     |

## Hors de cette spec

- Alerter ou proposer une spec sur un chiffre (042, 043). Entonnoirs, enregistrements d'écran, tests A/B.
