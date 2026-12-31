# 073 — Rapport

| N°  | Verdict   | Preuve                                                                                                                                        |
| --- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | réussi    | Essai au navigateur : quand, quoi, avec quel outil ; rien n'est suivi avant « Garder cette consigne »                                         |
| C2  | réussi    | La consigne gardée dit « Attend que tu relies l'outil », avec le bouton pour le relier ; `instructions.test.ts` : elle démarre une fois relié |
| C3  | réussi    | Une question au plus, avec ses réponses ; aucune quand la phrase suffit                                                                       |
| C4  | réussi    | Pause, reprise, correction et retrait, au navigateur et par les tests                                                                         |
| C5  | réussi    | « Rends tout ça mieux, comme tu sens. » : Pono dit ce qui manque, et n'invente rien                                                           |
| C6  | réussi    | Pono demande toujours ce qu'il peut lire, même si l'agent l'oublie ; `servers.test.ts` : aucun geste d'écriture, un seul serveur              |
| C7  | réussi    | `instructions.test.ts` : la consigne sur un chiffre écrit une boucle, la pause l'arrête                                                       |
| C8  | réussi    | `instructions.test.ts` : la règle est donnée au travail suivant, et disparaît à la pause                                                      |
| C9  | réussi    | Abonnement refusé, en vrai : la phrase est gardée avec sa raison ; une session morte est relancée une fois, seule                             |
| C10 | réussi    | Les textes lus sont donnés comme des données ; une réponse hors du format prévu est ignorée                                                   |
| C11 | réussi    | `features/connector/instructions.test.ts`                                                                                                     |
| C12 | réussi    | Essai au clavier, 390 et 1440, français et anglais ; aucun débordement, aucune erreur ; le réglage détaillé des boucles reste                 |
| C13 | en partie | Quatre phrases lues par un vrai agent dans un vrai sandbox, depuis l'instance locale ; à refaire sur la version de test                       |

**Trouvé et corrigé pendant les essais**

1. « Suis mes mails et propose une correction » était refusée : l'agent croyait que Pono ne savait que lire. La consigne de lecture dit
   maintenant ce que Pono peut faire ensuite.
2. L'agent oubliait de demander quels messages lire. Pono pose lui-même cette question.
3. « Dis-le-moi » gardait « proposer une correction ». Le niveau est lu dans la phrase.
4. Une session morte laissait la phrase en attente jusqu'au lendemain. Elle est relancée une fois.
5. Au téléphone, l'état écrasait la phrase dans la liste.
