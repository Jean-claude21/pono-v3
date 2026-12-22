# 036 — essai réel (22 décembre 2026, heures UTC)

Projet d'essai : essai-j2. Compte : celui de l'auteur. Adresses et jetons retirés.

1. **Plan** : la spec 018 a ajouté deux entrées au plan, 019 « Filtrer le tableau du gérant par état »
   et 020 « Exporter les réparations du mois en CSV ». Mise sur staging à 03:11.
2. **Réglages par le chat** : niveau « construire », plage du mardi de 03 h à 06 h, 120 minutes par
   semaine ; résumé le mardi à 04 h.
3. **03:15, la routine** : le texte donné par `routine` a été joué tel quel dans le Codex local, relié
   au connecteur de Pono. Il a appelé `routine` avec `run: true`, lu les fichiers du projet, puis
   proposé la 019 avec `propose_spec` et `routine: true`. Il n'a appelé ni `decide`, ni
   `request_change`.
4. **03:16** : Pono a lancé la 019 aussitôt, dans la plage. Aucune parole de la personne n'est notée.
5. **03:17** : PR 15 ouverte, CI verte. Le vérificateur a rendu sept « incertain » : ses captures ne
   montraient pas le tableau.
6. **03:25** : « change » par le chat (montrer le filtre dans des parcours). Livrée à 03:26. Le
   vérificateur est resté incertain, parce que le fichier des parcours ne se lisait pas : la consigne
   de Pono montrait `fill: … with: …` sur une ligne, ce qui n'est pas du YAML. Corrigé dans 038.
7. **04:00:00** : résumé envoyé. Chez le service d'e-mail : un seul message « Résumé Pono · 15 à
   décider », état « delivered ». Prochain moment avancé au 29 décembre à 04 h. Aucun incident.
8. Après l'essai : résumé arrêté, essai-j2 remis à « proposer », sans plage.

Non rejoué en réel : un redémarrage de Pono pile au moment du résumé (couvert par `inbox`), une
routine programmée par ChatGPT ou Claude (le texte a été joué à la main dans Codex).
