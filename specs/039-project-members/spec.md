# 039 — project-members

## Le validé relu

- D-009 : « plusieurs personnes par projet » arrive en P3, « avec des rôles » (feuille de route).
- B3 : seule la parole de la personne fait passer une spec sur staging.
- La personne parle d'abord à son assistant ; tout doit marcher dans le chat, sans écran.
- L'abonnement qui construit est celui du propriétaire du projet.

## Constat

- Tout appartient à un seul compte : chaque table porte `account_id`, la RLS et chaque route
  comparent ce compte à la personne connectée. Personne d'autre ne peut voir un projet.

## Qui peut faire travailler l'agent du propriétaire ?

Retenu : **A**, le choix par défaut, dans le mandat de continuité (24 décembre 2026). L'auteur peut encore
demander B ou C : ce serait une autre spec.

| Choix          | Un membre peut                                      | Conséquence                                              |
| -------------- | --------------------------------------------------- | -------------------------------------------------------- |
| A (par défaut) | lire, suivre, proposer une spec                     | l'abonnement du propriétaire ne sert que sur son « oui » |
| B              | aussi valider, demander un changement, dire « oui » | les membres usent l'abonnement du propriétaire           |
| C              | comme B, avec son propre agent relié                | chacun use le sien ; le sandbox et la file sont à revoir |

B et C demandent un autre accès aux données, pas un simple réglage.

## Choix (pour A)

1. Deux rôles : **lecteur** (voit specs, captures, verdicts, feuille de route, adresses des sites) et
   **contributeur** (propose aussi des specs, qui attendent le « oui » du propriétaire).
2. Invitation par un lien à usage unique, valable sept jours, que le propriétaire envoie lui-même.
   Pono n'enregistre aucune adresse de personne invitée. Seule l'empreinte du lien est gardée.
3. Des routes à part pour les membres, fermées par défaut : les routes du propriétaire ne changent pas.
   Chaque réponse est composée champ par champ, jamais recopiée de la vue du propriétaire.
4. Jamais visibles d'un membre : secrets, bases, réglages, sandbox, agents reliés, limites d'usage, messages
   des décisions, adresse du dépôt.
5. Une proposition de membre ne démarre jamais seule, même dans une plage de travail autonome, et ne retient
   pas la file du propriétaire. Cinq propositions en attente au plus par membre.
6. Retirer un membre ferme l'accès aussitôt ; un membre peut partir de lui-même. Ses propositions restent,
   avec son nom ; son compte supprimé, son nom disparaît.
7. Vingt membres et dix invitations ouvertes au plus par projet.

## Écrans

| Où                        | Qui          | Quoi                                                                      |
| ------------------------- | ------------ | ------------------------------------------------------------------------- |
| Projet → Réglages         | propriétaire | « Personnes » : membres, rôle, retirer ; inviter ; invitations en attente |
| `/invite/<lien>`          | invité       | quel projet, de qui, ce qu'il verra et ne verra pas ; accepter            |
| Projets                   | membre       | « Partagés avec toi », sous ses propres projets                           |
| `/shared/<projet>`        | membre       | onglets Specs et Plan ; demander un changement (contributeur) ; partir    |
| `/shared/<projet>/<spec>` | membre       | la demande, les critères avec verdicts et captures, le bilan              |
| Accueil, page d'une spec  | propriétaire | « Proposée par <nom> » là où il dit « oui »                               |

Chat : l'outil `project_members` pour le propriétaire, `shared_projects` pour le membre.

## Critères (réussi / échoué)

| #   | Critère                                                                                          |
| --- | ------------------------------------------------------------------------------------------------ |
| C1  | Un lien sert une fois, expire, et peut être annulé ; le propriétaire ne s'invite pas lui-même    |
| C2  | Un lecteur lit et ne peut rien écrire ; un contributeur ne peut que proposer                     |
| C3  | Aucune route du propriétaire ne répond à un membre, chat compris                                 |
| C4  | Secrets, bases, réglages, agents et dépôt n'apparaissent dans aucune réponse faite à un membre   |
| C5  | Une proposition de membre attend le « oui », avec le nom de son auteur, même au niveau « build » |
| C6  | Un accès retiré est refusé à la requête suivante                                                 |
| C7  | Une capture d'un autre projet du même propriétaire est refusée                                   |
| C8  | RLS forcée, export et suppression du compte, page de confidentialité à jour                      |
| C9  | Console et chat, fr et en, bureau et téléphone ; clavier ; aucun débordement ; Impeccable        |
| C10 | Essai réel : inviter, accepter, lire, proposer, dire « oui », retirer, avec deux comptes         |
| C11 | Contrôles, tests et CI verts                                                                     |
