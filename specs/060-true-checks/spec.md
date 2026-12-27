# 060 — true-checks

## Constat (27 décembre 2026, premier essai réel en ligne)

1. **Le vérificateur a cliqué à côté.** Le parcours disait `click: "M"` (une taille). Aucun bouton ne porte exactement ce nom ; Pono a pris
   le premier dont le nom contient « m » : le logo « Samira ». Quatre critères sur huit n'ont pas pu être jugés.
2. **Le site a été ouvert en anglais**, alors que la demande et les parcours étaient en français : « Ajouter au panier » n'y existe pas.
3. **La carte de la spec a écrit « Pono n'a pas pu le faire : », sans raison**, alors que la spec était lancée. Elle ne lit la raison que
   dans un refus de Pono, jamais dans une erreur de l'assistant, et ne relit pas l'état réel.
4. **Un « oui » attend le démarrage du sandbox** (une trentaine de secondes) avant de répondre.
5. **Un refus ne laisse aucune trace** : impossible de dire après coup ce que la carte a reçu.

## Choix

1. **Cliquer comme une personne** : le nom exact d'abord (bouton, lien, choix, case, texte), puis le mot entier, puis une partie du nom. Un
   texte de un ou deux caractères n'est jamais cherché dans un autre mot.
2. **Ouvrir le site dans la langue de la demande** (français ou anglais). Le fichier des parcours peut la dire (`lang`).
3. **Après un échec, la carte relit la spec.** Déjà lancée ou décidée : elle le dit et retire le bouton. Refusée : la raison. Assistant
   muet : la phrase à écrire dans le chat.
4. **Un « oui » répond en huit secondes au plus** ; la suite se fait derrière et l'état le montre.
5. **Un refus d'outil est écrit dans le journal du serveur** : l'outil et le code, jamais les valeurs.

## Critères (réussi / échoué)

| #   | Critère                                                                                                                       |
| --- | ----------------------------------------------------------------------------------------------------------------------------- |
| C1  | Sur une page qui a un logo « Samira » et un choix de taille « M », `click: "M"` choisit la taille                             |
| C2  | Un nom exact gagne sur un nom qui le contient ; un mot entier et une partie de nom marchent encore ; « M » seul absent échoue |
| C3  | Une demande en français ouvre le site en français, une demande en anglais en anglais ; `lang` du fichier l'emporte            |
| C4  | Carte : un « oui » réussi montre le nouvel état et n'offre plus le bouton                                                     |
| C5  | Carte : un second « oui » dit que c'est déjà décidé, sans parler d'échec                                                      |
| C6  | Carte : erreur ou silence de l'assistant : jamais de phrase vide ; la phrase à écrire est donnée                              |
| C7  | `decide` répond en huit secondes au plus quand le démarrage est long, et le travail démarre une seule fois                    |
| C8  | Un refus est journalisé avec l'outil et le code, sans valeur                                                                  |
| C9  | Le parcours d'achat de la boutique d'essai est rejoué en entier par le vrai navigateur                                        |
