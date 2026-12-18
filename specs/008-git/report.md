# 008 — Rapport des critères

| Critère                 | Résultat   | Preuve                                                                                                                                                                                              |
| ----------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1 Nom de branche       | réussi     | `git.test.ts` : numéro suivant les branches et les specs, slug ASCII court, cas vides ; titre de PR (première phrase, 72 caractères)                                                                |
| C2 Contrôles            | réussi     | `git.test.ts` : CI de tout hébergeur, sept sortes de secrets sur les lignes ajoutées seulement, mot de passe de la base de la branche, faux positifs courants permis, taille                        |
| C3 Jeton de l'hébergeur | réussi     | `app.test.ts` : jeton pour un seul dépôt avec permissions explicites, révoqué ; jamais dans l'adresse ni dans une erreur ; PR trouvée ou ouverte ; signature des webhooks                           |
| C4 Miroir et bundles    | réussi     | `changes.test.ts` (vrai git) : miroir, bundle entrant depuis staging, commits repris, poussés ; suite sur la même branche ; restes non commités écartés ; CI et secret refusés, rien poussé         |
| C5 Travail relié        | réussi     | `work.test.ts` (vraie base, vrai git) : branche donnée, PR ouverte, « Continuer » garde la branche et la PR, rien à pousser, refus gardé avec ses raisons                                           |
| C6 Base de la spec      | réussi     | `work.test.ts` : une base par branche, `DATABASE_URL` donnée, liste réseau = hôte de la branche, consigne du pilote ; dix au plus ; `branches.test.ts` : 0,25 CU, mot de passe refait               |
| C7 Webhook              | réussi     | `work.test.ts` : signature fausse refusée, événement inconnu ignoré, PR fermée → base supprimée une seule fois                                                                                      |
| C8 Isolement et accès   | réussi     | `work.test.ts` : 404 sur le travail d'un autre compte ; ni mot de passe de base ni jeton dans les travaux, le journal ou les bases de branche                                                       |
| C9 Bout en bout réel    | réussi     | Projet réel (dépôt dans le compte de l'auteur, bases Neon) : consigne → page et script de base dans le sandbox → commit `98cdc98` contrôlé et poussé par Pono → **PR n° 1 vers staging** sur GitHub |
| C10 Continuer en réel   | réussi     | « Continuer » : commit `10b5f2f` sur la même branche, même PR (2 commits), toujours une seule base de branche                                                                                       |
| C11 Refus en réel       | réussi     | Fichier de CI et clé d'accès écrits par l'outil d'écriture puis commités : rien poussé, raisons `ci` et `secret (cloud_key)` affichées, PR inchangée                                                |
| C12 Base en réel        | réussi     | Table `visites` créée par l'agent sur la base de sa branche (1 ligne) ; `main` de staging n'a rien ; PR fermée + livraison signée → branche supprimée chez Neon (il ne reste que `main`)            |
| C13 Captures            | réussi     | `proofs/` : PR, « Continuer », refus ; ordinateur, téléphone, sombre, anglais ; aucun débord                                                                                                        |
| C14 CI verte            | voir la PR | job `check`                                                                                                                                                                                         |

Écarts et constats de l'essai réel :

1. **Deux défenses, deux trous différents.** Avec une commande shell, la règle des commandes refuse
   d'écrire dans `.github/workflows` avant même le commit. Avec l'outil d'écriture de fichiers
   (Claude Code en `acceptEdits`), l'agent écrit sans demander : c'est le contrôle avant poussée
   qui refuse. Les deux sont nécessaires.
2. **Titre de PR** : la consigne tronquée à 120 caractères coupait une phrase ; le titre est
   maintenant la première phrase, 72 caractères au plus.
3. **Après un refus**, une suite repart du dernier commit poussé (les commits refusés sont
   écartés) : la page le dit. « Continuer » devient l'action principale d'un travail sur branche.
4. **Webhook (C12)** : l'application GitHub de dev n'est abonnée à aucun événement et son adresse
   de webhook est factice ; l'abonnement aux événements de PR ne se règle pas par l'API. Pour
   l'essai, la vraie PR a été fermée sur GitHub et la livraison signée avec le vrai secret envoyée
   à Pono. **Reste à faire par l'auteur au déploiement** : abonner l'application à « Pull request »
   et pointer son webhook vers `/webhooks/code-host` de Pono.

Nettoyage : dépôt GitHub (404), deux projets Neon (404), sandbox arrêté et supprimé, miroir local
effacé ; journal sans secret.
