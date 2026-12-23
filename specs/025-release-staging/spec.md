# 025 — release-staging

## Le validé relu (22 décembre 2026)

- Porte 1 : « oui » → fusion vers `staging`, déploiement, santé (D-005, D-019).
- Chacun publie sur l'hébergeur qu'il a relié, choisi par projet (D-054). Outils : Netlify, Coolify.
- L'agent lira déploiements et journaux du site une fois le site créé (D-056).
- Maquette « Publier » : où publier, version de test, versions. Flux : Décider → **Publier** → Améliorer.
- Webhook plutôt qu'interrogation ; la base doit pouvoir dormir.

## Constat, mesuré ce jour

| Essai réel, dépôt privé                         | Résultat                                              |
| ----------------------------------------------- | ----------------------------------------------------- |
| Netlify, clé de lecture limitée à ce dépôt      | en ligne en 26 s ; variables, reconstruction, webhook |
| Coolify, même principe                          | dépôt lu, variables gardées ; build lent (réseau)     |
| Application de départ servie en production      | impossible aujourd'hui : elle n'a que `vite dev`      |
| Construction en un gestionnaire web standard    | 0,4 s ; servie par Node et par une fonction           |
| Coolify prévient-il à la fin d'un déploiement ? | non, pas par son API                                  |

## Choix

1. **L'hébergeur construit lui-même**, depuis le dépôt. Pono ne garde ni ne transporte de build.
2. **Une clé de lecture par site**, sur ce seul dépôt. L'hébergeur ne reçoit aucun accès au compte GitHub.
3. **La première publication est un clic** (ou une phrase dans le chat). Ensuite, chaque spec acceptée met
   la version de test à jour toute seule.
4. **« Répond » se prouve** : après le « prêt » de l'hébergeur, Pono ouvre l'adresse. Une page en erreur est
   un échec, même si l'hébergeur est content. L'ancienne version reste servie si la construction échoue.
5. **Fin d'un déploiement** : webhook signé quand l'hébergeur en a un (Netlify). Sinon Pono suit ce seul
   déploiement chez l'hébergeur, en mémoire, 30 minutes au plus, sans toucher la base. Regarder la page
   relit aussi l'état ; un redémarrage de Pono reprend les suivis en cours.
6. **Variables** : base de staging, secrets de développement, `APP_URL`, `APP_STAGE=staging`. Réécrites à
   chaque publication ; une variable retirée du projet est retirée chez l'hébergeur. Les secrets de
   production n'y vont jamais.
7. **Version de test hors des moteurs de recherche** (`noindex`), dit à l'écran : l'adresse reste ouverte à
   qui la connaît.
8. **Fichiers de mise en ligne dans le dépôt** (`server.mjs`, `Dockerfile`, `netlify.toml`, une fonction) :
   dans l'application de départ, et en fonctionnalité prête `hosting` pour les projets d'avant. S'il en
   manque, Pono propose la spec qui les ajoute au lieu d'échouer.
9. **Changer d'hébergeur** : la version de test se retire d'abord, par un geste qui dit ce qu'il efface.
   Supprimer le projet la retire aussi, avec ses clés.
10. **Un échec se voit** : « À décider », avec la raison et « Demander la correction », qui propose une spec.
11. La version en ligne vient avec 026 : rien n'en est montré ici, aucun bouton vide.

## Grille UX (Projet → Publier)

| Question de la personne      | Réponse à l'écran                                                  |
| ---------------------------- | ------------------------------------------------------------------ |
| Où est mon application ?     | l'adresse, en premier, à ouvrir                                    |
| Est-ce la dernière version ? | « À jour » ou « N specs acceptées depuis », et les specs contenues |
| Ça avance ?                  | l'étape en cours et depuis quand                                   |
| Ça a échoué, que faire ?     | la raison, l'ancienne version toujours servie ou non, un geste     |
| Qui peut la voir ?           | « toute personne qui a l'adresse », absente des moteurs            |
| Je n'ai rien relié           | un seul geste : relier un hébergeur                                |

## Critères (réussi / échoué)

| #   | Critère                                                                                     |
| --- | ------------------------------------------------------------------------------------------- |
| C1  | Hébergeur choisi, un clic : le site est créé, construit, répond, et son adresse est montrée |
| C2  | Une spec acceptée met la version de test à jour sans autre geste                            |
| C3  | Deux fusions rapprochées : la dernière gagne, l'autre est dite « remplacée »                |
| C4  | Construction en échec ou page en erreur : « Échec », raison, l'ancienne adresse reste       |
| C5  | Reprendre après un échec à mi-création ne crée ni second site ni seconde clé                |
| C6  | La clé donnée à l'hébergeur ne lit que ce dépôt et n'écrit pas                              |
| C7  | Aucun secret de production ni clé dans une réponse, une erreur, le journal                  |
| C8  | Webhook sans bonne signature refusé ; un webhook ne dit pas l'état, il le fait relire       |
| C9  | Aucune requête à la base pendant l'attente                                                  |
| C10 | Fichiers manquants : une spec est proposée, une seule fois                                  |
| C11 | Retirer la version de test, ou supprimer le projet, efface site et clés chez l'hébergeur    |
| C12 | L'agent lit l'état et le journal du seul site de son projet                                 |
| C13 | Dans le chat : publier, connaître l'adresse et l'état                                       |
| C14 | L'application de départ passe ses tests servie comme en production                          |
| C15 | Clavier ; aucun débordement à 1920, 1366, 1024 et 390 px, en français et en anglais         |
| C16 | Essai réel de bout en bout chez Netlify ; chez Coolify si son réseau le permet              |
| C17 | Contrôles, tests, Impeccable, CI ; confidentialité à jour                                   |

## Hors de cette spec

Mise en production, retour arrière et accord de traitement des données (026) ; erreurs après la mise en
ligne (028) ; domaine personnalisé (029) ; Vercel et Cloudflare (un adaptateur chacun, plus tard).
