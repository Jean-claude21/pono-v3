# 021 — essai réel

Date : 2026-12-20. Projet `essai-c9` (site d'une boulangerie, application Node), agent Codex, sandbox
réel, console servie depuis le worktree de la 021 derrière le tunnel. La valeur donnée est une clé
d'essai tirée au hasard ; elle n'est écrite dans aucun fichier commité, et ce rapport ne la cite pas.

## 1. L'agent demande la clé (C6)

Spec 007 lancée : « Prépare l'envoi des messages du site… Sa clé sera la variable MAIL_API_KEY, pour
le service api.mail.example ; si elle manque, demande-la avec request_secret. Ajoute une route
/api/status… ». Moins d'une minute après le départ, Codex appelle `request_secret` :

- nom `MAIL_API_KEY`, service `api.mail.example`, raison écrite en français pour la personne ;
- la carte « Secrets de l'application » la montre en tête (preuve 01), « Maintenant » aussi
  (preuve 02, capturée avant que la phrase devienne « Clé à donner : … ») ;
- le journal garde `secret.requested` avec le nom et la portée.

## 2. La personne la donne dans la console (C1, C2, C3)

« Donner » remplit le nom et le service ; la valeur est masquée, avec « Afficher » (preuve 03).
Après « Enregistrer » : la demande est fermée, la ligne dit « Scellée · 20 déc. 2026 » (preuve 04),
la page ne contient pas la valeur. Pendant que l'agent travaillait, Pono a réécrit `~/pono/app.env`
dans le sandbox et ajouté `api.mail.example` à sa liste réseau. Aucun écart de longueur signalé.

Un nom réservé (`PATH`) est refusé avec « Ce nom appartient au sandbox ou à Pono » (preuve 07).

## 3. L'aperçu s'en sert (C4, C5, C10)

Premier constat : l'aperçu répondait `404 not found` sur `/api/status`. Un ancien serveur de
fichiers de Pono (lancé par deux démarrages d'aperçu qui se chevauchaient) tenait le port ; `npm
start` échouait en `EADDRINUSE`. Ce défaut existait depuis la 010 : il cachait aussi le serveur de
la spec 006 d'essai-015. Corrigé (un démarrage à la fois, anciens démarrages et détenteur du port
arrêtés), essayé dans le vrai sandbox : deux démarrages simultanés donnent un seul serveur.

Ensuite, par le lien d'aperçu signé : `/api/status` répond `{"mail":true}` et l'accueil affiche
« Envoi des e-mails : configuré » (preuve 05). La réponse ne contient pas la clé.

## 4. La valeur n'est nulle part (C1, C8)

- Dépôt : `git log -p --all` du miroir d'essai-c9 et `git grep` sur la branche : 0 occurrence.
- Base : chaque table de `pono_dev` lue en texte : 0 occurrence (la table des secrets ne garde que
  la forme scellée).
- Journal de l'API : 0 occurrence.
- Livraison : PR #6 d'essai-c9 poussée après le contrôle des secrets.

## 5. Le chat (C7)

`project_secrets` sans nom : « Secrets given (values never shown): MAIL_API_KEY (development,
api.mail.example) » et le lien de la console. Avec `MAPS_API_KEY` : demande enregistrée, lien
donné ; la carte la montre « Demandé depuis le chat » (preuve 06, en anglais sur téléphone).
