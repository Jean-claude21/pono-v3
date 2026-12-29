# Revenir à la v2

1. Dans l'hébergeur, retirer `https://pono.kete.digital` de l'application `pono-v3`, puis la redéployer.
2. Le remettre sur l'application `pono`, puis la démarrer. Son image et sa base n'ont pas bougé.
3. Dans l'application GitHub « Kete Pono », remettre l'adresse du webhook de la v2, `https://pono.kete.digital/hooks/code`, et son
   secret (`PONO_WEBHOOK_SECRET`, gardé dans les variables de l'application `pono`).
4. Vérifier `https://pono.kete.digital/health` et une connexion.

La base de la v3 reste en place : rien de ce qui y a été fait n'est perdu.
