# 041b — own-measures

## Le validé relu

- Modèle générique : les mesures sont des **données déclarées par leur source**. Ici, la source est l'application.
- 041 : lecture quand quelqu'un regarde, gardée une heure, deux périodes côte à côte, jamais un faux zéro.
- D-056 : une clé n'entre jamais dans le sandbox. Règles Kete : rien n'interroge une base en boucle.
- 23 : les fonctionnalités prêtes (comptes, paiements) sont copiées, puis adaptées par l'agent.

## Constat

- La 041 dit combien de personnes viennent. Elle ne dit pas si elles s'inscrivent, commandent ou paient.
- Ces chiffres sont dans la base de l'application. Pono pourrait la lire, mais il verrait alors les clients de la
  personne, et chaque application range ses données autrement.

## Choix

1. **L'application répond, Pono demande.** Une adresse `/api/figures` rend des totaux ; Pono ne touche pas à la base.
2. **Des totaux seulement.** Un nom de mesure, une unité, un sens, deux nombres. Rien qui désigne un client : Pono refuse
   tout le reste.
3. **Un laissez-passer par projet**, donné au site en ligne à sa mise en ligne. Sans lui, l'adresse ne dit rien et ne
   réveille pas la base. Il n'est ni gardé en base, ni donné au sandbox, ni à la version de test.
4. **Une mesure = une entrée** dans `src/figures.ts`. L'application de départ en a la mécanique et une liste vide ;
   « comptes » apporte les inscriptions, « paiements » les commandes payées et l'argent encaissé.
5. **La personne dit ce qu'elle veut compter**, avec ses mots : cela lance une spec, depuis la console ou le chat.
6. Une mesure qui échoue n'empêche pas les autres ; elle est « Inconnu ».
7. Une unité de plus : l'argent, avec sa devise. Une mesure par devise, jamais d'addition entre devises.

## Écran

Projet → Publier. Un seul tableau, une seule période, en groupes : « Fréquentation », « Ton application », « Suivi par
Pono ». Sous « Ton application » : d'où viennent les chiffres, ou la seule chose qui manque, et « Que veux-tu compter ? ».

| Situation                          | Ce qui est dit                                             |
| ---------------------------------- | ---------------------------------------------------------- |
| L'application ne sait pas répondre | elle ne dit pas encore ses chiffres ; demander le premier  |
| Elle sait, sans mesure déclarée    | rien n'est encore compté ; demander le premier             |
| La version en ligne date d'avant   | les chiffres arrivent à la prochaine mise en ligne         |
| Une spec est en cours              | son lien                                                   |
| La lecture échoue                  | pourquoi, la date des chiffres montrés, « Lire à nouveau » |

## Critères (réussi / échoué)

| #   | Critère                                                                                                |
| --- | ------------------------------------------------------------------------------------------------------ |
| C1  | Une application qui déclare une mesure la montre dans la console et le chat, sans changer Pono         |
| C2  | Sans laissez-passer, ou avec un mauvais : refus, et aucune requête dans la base de l'application       |
| C3  | Le laissez-passer n'est ni en base, ni dans le sandbox, ni dans la version de test, ni dans un journal |
| C4  | Une réponse hors contrat (texte long, unité inconnue, trop de mesures, HTML) est refusée et dite       |
| C5  | Une mesure qui échoue est inconnue ; les autres restent                                                |
| C6  | Une lecture par heure au plus et par projet ; une nouvelle mise en ligne se lit tout de suite          |
| C7  | « Comptes » et « paiements » apportent leurs mesures, justes sur une vraie base, en deux périodes      |
| C8  | « Que veux-tu compter ? » lance une spec ; une demande vide ou trop longue est refusée                 |
| C9  | Pono n'appelle que l'adresse en ligne du projet : ni adresse privée, ni redirection                    |
| C10 | Console et chat, fr et en, bureau et téléphone ; clavier ; aucun débordement ; Impeccable              |
| C11 | Essai réel : une application en ligne avec sa base, de vraies inscriptions, les mêmes chiffres partout |
| C12 | Contrôles, tests et CI verts ; confidentialité et traitement des données à jour                        |

## Hors de cette spec

- Alerter, proposer ou fixer un objectif sur un chiffre (042, 043). Lire la base de la personne. Des courbes.
