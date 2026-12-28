# 064 · Essai d'OpenCode avec le modèle inclus

Critères écrits le 2026-12-28, avant l'essai. Un sandbox à part, jetable, avec un plafond de dépense ; aucun projet existant n'est touché.

| #   | Critère                                                                                       | Résultat                                                                                                                                                                             |
| --- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| O1  | le sandbox démarre avec OpenCode prêt, sans compte, sans connexion et sans clé de la personne | réussi : prêt en quelques secondes, version 1.19.5                                                                                                                                   |
| O2  | une première demande reçoit une réponse du modèle inclus                                      | réussi : première réponse en 4 s                                                                                                                                                     |
| O3  | OpenCode construit un petit carnet d'idées (page, ajout, refus du vide, FR/EN) avec ses tests | réussi : 165 s, un commit, 326 lignes, 7 tests                                                                                                                                       |
| O4  | les tests passent et la page marche quand je les relance moi-même, sans croire l'agent        | réussi : ses 7 tests passent ; vérifié à part dans un navigateur : ajout, ordre, vide et 281 caractères refusés, HTML affiché comme du texte, rechargement, clavier, anglais, 390 px |
| O5  | OpenCode répond au protocole ACP, celui par lequel Pono pilote ses agents                     | réussi : `opencode acp`, version 1, reprise de session ; **il ne demande rien par défaut**, le réglage `permission: ask` le fait demander avant une commande                         |
| O6  | la durée et la consommation réelles sont mesurées                                             | réussi : 33 appels au modèle, 358 731 jetons lus et 10 432 écrits, essais compris                                                                                                    |
| O7  | un plafond atteint arrête l'agent, avec une erreur que Pono peut lire                         | réussi : arrêt immédiat, « budget exhausted » (402) en direct ; par ACP, erreur -32603 dont seul le texte dit la cause                                                               |
| O8  | le sandbox d'essai est supprimé à la fin                                                      | réussi : supprimé                                                                                                                                                                    |

## Ce que l'essai ne dit pas

- Une seule petite application, partie de zéro : ni le socle de Pono, ni une vraie base, ni une longue spec.
- Le modèle inclus n'est pas nommé par l'hôte et peut changer.
