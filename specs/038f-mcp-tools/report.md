# 038f — rapport

| #   | Critère                                               | Résultat | Preuve                                                                                                            |
| --- | ----------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------- |
| C1  | Seulement les gestes des outils choisis et ouverts    | réussi   | `tools.test.ts`, `real-run.md`                                                                                    |
| C2  | L'identifiant d'un autre projet n'est jamais transmis | réussi   | `agent.test.ts`, `tools.test.ts`, `real-run.md`                                                                   |
| C3  | Hors de la liste : refusé                             | réussi   | `tools.test.ts` ; `run_sql` et `get_connection_string` en réel                                                    |
| C4  | Aucune clé visible                                    | réussi   | `tools.test.ts` ; 0 clé dans les 139 événements du travail réel                                                   |
| C5  | L'interrupteur coupe à l'appel suivant                | réussi   | `tools.test.ts`                                                                                                   |
| C6  | Outil muet ou clé refusée : une phrase                | réussi   | `tools.test.ts`, `mcp-client.test.ts` ; pas provoqué en réel                                                      |
| C7  | Réponse trop longue coupée et dite                    | réussi   | `tools.test.ts`                                                                                                   |
| C8  | Console et chat disent ce que l'agent lit             | réussi   | captures, `real-run.md`                                                                                           |
| C9  | Clavier, aucun débordement                            | réussi   | 4 largeurs, 2 langues : 0 défaut ; case changée au clavier, focus gardé, choix tenu après rechargement            |
| C10 | Un vrai agent lit Neon et Resend                      | réussi   | `real-run.md` : l'agent a lu la base encore vide ; la même lecture avec une table a été faite par le code de Pono |
| C11 | Contrôles, tests, Impeccable, CI, confidentialité     | réussi   | 382 tests ; Impeccable sans constat ; CI : PR                                                                     |

## Dit franchement

- « Requêtes lentes » était prévu : l'essai réel a montré qu'il échoue sur une base normale. Retiré.
- Coolify n'offre encore rien à l'agent : ses gestes utiles demandent un site, que 025 crée.
- Une base tenue sur le compte de Pono n'a pas ces gestes ; l'agent y a déjà sa branche.
- Un test de navigateur sans rapport dépasse parfois 60 s quand la machine est chargée ; seul, il passe en 16 s.
