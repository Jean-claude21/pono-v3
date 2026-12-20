# 020 — essai réel

Date : 2026-12-20. Projet `essai-015` (site d'un atelier de céramique), agent Codex, sandbox réel,
console servie depuis le worktree de la 020 derrière le tunnel. Toutes les actions passent par la
carte « Maintenant » de la page du projet, dans un vrai navigateur.

## 1. Spec 005 « Pages du site » (à relire)

1. La carte montre la spec 005 à relire : dernière capture en grand, vignettes, avis du vérificateur,
   « Oui, sur staging », « Ouvrir l'aperçu », « Voir la spec », formulaire de changement (preuves 01
   et 02).
2. Changement écrit dans la carte puis « Renvoyer à l'agent » : un nouveau travail de construction
   part ; la carte passe à « En cours » sans recharger.
3. La carte suit le travail en direct pendant 90 s (lignes du fil 3 → 4, « En direct ») ; Codex appelle
   `generate_image`.
4. Livraison : les pages touchées par la PR (`/`, `/contact.html`, `/services.html`, `/a-propos.html`)
   sont ajoutées aux pages du travail. Le vérificateur reçoit 8 captures (4 pages × 2 tailles), contre
   2 pour la spec 004 avant la 020.
5. « Oui, sur staging » cliqué dans la carte : la spec 005 passe sur staging, la carte disparaît (rien
   n'attend la personne). Le bilan propose la spec 006 « Formulaire de contact ».

## 2. Spec 006 « Formulaire de contact » (proposée par le bilan)

1. La carte montre la spec proposée avec sa demande et ses critères (preuves 04 et 05). Avant la
   correction, elle disait « Pas de capture » et « L'agent démarre » pour une spec jamais lancée.
2. « Valider » cliqué dans la carte : le travail part ; 150 s plus tard la carte montre le fil compact
   en direct, quatre dernières lignes, commandes coupées en une ligne (preuve 03).
3. « Ouvrir l'aperçu » pendant le travail : un onglet s'ouvre sur l'aperçu du site (« Terre Douce —
   Accueil », preuve 06).
4. Livraison poussée ; pages touchées `/` et `/contact.html` ; vérificateur sur 4 captures ; avis :
   0 réussi, 0 échoué, 5 incertains.
5. Carte « À relire » (preuve 07), puis « Oui, sur staging » dans la carte : spec 006 sur staging,
   carte cachée. Le bilan propose la spec 007 « Pages légales ».

## 3. Ce que l'essai montre encore

- Les critères de la spec 006 demandent des clics (envoi, erreurs) : le vérificateur ne juge que des
  images, d'où cinq « incertain ». Il faudra un vérificateur qui clique (piste pour la 024).
- La carte montre les captures que l'agent a partagées pendant la construction (ici trois fois
  l'accueil), pas celles du vérificateur, qui ne sont pas gardées. La page Contact, seule changée,
  n'y figure pas.
