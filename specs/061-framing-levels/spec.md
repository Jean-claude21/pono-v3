# 061 — framing-levels

## Constat (27 décembre 2026)

1. Une vraie boutique a été construite en **une seule spec** : jolie, mais personne ne voit les commandes. Le projet avait été créé depuis la
   console, sans méthode ni phases, et rien n'a proposé de le cadrer.
2. Pono ne demande jamais **à quoi doit servir la version 1**. Une démonstration et une boutique qui vend reçoivent la même feuille de route.
3. Un projet déjà créé ne peut plus recevoir de cadrage : la méthode ne s'écrit qu'à la création.

## Choix

1. **Une question d'abord** : « À quoi doit servir la version 1 ? », avec trois niveaux et un conseil (Lancement par défaut).

   | Niveau          | Clé      | Feuille de route                                  |
   | --------------- | -------- | ------------------------------------------------- |
   | Essai           | `trial`  | une phase, données de démonstration               |
   | Lancement       | `launch` | les phases de la méthode, jusqu'aux vrais clients |
   | Produit complet | `full`   | le lancement, puis les phases qui suivent         |

2. **Les niveaux sont des données de la méthode** (`levels`) : à quoi ça sert, ce qui est laissé de côté, les phases. Rien n'est écrit dans
   le code. Une méthode sans `levels` a un repli : première phase, toutes, toutes.
3. **Le niveau change l'étendue, jamais le soin** : design, sécurité et tests restent les mêmes. Il est séparé de l'autonomie.
4. **Pono conseille et ne bloque jamais.** « Vas-y » prend le niveau conseillé. Une spec proposée sans feuille de route est acceptée ;
   l'assistant reçoit une phrase à dire.
5. **Un projet déjà créé se cadre ensuite, ou monte de niveau** (`plan_project`) : les phases manquantes s'ajoutent à la fin du plan, sans toucher
   aux autres. Une réponse donnée remplace la section du brief qui porte son nom ; le reste du brief ne change pas.
6. **La console pose la même question** à la création. Le choix est gardé dans le brief ; les phases s'écrivent dans le chat, dans la langue
   de la personne.

## Critères (réussi / échoué)

| #   | Critère                                                                                                                   |
| --- | ------------------------------------------------------------------------------------------------------------------------- |
| C1  | Les six méthodes de base ont trois niveaux ; chacun dit à quoi il sert et ce qu'il laisse de côté                         |
| C2  | L'essai a une phase ; le lancement a les phases de la méthode ; le complet a celles du lancement, puis d'autres           |
| C3  | Une méthode sans `levels` reste valable ; un niveau mal écrit est dit en une phrase                                       |
| C4  | `frame_project` donne la question, les trois niveaux, le conseil, et dit de ne jamais bloquer                             |
| C5  | `start_project` avec un niveau écrit ses phases et le niveau dans le brief ; les phases dites par la personne l'emportent |
| C6  | Un projet sans feuille de route : `propose_spec` accepte la spec et dit une fois comment cadrer                           |
| C7  | `plan_project` cadre un projet existant : brief, méthode et phases écrits sur `staging`, commentaires et états gardés     |
| C8  | Monter d'Essai à Produit complet ajoute seulement les phases manquantes ; refaire la même demande n'écrit rien            |
| C9  | Un plan illisible n'est jamais écrasé : le refus le dit                                                                   |
| C10 | Console : la question est posée à la création, au clavier, en français et en anglais, sur ordinateur et téléphone         |
| C11 | Une autre personne ne peut pas cadrer le projet                                                                           |
