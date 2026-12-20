# 014 — les fichiers du plan : lus par Pono, écrits par PR

Date : 2026-12-20. Dépend de : 005, 008, 011. Phase P1 (méthode). Reprend de la v2 la spec 115
(plan dans `.pono/plan.yaml`, brief, contrôles du plan) et la règle validée le 2026-12-10 : le plan
vit dans le dépôt, Pono le lit, chaque changement passe par une PR.

## Ce que chacun gagne

- **La personne** demande dans son chat « où en est mon projet ? » et reçoit la phase en cours
  (« phase 2 sur 4 »), les prochaines specs, les dernières décisions. Elle change son plan en le
  demandant, comme n'importe quel changement : une spec, une PR, son « oui ».
- **L'agent** trouve en arrivant le brief, le plan, les décisions et les leçons du projet, et a pour
  consigne de les tenir à jour dans la même PR que son code.
- **Tout assistant** lit les mêmes fichiers (`AGENTS.md` à la racine) : rien n'est propre à Claude.

## Grille UX (le chat est l'écran de cette spec)

| Question de la personne       | Réponse aujourd'hui             | Réponse après la 014                                                   |
| ----------------------------- | ------------------------------- | ---------------------------------------------------------------------- |
| « Où en est mon projet ? »    | la liste des specs              | phase n sur m, son titre, prochaines specs, dernières décisions        |
| « Qu'avait-on décidé ? »      | rien                            | les décisions de `DECISIONS.md`, en entier si elle le demande          |
| « Ajoute une phase paiement » | une spec sans lien avec le plan | une spec dont la PR change `plan.yaml` ; l'agent tient le plan à jour  |
| « Mon plan est-il correct ? » | rien                            | Pono dit chaque problème du plan, en clair, dans la PR et dans le chat |

## Ce qui ne change pas

Un plan mal écrit ne bloque rien : Pono signale, l'agent ou la personne corrige (principe validé :
Pono donne la méthode et les écarts, il ne bloque jamais). Les fichiers sont lus sur la copie Git de
Pono, à la demande, jamais sur minuterie ; rien n'est gardé en base.

## Critères (écrits avant l'exécution)

| #   | Critère             | Réussi si                                                                                                                                          |
| --- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Fichiers de départ  | Un projet créé reçoit aussi `DECISIONS.md`, `LEARNINGS.md` et `AGENTS.md` (méthode pour tout agent), en plus de `README.md`, `brief.md`, plan      |
| C2  | Format du plan      | `.pono/plan.yaml` version 1 a un schéma (phases : id, titre, sortie ; specs : id, nom, état) ; Pono-v3 lit son propre plan sans problème           |
| C3  | Contrôles           | YAML illisible (avec la ligne), champ manquant, état inconnu, identifiant deux fois : chaque problème est dit en une phrase                        |
| C4  | Phase n sur m       | La phase en cours est la première non finie ; « toutes les phases sont finies » quand tout est `done` ou `abandoned`                               |
| C5  | Lecture             | Pono lit les cinq fichiers sur `staging` (sinon `main`) de sa copie ; un fichier absent est dit absent, sans erreur                                |
| C6  | Chat : état         | `project_status` donne la phase en cours, les prochaines specs du plan et les trois dernières décisions                                            |
| C7  | Chat : fichiers     | Un outil `project_files` rend le brief, le plan (avec ses contrôles), les décisions, les leçons et `AGENTS.md`, ou un seul d'entre eux             |
| C8  | Consigne de l'agent | L'agent reçoit : lire ces fichiers avant de coder ; dans sa PR, mettre la spec dans le plan, une décision par choix qui compte, les leçons utiles  |
| C9  | Contrôle à la PR    | Quand une PR change le plan, son texte dit « plan lisible, phase n sur m » ou la liste des problèmes ; la PR part quand même                       |
| C10 | Essai réel          | Projet réel créé, une spec lancée : la PR contient le code et la mise à jour du plan et des décisions ; `project_status` et `project_files` justes |
| C11 | CI                  | Job `check` vert sur la PR                                                                                                                         |

Hors champ : les écrans de la feuille de route (016), le bilan qui réajuste le plan et propose la
spec suivante (019), le cadrage qui écrit le premier plan (015).
