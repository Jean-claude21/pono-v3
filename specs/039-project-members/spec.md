# 039 — project-members

## Le validé relu

- D-009 : « plusieurs personnes par projet » arrive en P3, « avec des rôles » (feuille de route).
- B3 : seule la parole de la personne fait passer une spec sur staging.
- La personne parle d'abord à son assistant ; tout doit marcher dans le chat, sans écran.
- L'abonnement qui construit est celui du propriétaire du projet.

## Constat

- Tout appartient à un seul compte : chaque table porte `account_id`, la RLS et chaque route
  comparent ce compte à la personne connectée. Personne d'autre ne peut voir un projet.

## À trancher par l'auteur : qui peut faire travailler l'agent du propriétaire ?

| Choix          | Un membre peut                                      | Conséquence                                              |
| -------------- | --------------------------------------------------- | -------------------------------------------------------- |
| A (par défaut) | lire, suivre, proposer une spec                     | l'abonnement du propriétaire ne sert que sur son « oui » |
| B              | aussi valider, demander un changement, dire « oui » | les membres usent l'abonnement du propriétaire           |
| C              | comme B, avec son propre agent relié                | chacun use le sien ; le sandbox et la file sont à revoir |

La suite est écrite pour A. B et C demandent un autre accès aux données, pas un simple réglage.

## Choix (pour A)

1. Deux rôles : **lecteur** (voit specs, captures, verdicts, feuille de route) et **contributeur**
   (propose aussi des specs, qui attendent le « oui » du propriétaire).
2. Invitation par un lien à usage unique, valable sept jours, que le propriétaire envoie lui-même.
   Pono n'enregistre aucune adresse de personne invitée.
3. Des routes à part pour les membres, fermées par défaut : les routes du propriétaire ne changent pas.
4. Jamais visibles d'un membre : secrets, adresses de bases, réglages, sandbox, agents reliés.
5. Une proposition de membre ne démarre jamais seule, même dans une plage de travail autonome.
6. Retirer un membre ferme l'accès aussitôt ; un membre peut partir de lui-même.

## Critères (réussi / échoué)

| #   | Critère                                                                                    |
| --- | ------------------------------------------------------------------------------------------ |
| C1  | Un lien sert une fois, expire, et peut être annulé                                         |
| C2  | Un lecteur lit et ne peut rien écrire ; un contributeur ne peut que proposer               |
| C3  | Aucune route du propriétaire ne répond à un membre, chat compris                           |
| C4  | Secrets, adresses, réglages et agents n'apparaissent dans aucune réponse faite à un membre |
| C5  | Une proposition de membre attend le « oui » du propriétaire, avec le nom de son auteur     |
| C6  | Un accès retiré est refusé à la requête suivante                                           |
| C7  | RLS forcée, export et suppression du compte, page de confidentialité à jour                |
| C8  | Console et chat, fr et en, bureau et téléphone ; Impeccable sans constat                   |
| C9  | Essai réel avec deux comptes                                                               |
