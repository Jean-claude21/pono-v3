# 023b — essai réel (20/12/2026)

## Essai local : vraie base, vraies clés (C8)

Le starter avec les cinq fonctionnalités prêtes, copiées comme l'agent le fait, `src/site.ts`
rempli, le lien de compte dans l'en-tête, et une page `/buy` d'essai (une commande à prix fixé par le
serveur). Base : un Postgres réel (base neuve). E-mails : la clé Resend de Kete (expéditeur
`mail.kete.digital`). Paiement : la clé de test Moneroo. Critères écrits avant l'essai (E1 à E9).

| #   | Critère                                                                    | Résultat                                                                                                                                                           |
| --- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| E1  | Refus : mots de passe différents, case non cochée, trop court              | ✅ « Les deux mots de passe ne sont pas les mêmes. », « Cochez la case… », « 10 caractères au moins » ; rien créé                                                  |
| E2  | Compte créé, conditions datées, cookie httpOnly, « Mon compte » en en-tête | ✅ `terms_version` 2026-12-20 et `terms_accepted_at` ; cookie `session` httpOnly, Lax, 30 jours ; page « Conditions acceptées le 20 décembre 2026 »                |
| E3  | Déconnexion, mauvais mot de passe refusé, bon accepté                      | ✅ en-tête repassé à « Se connecter » ; « E-mail ou mot de passe incorrect. » ; connexion vers `/account`                                                          |
| E4  | Afficher / masquer sur chaque champ                                        | ✅ 2 boutons à l'inscription, 1 à la connexion, 2 au nouveau mot de passe ; `password` → `text` (« Masquer ») → `password`                                         |
| E5  | Même réponse pour un e-mail inconnu ; e-mail réel envoyé                   | ✅ même phrase dans les deux cas ; e-mail « Atelier Essai : choisir un nouveau mot de passe » envoyé par Resend, état **delivered**, lien présent dans le texte    |
| E6  | Lien une seule fois, sessions fermées, ancien mot de passe refusé          | ✅ « Votre mot de passe est changé » ; second usage « Ce lien n'est plus valable » ; `/account` renvoie à la connexion ; ancien refusé ; nouveau accepté           |
| E7  | Paiement Moneroo de test payé et confirmé                                  | ✅ checkout Moneroo (sandbox) → méthode de test → retour `/payments/return?order&paymentId&paymentStatus` → « Paiement confirmé » ; commande `paid`, 1 paiement    |
| E8  | Webhook : faux refusé ; vrai accepté une fois ; webhook seul confirme      | ✅ fausse signature 400 ; même paiement rejoué 204, toujours 1 ligne ; paiement au retour bloqué : commande `pending`, webhook signé ×2 → `paid`, 2 lignes en tout |
| E9  | fr/en, bureau et téléphone, sans débordement                               | ✅ 6 écrans × 4 (fr/en × bureau/téléphone) : débordement 0 partout                                                                                                 |

### Écarts et constats, corrigés pendant l'essai

1. **`node:crypto` dans le navigateur** : les écrans importaient `domain.ts`, qui hachait les mots de
   passe ; le build passait mais la page plantait. Le hachage et les jetons sont passés dans
   `crypto.ts` (serveur seul), et le test de forme du starter refuse désormais un module `node:`
   dans un `domain.ts`.
2. **`npm start` sous Windows** : `${PORT:-3000}` n'existe pas dans cmd. Le port est lu par
   `vite.config.ts` ; le script est `vite dev` partout.
3. **En-tête** : le lien de compte flottait au milieu ; le logo pousse le reste à droite.
4. **Boîte de test** : la boîte testmail ne garde plus aucun e-mail (même un envoi direct déclaré
   « delivered » par Resend n'y apparaît pas). L'e-mail a été lu dans l'API de Resend (texte, état
   de livraison) : la preuve porte sur l'envoi réel et la livraison au serveur de réception, pas sur
   l'affichage dans une boîte.
5. **Devise** : le compte Moneroo de test n'a de moyen de paiement qu'en USD (le XOF est refusé :
   « No payment methods enabled for this currency »). L'essai vend 5 USD ; le code ne fixe aucune
   devise.
6. **Liste périmée** : la réponse du chat et la console citaient « contact, e-mails » ; la liste vient
   maintenant du catalogue.

Captures : `01` à `07` (inscription fr et en téléphone, connexion en téléphone, mot de passe oublié,
nouveau mot de passe en téléphone, paiement confirmé, paiement en cours de confirmation en
téléphone).

## Essai Pono : projet `essai-023b` (C9)

Projet créé depuis le chat (`start_project`, départ par défaut). Spec 001 « Comptes clients » lancée
avec Codex. L'agent a copié `database`, `emails` et `accounts`, rempli `src/site.ts` (éditeur,
conditions datées, cookie `session`, données du compte), mis le lien de compte dans l'en-tête et
ouvert la PR #1 (34 fichiers), avec 17 tests réussis **dans le sandbox**, ceux de la base compris.

### Ce que cet essai a révélé (corrigé)

1. **Le sandbox ferme le port Postgres (5432).** L'agent l'a vu, l'a noté dans le `DECISIONS.md` du
   projet (« Le port PostgreSQL est fermé dans cet environnement »), et a remplacé `pg` par le pilote
   Neon sur WebSocket (443). Mais la CI du projet a un Postgres classique (localhost), que ce pilote
   ne joint pas : checks rouges. Correction dans la fonctionnalité prête : le pilote Neon pour une
   adresse `neon.tech` (sandbox, production), `pg` pour toute autre (CI, machine locale). Les deux
   pilotes sont dans le starter.
2. **Les adresses Neon passent par le pooler** (mode transaction) : un `SET search_path` de session
   reste sur la connexion partagée et touche les clients suivants. Mon premier passage des tests sur
   la base de staging d'`essai-023b` a ainsi laissé six tables dans `public` et un `search_path`
   pointé vers un schéma supprimé. Réparé : calcul redémarré (connexions propres, `"$user",
public`), tables de test retirées (vides). Correction : le schéma de test est posé par
   `SET LOCAL` dans chaque transaction. Nouveau passage sur cette même base Neon : 10 tests de base
   réussis, aucune table ni schéma restant, `search_path` intact.
3. **Le test légal du starter lisait les vrais faits du projet** (`...site`) : dès qu'un projet
   déclare des données, il échouait. L'agent l'avait signalé dans son `LEARNINGS.md`. Il a
   maintenant ses propres faits fictifs.

La spec a été renvoyée à l'agent depuis le chat (`decide`, « change ») pour reprendre la
fonctionnalité `database` corrigée.

### Deuxième et troisième passages

- Deuxième passage : l'agent a repris `db.ts` et la fixture légale, 18 tests réussis dans le sandbox.
  **Pono a refusé la poussée** : le nouveau `tests/db.test.ts` du catalogue contenait
  `postgres://postgres:postgres@localhost…`, que le garde-fou de Pono prend pour une adresse de base
  avec mot de passe. Le statut disait seulement « le dernier travail n'a rien poussé ». Corrigé : les
  adresses du test n'ont plus d'identifiants ; un test de Pono fait passer **tous** les fichiers du
  starter et du catalogue par le garde-fou ; le chat dit maintenant pourquoi une poussée est refusée
  (« a secret (database_url) in tests/db.test.ts »), sans valeur.
- Troisième passage : PR #1 d'`essai-023b`, 2 commits, `db.ts` identique à la fonctionnalité prête.
  **Checks verts** : service `postgres:17`, 7 fichiers et 18 tests réussis, aucun sauté.
