# 069 — Les agents déclarés en données

**Pourquoi.** Pono parle le même protocole (ACP) à tous les agents, mais leurs noms sont écrits à huit endroits du moteur et dans
six contraintes de la base. Ajouter un agent doit demander une fiche et un adaptateur, rien d'autre.

## Ce qui change

- Une fiche par agent dans `packages/contracts/agents.ts` : son nom, comment la personne le relie, s'il est inclus avec Pono.
- Le moteur, le connecteur et la console lisent les fiches. La base n'impose plus que la forme du nom.

## Critères, écrits avant le travail

| N°  | Critère                                                                                                      |
| --- | ------------------------------------------------------------------------------------------------------------ |
| C1  | Aucun nom d'agent dans `features/` ni dans le reste du moteur ; la CI échoue si l'un y revient               |
| C2  | Un agent ajouté par sa seule fiche est accepté par la base, la liste des connexions et le contrôle du secret |
| C3  | Les trois agents actuels se relient et travaillent comme avant : la suite complète est verte                 |
| C4  | Une clé d'API collée reste refusée, avec la même explication                                                 |
| C5  | L'agent inclus ne prend jamais le relais de l'agent de la personne                                           |

## Hors du champ

Aucun nouvel agent. Aucun changement d'écran.
