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
