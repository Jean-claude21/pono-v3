# 069 — Rapport

| N°  | Verdict | Preuve                                                                                                                      |
| --- | ------- | --------------------------------------------------------------------------------------------------------------------------- |
| C1  | réussi  | Règle 7 de `check-architecture.mjs`, avec son test : un nom d'agent écrit dans `features/` fait échouer la CI               |
| C2  | réussi  | `features/keys/domain.test.ts` et `keys.test.ts` : une fiche ajoutée suffit pour la liste, la base et le contrôle du secret |
| C3  | réussi  | Suite complète verte ; les tests Git, ralentis par la charge, relancés seuls                                                |
| C4  | réussi  | Le test de la clé d'API collée passe sans changement                                                                        |
| C5  | réussi  | Les tests de relève passent sans changement : l'agent inclus n'est jamais choisi                                            |

**À savoir.** Un nouvel agent demande encore son adaptateur : la fiche dit qui il est, l'adaptateur sait le lancer.
