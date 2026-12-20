# 019 — boucle Plan : le bilan de chaque spec

Branche `019-plan-loop`, tirée de `staging` le 2026-12-20. Feuille de route : P1.

## 1. Ce qui est déjà validé (relu avant d'écrire)

| Source             | Ce qui est validé                                                                                                        |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| B1 (17 décembre)   | La boucle Plan (feuille de route → spec → PR → feuille de route réajustée) est au cœur de la v3 : la méthode de l'auteur |
| B3                 | Une boucle ne fait que créer une spec dans le même tuyau ; elle ne valide jamais et ne met jamais en production          |
| B4                 | Niveau d'autonomie par boucle choisi par la personne : signaler, proposer, ou coder la spec qui attend le « oui »        |
| C6                 | Le bilan de chaque spec réajuste la feuille de route et écrit les décisions et les leçons dans le dépôt                  |
| C7                 | La spec et ses critères sont montrés avant le code, validés par la personne                                              |
| 014 (D-026)        | L'agent marque déjà la spec faite dans `plan.yaml` et écrit décisions et leçons dans ses commits                         |
| 015 (D-027), D-030 | La méthode est une donnée ; 017, 018 et 019 y ajoutent leur section                                                      |
| ROADMAP 019        | « bilan, plan réajusté, décisions et leçons, spec suivante proposée ; section « bilan » de la méthode »                  |
| Assistant d'abord  | Tout se lit et se décide depuis le chat ; la console est une autre porte                                                 |

## 2. Choix de cette spec

| Point               | Choix                                                                                                                                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Quand               | Quand une spec arrive sur `staging` (le « oui » de la personne, ou une PR fusionnée ailleurs)                                                                                                                |
| Qui écrit le bilan  | Une session séparée de l'agent de la personne, dans un dossier vide, sans outil : elle reçoit la spec, ses critères, l'avis du vérificateur et les fichiers du projet lus sur `staging`                      |
| Ce que dit le bilan | Les points de la méthode (`review.points`) : ce qui a été tenu, ce que le plan doit changer, la leçon à garder, la spec suivante                                                                             |
| Ce qu'il produit    | Un bilan gardé avec la spec ; et, si la méthode le demande (`review.next`), **la spec suivante proposée** (titre, demande, critères, tâches), qui porte aussi les changements du plan et les leçons à écrire |
| Autonomie (B4)      | `review.next` : `propose` (défaut : spec proposée, elle attend le « oui ») ou `signal` (bilan seul). « Coder » viendra avec les plages de travail (B5)                                                       |
| Jamais              | Le bilan ne valide rien, ne lance rien, ne change pas le dépôt lui-même : le plan change par la spec suivante, quand la personne dit oui                                                                     |

## 3. Grille UX (avant tout code d'interface)

| Écran                     | Qui, quand                    | Ce qu'il doit dire en 3 s                                    | Action principale              | États                                 |
| ------------------------- | ----------------------------- | ------------------------------------------------------------ | ------------------------------ | ------------------------------------- |
| Page de la spec (console) | la personne, après le « oui » | le bilan en quelques phrases, la spec suivante proposée      | ouvrir la spec suivante        | en cours, prêt, illisible, sans suite |
| Carte des specs du projet | la personne                   | la spec suivante proposée en tête, « proposée par le bilan » | la valider ou la changer       | —                                     |
| Chat, `project_status`    | l'assistant                   | « Bilan de 004 : … Spec suivante proposée : 005 « … » »      | montrer la spec (propose_spec) | bilan en cours, sans suite            |
| Chat, écran progress      | l'assistant                   | le bilan sous la spec passée sur staging                     | —                              | idem                                  |

## 4. Critères (écrits avant l'essai, chacun réussi / échoué)

| #   | Critère                                                                                                                                                                           |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Méthode : section `review` (`points` 1 à 6, `next` propose ou signal) lue, défauts dans les six méthodes de base, valeur fausse en une phrase                                     |
| C2  | Le passage sur `staging` lance le bilan (une session séparée, dossier vide, sans outil, fichiers du projet lus sur `staging`) ; jamais deux à la fois                             |
| C3  | Le bilan est lu (JSON), gardé avec la spec (RLS), journalisé sans texte ; illisible : dit, sans rien proposer                                                                     |
| C4  | `next: propose` : la spec suivante est proposée (état « proposée », source « bilan »), avec les changements du plan et les leçons dans sa demande ; `signal` : rien n'est proposé |
| C5  | Rien n'est validé ni lancé par le bilan ; la file reprend après lui                                                                                                               |
| C6  | Console : bilan sur la page de la spec, « proposée par le bilan » sur la spec suivante ; fr, en, bureau, téléphone                                                                |
| C7  | Chat : `project_status`, `list_specs` et l'écran disent le bilan et la spec suivante ; consigne de l'assistant                                                                    |
| C8  | Textes fr et en, aucun texte en dur ; confidentialité (le bilan est gardé)                                                                                                        |
| C9  | Essai réel : une spec passée sur staging dans un projet d'essai, bilan réel, spec suivante proposée puis validée depuis le chat                                                   |
| C10 | CI verte                                                                                                                                                                          |
