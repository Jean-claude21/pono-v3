# 020 — page du projet : « Maintenant »

Branche `020-project-page`, tirée de `staging` le 2026-12-20. Feuille de route : P1.

## 1. Ce qui est déjà validé (relu avant d'écrire)

| Source                       | Ce qui est validé                                                                                                   |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| evolutions-v3 (16 décembre)  | « Page du projet : dans la console, aperçu en direct, fil des étapes et captures, bouton oui. Notre écran Lovable » |
| 013b (E8)                    | L'aperçu ne se met pas en cadre (cookies de l'hébergeur) : il s'ouvre dans un onglet                                |
| D-010, pono-v3-design-nettio | Design de Nettio, accent indigo ; on étend le monde existant, on n'en crée pas un autre                             |
| Garder l'existant            | Rien n'est retiré de la page du projet sans accord                                                                  |
| Assistant d'abord            | La console est une autre porte : les mêmes décisions que dans le chat                                               |
| 019 (constat ouvert)         | Le vérificateur ne voyait que les pages regardées par l'agent                                                       |

## 2. Analyse de l'existant (captures du 20 décembre, bureau et téléphone)

Ce qui se passe maintenant est éclaté sur trois pages. La page du projet n'a ni capture, ni fil, ni
« oui ». Pour voir le travail, il faut ouvrir la page du travail ; pour décider, la page de la spec :
deux clics et deux pages pour répondre à « où on en est, et qu'est-ce que je dois faire ? ».

| Persona                                  | Sa question                            | Aujourd'hui                              |
| ---------------------------------------- | -------------------------------------- | ---------------------------------------- |
| Gérante d'un commerce, sur son téléphone | « À quoi ça ressemble ? Je dis oui ? » | 2 pages, capture dans la page du travail |
| Développeur indépendant, sur ordinateur  | « Que fait l'agent en ce moment ? »    | fil seulement dans la page du travail    |
| Responsable d'une petite équipe          | « Qu'a dit le vérificateur ? »         | page de la spec                          |

## 3. Choix

| Point        | Choix                                                                                                                                      |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Où           | Une carte « Maintenant » en tête de la page du projet ; tout le reste de la page est gardé                                                 |
| Quand        | Seulement quand une spec attend la personne (valider, relire, bloquée) ou est en construction                                              |
| Contenu      | La spec, la dernière capture en grand (avec les précédentes en vignettes), l'avis du vérificateur, les décisions, le fil compact en direct |
| Aperçu       | Bouton « Ouvrir l'aperçu » (onglet), jamais un cadre                                                                                       |
| Ordre        | Capture → avis → décision → fil : ce que la personne lit en 3 s d'abord                                                                    |
| Fil          | Les mots et commandes de l'agent seulement, 4 lignes, une ligne par commande ; « Tout le fil » mène au travail                             |
| Vérificateur | Il capture aussi les pages HTML ajoutées ou changées par la PR (six pages au plus)                                                         |

## 4. Grille UX

| Écran                | Qui, quand                   | Ce qu'il dit en 3 s                              | Action principale                   | États                                                                                 |
| -------------------- | ---------------------------- | ------------------------------------------------ | ----------------------------------- | ------------------------------------------------------------------------------------- |
| Carte « Maintenant » | la personne, à chaque visite | quelle spec, où elle en est, à quoi ça ressemble | « Oui, sur staging » ou « Valider » | en cours (direct), à relire, à valider, bloquée, sans capture, aucune (carte absente) |

## 5. Critères (chacun réussi / échoué)

| #   | Critère                                                                                                           |
| --- | ----------------------------------------------------------------------------------------------------------------- |
| C1  | La carte montre la spec qui attend la personne, sinon celle en construction ; elle est absente sinon              |
| C2  | Dernière capture en grand, vignettes pour les précédentes, légende avec l'heure ; « sans capture » dit clairement |
| C3  | Le fil compact suit le travail en direct sans recharger la page                                                   |
| C4  | « Oui, sur staging », « Valider » et « Renvoyer à l'agent » marchent depuis la carte ; la page se met à jour      |
| C5  | « Ouvrir l'aperçu » ouvre l'aperçu dans un onglet                                                                 |
| C6  | Le vérificateur capture aussi les pages changées par la PR                                                        |
| C7  | Fr et en, bureau et téléphone, aucun débordement ; aucun texte en dur                                             |
| C8  | Rien n'est retiré de la page du projet ni des pages du travail et de la spec                                      |
| C9  | Essai réel : une spec suivie et décidée depuis la carte                                                           |
| C10 | CI verte                                                                                                          |
