# 038d — connected-tools

## Le validé relu (22 décembre 2026)

- Chacun relie **ses** comptes, rangés par catégorie, et choisit par projet : l'un sur Netlify,
  l'autre sur Coolify. L'hébergement n'est plus une question ouverte.
- Plusieurs comptes du même outil. Les outils auto-hébergés comptent autant que les autres : une
  adresse et une clé. Pono teste l'adresse et refuse son réseau interne.
- Pono connaît des catégories, pas des marques : ajouter un outil, c'est écrire un adaptateur.
- Netlify, Coolify et Neon d'abord. Le paiement est mis de côté.
- Clé API pour ce que Pono fait seul. Les clés sont scellées et n'entrent pas dans le sandbox.
- Maquette : Connexions → Outils ; Projet → Outils. Aucun bouton vide.

## Constat

Un projet a sa base chez Pono, sans choix. Aucun compte d'hébergement ne peut être relié, donc rien ne
peut être publié. Pour les e-mails, la personne crée une clé chez son fournisseur et la copie dans
chaque projet : quatre projets d'essai attendent la même clé.

## Ce que fait chaque catégorie, dès cette spec

| Catégorie       | Outils           | Effet du choix dans un projet                                          |
| --------------- | ---------------- | ---------------------------------------------------------------------- |
| Hébergement     | Netlify, Coolify | gardé pour la mise en ligne (025), avec l'équipe ou le serveur         |
| Base de données | Neon             | les bases du nouveau projet sont créées sur le compte de la personne   |
| E-mails         | Resend           | Pono crée une clé d'envoi propre au projet et la donne à l'application |

Sentry et GlitchTip arrivent avec 028, PostHog et Umami avec 041 : là où leur choix sert.

## Choix

1. **Relier, c'est d'abord essayer** : la clé est testée chez l'outil avant d'être gardée. L'écran
   montre alors le nom du compte. Une clé refusée, trop limitée, ou une adresse muette est dite telle.
2. **Adresse à soi** : `https` seulement, sinon la clé voyagerait en clair. L'adresse est contrôlée à
   la connexion même, et aucune redirection n'est suivie avec la clé.
3. **Choix par projet** avec le lieu : équipe, serveur, organisation. Un seul lieu est pris d'office.
4. **La base se choisit à la création** et ne change plus : la changer déplacerait des données.
5. **E-mails** : la clé reliée reste chez Pono. L'application reçoit une clé qui ne sait qu'envoyer,
   depuis le domaine choisi. Changer d'avis ou effacer le projet la supprime.
6. **Un outil utilisé ne se retire pas** : l'écran nomme les projets. Sa clé, elle, se remplace.
7. **Dans le chat** : l'assistant voit les outils d'un projet et donne le lien ; jamais une clé.
8. **Vérifier** est un bouton. Aucune tâche ne réveille la base.
9. **Le MCP d'un outil pour l'agent** est une spec à part (038f) : sa clé doit passer par le relais de
   Pono, sans entrer dans le sandbox. À faire avant P4.

## Grille UX

| Question de la personne         | Réponse à l'écran                                     |
| ------------------------------- | ----------------------------------------------------- |
| Qu'est-ce que je peux relier ?  | Connexions → Outils, par catégorie, avec le vrai logo |
| Où trouver la clé ?             | le lien exact, et les droits à cocher                 |
| Est-ce que ça marche ?          | le nom du compte et la date du dernier essai          |
| Où est-ce utilisé ?             | les projets, sous chaque compte                       |
| Et pour ce projet ?             | Projet → Outils : une ligne par catégorie, un choix   |
| Que se passe-t-il si j'arrête ? | la phrase avant le bouton                             |

## Critères (réussi / échoué)

| #   | Critère                                                                                   |
| --- | ----------------------------------------------------------------------------------------- |
| C1  | Une clé est testée avant d'être gardée ; refusée, limitée ou injoignable : trois messages |
| C2  | Deux comptes du même outil, chacun avec son nom                                           |
| C3  | Aucune route, aucun journal ni aucune copie des données ne rend une clé                   |
| C4  | Une adresse privée, en `http`, ou qui redirige est refusée, même par son nom de domaine   |
| C5  | Un outil n'est visible et utilisable que par son compte                                   |
| C6  | Deux projets choisissent deux hébergeurs différents                                       |
| C7  | Un projet créé avec la base de la personne : ses bases et ses branches utilisent sa clé   |
| C8  | Un projet existant garde sa base ; la changer est refusé                                  |
| C9  | Choisir l'e-mail donne à l'application une clé d'envoi ; arrêter la supprime              |
| C10 | Un outil utilisé ne se retire pas et dit où il sert ; sa clé se remplace                  |
| C11 | Le chat dit les outils d'un projet et donne le lien                                       |
| C12 | Clavier ; aucun débordement à 1920, 1366, 1024 et 390 px, en français et en anglais       |
| C13 | Essai réel avec de vrais comptes : Netlify, Coolify, Neon, Resend                         |
| C14 | Contrôles, tests, Impeccable, CI ; page de confidentialité à jour                         |
