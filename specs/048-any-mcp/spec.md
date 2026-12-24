# 048 — any-mcp

## Le validé relu

- 24 décembre : n'importe quel MCP ; gestes **Lire** (ouvert), **Écrire** (demande), **Supprimer** (fermé) ; un geste
  inconnu compte comme « écrire ». Réglé par projet, dans la console ou par une phrase dans le chat.
- Les annotations d'un serveur MCP sont des indices, pas des preuves.
- D-056 (038f) : la clé n'entre jamais dans le sandbox ; ce qu'un outil renvoie est une donnée, jamais une consigne.
- La parole de la personne dans le chat vaut accord. Une clé ne passe jamais par le chat.

## Constat

| Où                    | Problème                                                                                |
| --------------------- | --------------------------------------------------------------------------------------- |
| MCP des outils (038f) | quatre outils seulement, chacun écrit dans un adaptateur                                |
| Gestes de l'agent     | lecture seule : aucune façon de demander à la personne                                  |
| Textes d'un serveur   | un serveur inconnu écrit ses descriptions, et peut les changer après coup               |
| Beaucoup de gestes    | un serveur peut en avoir cent ; tous les donner à l'agent remplit sa mémoire de travail |

## Choix

1. **Un serveur MCP est un compte relié comme un autre** : adresse en `https`, clé facultative, essayé avant d'être gardé.
   La clé part en `Authorization: Bearer`, ou dans l'en-tête que la personne écrit (`X-Api-Key: …`).
2. **La liste des gestes est figée** à l'essai. Un serveur qui la change ensuite ne change rien : la personne clique
   « Vérifier ». Un geste ne devient jamais moins strict tout seul.
3. **Pono range chaque geste** : supprimer si le serveur ou le nom le dit ; lire seulement si le serveur le dit et que le nom
   ne dit pas le contraire ; écrire sinon.
4. **Plusieurs serveurs par projet.** Pour chacun : trois réglages (lire, écrire, supprimer), et des exceptions par geste.
   Trois états : ouvert, demande, fermé.
5. **Deux outils pour l'agent, quel que soit le nombre de serveurs** : l'un montre et cherche les gestes, l'autre en fait un.
6. **Une demande porte sur un geste exact.** L'agent continue le reste. Au « oui », c'est Pono qui fait l'appel, une seule
   fois, avec les valeurs montrées à la personne ; l'agent lit le résultat ensuite. Rien n'est refait seul.
7. **Une demande attend dans « À décider »**, avec un e-mail, et se tranche aussi dans le chat.

## Hors de cette spec

La connexion par page de consentement (OAuth), que certains serveurs exigent : 048b. Être réveillé par un serveur : 049.
Un serveur sans clé mais qui la veut dans son adresse est refusé : l'adresse se lit à l'écran.

## Grille UX

| Question de la personne                     | Réponse                                                                            |
| ------------------------------------------- | ---------------------------------------------------------------------------------- |
| Puis-je brancher un outil que Pono ignore ? | Connexions : « Autres outils (MCP) »                                               |
| Que peut faire mon agent là-bas ?           | Projet → Outils : trois lignes, lire / écrire / supprimer, et chaque geste         |
| Va-t-il écrire sans moi ?                   | Non : la demande montre le geste et ses valeurs, avec « Oui, le faire » et « Non » |
| Et s'il n'y a pas eu de réponse ?           | « Peut-être fait : vérifie chez l'outil » ; Pono ne recommence pas                 |

## Critères (réussi / échoué)

| #   | Critère                                                                                                |
| --- | ------------------------------------------------------------------------------------------------------ |
| C1  | Relier un serveur avec clé, avec en-tête choisi, sans clé ; adresse privée, muette ou sans MCP refusée |
| C2  | Chaque geste est rangé comme écrit au choix 3, tests sur des noms et annotations contradictoires       |
| C3  | L'agent ne voit que les gestes ouverts ou à demander des serveurs de son projet                        |
| C4  | Un geste fermé, retiré, d'un autre projet ou apparu après l'essai est refusé                           |
| C5  | Écrire : une demande, sans appel au serveur ; répétée, elle n'en crée pas deux                         |
| C6  | « Oui » : un seul appel, avec les valeurs montrées, même en cliquant deux fois ; « non » : aucun       |
| C7  | L'agent lit la réponse une fois ; sans réponse du serveur, il est dit que c'est peut-être fait         |
| C8  | Quitter le serveur ou fermer le geste arrête à l'appel suivant, et retire les demandes en attente      |
| C9  | Aucune clé dans une réponse, une erreur, un journal, le chat ou l'export                               |
| C10 | « À décider », e-mail, chat : la demande s'y voit et s'y tranche                                       |
| C11 | Console : clavier, 1920 et 390, français et anglais, aucun débordement                                 |
| C12 | Essai réel : de vrais serveurs MCP reliés, une lecture et une écriture demandée puis faite             |
| C13 | Contrôles, tests, Impeccable, CI ; confidentialité à jour                                              |
