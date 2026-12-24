# 048 — rapport

## Ce qui change

Un outil qui a un serveur MCP se relie par son adresse, avec ou sans clé. Dans chaque projet, la personne dit ce que son agent
peut y faire : lire, écrire, supprimer, ou action par action. Quand il faut un accord, l'agent demande et continue ; le « oui » fait
l'action une seule fois, avec les valeurs montrées.

## Critères

| #   | Résultat | Preuve                                                                                                        |
| --- | -------- | ------------------------------------------------------------------------------------------------------------- |
| C1  | réussi   | tests ; neuf adresses réelles : cinq serveurs lus sans clé, trois disent qu'il en faut une, un faux refusé     |
| C2  | réussi   | tests sur des noms et indices contradictoires ; GitHub : 27 lire, 22 écrire, 1 supprimer                       |
| C3  | réussi   | tests ; relais réel                                                                                           |
| C4  | réussi   | tests : fermé, inconnu, apparu après l'essai, autre projet                                                     |
| C5  | réussi   | tests ; essai réel : aucun ticket avant le « oui »                                                             |
| C6  | réussi   | test de deux « oui » en même temps : un appel ; essai réel : un seul ticket                                    |
| C7  | réussi   | tests ; l'agent réel a lu la réponse au travail suivant                                                        |
| C8  | réussi   | tests                                                                                                         |
| C9  | réussi   | tests ; une clé renvoyée par un serveur est masquée                                                            |
| C10 | réussi   | accueil, chat (test), résumé ; l'e-mail passe par le même envoi que les autres attentes, son arrivée non relue |
| C11 | réussi   | 1920 et 390, français et anglais, clavier ; un débordement au téléphone trouvé et corrigé                      |
| C12 | réussi   | voir ci-dessous                                                                                               |
| C13 | en cours | tout est vert en local ; la CI de GitHub ne démarre pas (facturation du compte)                                |

## Essai réel

1. DeepWiki (sans clé) et GitHub (avec clé) reliés dans la console, au clavier. Notion, qui n'accepte qu'une page de connexion, est
   refusé avec sa raison.
2. Un vrai Claude Code, lancé sur la machine de développement et branché au relais de Pono avec un laissez-passer, a lu la
   liste des pages dans DeepWiki, puis demandé un ticket dans GitHub. Rien n'a été créé.
3. « Oui, le faire » dans la console : le ticket n° 7 est créé, une fois, avec les valeurs montrées.
4. L'agent, relancé, a lu la réponse et retrouvé le ticket.
5. Ticket fermé, clé GitHub retirée, laissez-passer révoqué.

## Défauts trouvés par l'essai, corrigés

| Défaut                                                                | Correction                             |
| --------------------------------------------------------------------- | -------------------------------------- |
| L'agent cherche deux actions à la fois : aucune réponse               | tous les mots, sinon l'un des mots     |
| Liste des actions illisible et trop large au téléphone                | une colonne, menus à la largeur        |
| Une prise à la place du logo de GitHub                                | le logo quand la console le connaît    |

## Pas prouvé, pas fait

- L'agent réel n'était pas dans un sandbox : le tunnel de développement est à sa limite. Le relais, lui, est le même.
- Les serveurs qui n'acceptent qu'une page de connexion (Notion, Linear sans clé) : 048b.
- Un serveur qui ne dit rien de ses actions, comme DeepWiki, voit même ses lectures compter comme « Écrire » : la personne les
  libère une par une ou d'un coup.
- L'agent n'est pas réveillé par la réponse : il la lit à son prochain travail. C'est la 049.
