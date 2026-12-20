# 023b — rapport

| #   | Critère                                                                                                 | Résultat         | Preuve                                                                                                                                 |
| --- | ------------------------------------------------------------------------------------------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Starter + toutes les fonctionnalités : `npm ci`, types, build, tests de base compris dans la CI de Pono | ✅               | `packages/starters/starters.test.ts` : `npm ci`, `npm test` sans aucun test sauté (Postgres de la CI), typecheck, build ; PR #60 verte |
| C2  | Inscription : refus (mots de passe différents, court, case) ; acceptation datée et versionnée           | ✅               | E1, E2 ; `accounts.test.ts` sur vraie base                                                                                             |
| C3  | Connexion, déconnexion, session en empreinte, cookie httpOnly                                           | ✅               | E2, E3 ; test « keeps only a salted hash » et table `account_sessions`                                                                 |
| C4  | Mot de passe oublié : même réponse, lien d'une heure à usage unique, sessions fermées                   | ✅               | E5, E6 ; e-mail réel envoyé par Resend, état `delivered`                                                                               |
| C5  | Afficher / masquer sur chaque champ mot de passe, fr et en                                              | ✅               | E4 (2 + 1 + 2 boutons) ; captures 01 à 05                                                                                              |
| C6  | Paiement : signature, revérification, une seule fois                                                    | ✅               | E7, E8 : vrai paiement Moneroo de test, webhook signé avec le vrai secret, retour bloqué → confirmé par le seul webhook                |
| C7  | Postgres et `TEST_DATABASE_URL` dans la CI écrite pour les projets                                      | ✅               | `checks.ts` + test ; journal de la CI d'`essai-023b` : `postgres:17`                                                                   |
| C8  | Essai réel local, vraies clés                                                                           | ✅ avec un écart | E1 à E9 réussis ; écart : l'e-mail est prouvé par l'API de Resend (texte, livraison), la boîte testmail ne gardant plus rien           |
| C9  | Essai Pono : spec « comptes » par l'agent, CI verte avec tests de base                                  | ✅               | `essai-023b` PR #1 : 18 tests sur 18, aucun sauté ; après deux reprises qui ont révélé le port fermé et le garde-fou                   |
| C10 | Captures fr/en, bureau et téléphone, sans débordement                                                   | ✅               | 24 mesures, débordement 0 ; captures 01 à 07                                                                                           |
| C11 | CI de Pono verte                                                                                        | ✅               | PR #60                                                                                                                                 |

## Défauts trouvés par les essais et corrigés

1. `node:crypto` chargé dans le navigateur (écrans → `domain.ts`).
2. `npm start` cassé sous Windows (`${PORT:-3000}`).
3. Lien de compte au milieu de l'en-tête.
4. Port Postgres fermé dans le sandbox : pilote Neon (WebSocket) pour Neon, `pg` pour le reste.
5. `SET search_path` de session qui fuyait derrière le pooler de Neon : `SET LOCAL` ; base de staging
   d'`essai-023b` réparée (calcul redémarré, tables de test retirées).
6. Test légal du starter dépendant des vrais faits du projet.
7. Adresse de base avec mot de passe dans un test du catalogue, refusée par le garde-fou de Pono ;
   tous les fichiers du catalogue passent désormais ce garde-fou dans les tests de Pono.
8. Le chat ne disait pas pourquoi une poussée était refusée : il le dit.
9. Liste des fonctionnalités prêtes écrite à la main (chat, console) : lue dans le catalogue.

## Non fait, avec la raison

- Paiement Stripe : aucune clé pour un essai réel ; non proposé (D-038 point 2).
- Paiement en XOF : le compte Moneroo de test n'a aucun moyen de paiement dans cette devise ; le code
  n'impose aucune devise.
