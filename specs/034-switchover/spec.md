# 034 — switchover

## Le validé relu

- L'auteur a demandé la mise en production le 29 décembre 2026. Le reste de la feuille de route attend son accord.
- Production et version de test : deux bases, deux clés de chiffrement, deux applications GitHub. Rien n'est partagé en écriture.
- L'entrée reste limitée (D-093) : les protections de D-091 §6 viennent avant l'ouverture au public.

## Choix

1. Nouvelle application et nouvelle base, à côté de la v2. Le domaine passe de l'une à l'autre au dernier moment.
2. La v2 est arrêtée, jamais supprimée : application, image et base restent pour un retour arrière.
3. Aucun projet n'est copié de la v2 ni de la version de test : deux Pono n'agissent jamais sur le même sandbox. L'import de la 033 se
   fait projet par projet, sur la parole de l'auteur.
4. L'application GitHub de production signe avec sa propre clé, créée par l'auteur.

## Critères (réussi / échoué)

| #   | Critère                                                                                        |
| --- | ---------------------------------------------------------------------------------------------- |
| B1  | L'image de `main` démarre sur la base de production vide : migrations, `/health`, `/health/db` |
| B2  | Le rôle du serveur ne possède aucune table et ne contourne pas les règles d'accès              |
| B3  | `pono.kete.digital` sert la v3 : page publique et pages légales, dans les deux langues         |
| B4  | La connexion GitHub mène à la console ; un compte absent de la liste n'entre pas               |
| B5  | Le connecteur répond, et refuse sans jeton                                                     |
| B6  | Un message de GitHub arrive et sa signature est vérifiée                                       |
| B7  | Un projet neuf va jusqu'à une première spec relue                                              |
| B8  | Aucun secret dans les journaux ; la page est trouvable par les moteurs, la version de test non |
| B9  | Sans visite, la base dort                                                                      |
| B10 | Le retour à la v2 est écrit et ses pièces sont en place                                        |
