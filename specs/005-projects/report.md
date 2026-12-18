# 005 — Rapport des critères

| Critère              | Résultat   | Preuve                                                                                                                                                                                                         |
| -------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1 Nom et adresse    | réussi     | `domain.test.ts` (accents, longueur, vide) ; navigateur : « Café des Arts » → `cafe-des-arts`                                                                                                                  |
| C2 Création complète | réussi     | `projects.test.ts` : six étapes, adresses scellées `v1:` et rouvertes, journal `project.created`, `project.ready` sans secret                                                                                  |
| C3 Reprise           | réussi     | `projects.test.ts` : échec à la base de staging, reprise ; un seul dépôt, une seule base de production                                                                                                         |
| C4 Nom pris          | réussi     | `projects.test.ts` : 409 `repository_exists`, seul l'appel de création a eu lieu, projet oublié                                                                                                                |
| C5 Isolement         | réussi     | `projects.test.ts` : liste vide et 404 pour un autre compte ; 0 ligne sous un rôle soumis à la RLS                                                                                                             |
| C6 Jeton GitHub      | réussi     | `grants.test.ts` : scellé à la connexion, jamais dans `/v1/me` ni au journal, renouvelé puis gardé, `reconnect_required`, retour à la page quittée, autre site refusé ; `github.test.ts` (8 h, renouvellement) |
| C7 Accès             | réussi     | `projects.test.ts` : 401, 403, autre origine 403, nom invalide 400, hôtes absents 503                                                                                                                          |
| C8 Neon réel         | réussi     | `neon.test.ts` contre Neon : Francfort, 0,25 CU, `select 1`, puis effacée (404)                                                                                                                                |
| C9 GitHub réel       | réussi     | `proofs/real-github-neon.json` : dépôt privé dans le compte de l'auteur, quatre fichiers en deux commits, `staging` présente, `main` et `staging` protégées (PR exigée), puis effacé (404)                     |
| C10 Parcours réel    | réussi     | `proofs/real-browser.json` : Nouveau projet → fiche « Prêt » en 13 s ; les deux bases s'ouvrent, Francfort, 0,25 CU ; tout effacé (dépôt et bases 404, projet retiré)                                          |
| C11 Captures         | réussi     | `proofs/` : liste vide, formulaire, création en cours, fiche prête, à reprendre, liste ; ordinateur et téléphone ; sombre ; anglais                                                                            |
| C12 CI verte         | voir la PR | job `check`                                                                                                                                                                                                    |

Écarts corrigés pendant l'essai : filtre par compte ajouté à chaque requête (sous un rôle qui
contourne la RLS, un autre compte voyait les projets) ; reconnexion devenue l'action principale
quand elle est le remède, avec retour sur la page ; la classe `done` de Nettio donnait un fond aux
étapes (renommée) ; durée annoncée corrigée (13 s mesurées) ; « Annuler » masqué pendant la
création, qu'il n'arrête pas.

À traiter plus tard : le pilote `pg` annonce un changement de sens de `sslmode=require` (quand le
sandbox recevra l'adresse de sa base, 006 et 008).
