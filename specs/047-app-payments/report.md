# 047 — rapport

| #   | Critère                                                              | Résultat                                                                       | Preuve                                                                            |
| --- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| C1  | Clé de test, réelle ou les deux ; mauvaise place refusée             | réussi                                                                         | `payments.test.ts` (adaptateurs), `tools.test.ts` ; essai réel : `form-d-fr.webp` |
| C2  | Chaque version a sa clé ; quitter les retire                         | réussi                                                                         | `tools.test.ts` sur Postgres ; essai réel : plus aucune valeur après le retrait   |
| C3  | Un paiement s'ouvre et se vérifie, même code                         | réussi pour Moneroo en vrai ; **Stripe : tests seulement**                     | tests de la fonctionnalité ; `checkout2.webp`, `checkout3.webp`                   |
| C4  | Un avis inventé, inconnu ou répété ne paie rien                      | réussi                                                                         | tests de la fonctionnalité, sur Postgres                                          |
| C5  | Montant ou monnaie faux : pas payé ; deux paiements : les deux notés | réussi                                                                         | mêmes tests                                                                       |
| C6  | Montants justes ; un montant impossible refusé                       | réussi                                                                         | franc CFA, dollar, shilling : tests ; 12,50 $ payé en vrai                        |
| C7  | Sonnette posée une fois, retirée ; sinon l'adresse est donnée        | réussi pour l'adresse en vrai ; **pose chez Stripe : tests seulement**         | `tools.test.ts`, `payments.test.ts` ; `project-d-fr.webp`                         |
| C8  | Clé remplacée dans les projets ; la réelle s'ajoute plus tard        | réussi                                                                         | `tools.test.ts`                                                                   |
| C9  | Console et chat, clavier, tailles, langues                           | réussi                                                                         | captures ; 0 débordement à 1920 et 390 après correction                           |
| C10 | Aucune clé dans une réponse, un journal, le chat                     | réussi                                                                         | `tools.test.ts` ; page relue pendant l'essai réel                                 |
| C11 | Essai réel                                                           | réussi chez Moneroo ; **pas fait chez Stripe** : aucune clé de test disponible | voir plus bas                                                                     |
| C12 | Contrôles, tests, CI                                                 | réussi                                                                         | suite verte ; CI : voir la PR                                                     |

## Essai réel (24 décembre 2026)

| Geste                                                           | Résultat                                            |
| --------------------------------------------------------------- | --------------------------------------------------- |
| Coller la clé de test à la place de la clé réelle               | refusé, avec la phrase qui dit quoi corriger        |
| Relier Moneroo avec la clé de test                              | relié, « clé de test » affiché                      |
| Choisir Moneroo dans le chat, pour essai-042                    | choisi ; l'adresse à copier chez Moneroo est donnée |
| Ouvrir un paiement de 12,50 $ avec le code de la fonctionnalité | page de Moneroo, bon montant                        |
| Payer avec le numéro de test de Moneroo                         | relu chez Moneroo : payé, 1250 centimes, USD        |
| Quitter l'outil par le chat                                     | les valeurs de l'application sont retirées          |

## Dit franchement

- **Stripe n'a jamais répondu pour de vrai** : les réponses des tests suivent sa documentation. À essayer avec une clé de test.
- L'avis de Moneroo n'a pas été reçu par une application en ligne : aucune application d'essai n'a encore cette fonctionnalité.
- Le compte Moneroo d'essai n'a pas de moyen de paiement en franc CFA : seul le dollar a été payé.
- La fonctionnalité d'avant répondait 204 aux avis, que Moneroo compte comme un échec. Une application qui l'a déjà copiée garde
  son ancien code, et ses clés `MONEROO_…`.
- Une clé réelle de Moneroo ne porte aucune marque : une clé inconnue est prise pour réelle.
- Le schéma montrait deux fois un outil dont la clé nomme un service (e-mails compris) : corrigé ici.
