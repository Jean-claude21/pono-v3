# 003 — Rapport des critères

| Critère                     | Résultat     | Preuve                                                                                                   |
| --------------------------- | ------------ | -------------------------------------------------------------------------------------------------------- |
| C1 Un compte par personne   | réussi       | `accounts.test.ts`                                                                                       |
| C2 Session protégée         | réussi       | `accounts.test.ts` (empreinte seule, jeton inconnu, expiré)                                              |
| C3 Conditions               | réussi       | `accounts.test.ts` ; navigateur : bouton inactif avant la case, liens `/legal/terms` et `/legal/privacy` |
| C4 Retour du fournisseur    | réussi       | `accounts.test.ts` (état faux, sans cookie, refus) ; capture `sign-in-error-en`                          |
| C5 Requêtes d'un autre site | réussi       | `accounts.test.ts`                                                                                       |
| C6 Rôles                    | réussi       | `accounts.test.ts` (403, 401) ; navigateur : un membre envoyé sur `/admin` revient à `/`                 |
| C7 Déconnexion              | réussi       | `accounts.test.ts` ; navigateur : l'ancienne session renvoie à Connexion                                 |
| C8 Isolement                | réussi       | `accounts.test.ts`, sous un rôle qui obéit à la RLS                                                      |
| C9 Parcours réel            | réussi       | navigateur, connexion locale : `/` → `/sign-in` → `/welcome` → `/` → `/admin` → déconnexion              |
| C10 Pages légales           | réussi       | navigateur : trois titres, liens en pied de page ; contenu en/fr                                         |
| C11 Captures                | réussi       | `proofs/` : 12 captures                                                                                  |
| C12 Connexion GitHub réelle | **non fait** | attend l'application GitHub de la v3 (E9, auteur) ; l'adaptateur est testé contre un faux GitHub         |
| C13 CI verte                | voir la PR   | job `check`                                                                                              |
