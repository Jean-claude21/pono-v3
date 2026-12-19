# 013b — correctifs de l'essai E8 : ce que les vrais assistants ont montré

Date : 2026-12-19. Dépend de : 007 à 013. Origine : l'essai E8 avec ChatGPT (spec 002 d'essai-011,
projet boulangerie). Aucune fonction nouvelle : chaque point est un défaut vu en vrai.

## Ce que chacun gagne

- **La personne** voit l'état réel de sa spec dans le chat, un aperçu lisible, des titres propres, et
  un agent qui reçoit toute la spec quand elle demande un changement.
- **L'agent** peut lancer et tester son application sans refus à tort.
- **L'auteur** ne peut plus commiter un fichier de secrets par erreur.

## Défauts vus en E8

| Défaut                                                                                                                     | Vu dans l'essai            |
| -------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| L'écran disait « L'agent travaille » pour une spec bloquée                                                                 | spec 002, agent en échec   |
| Un jeton posé dans `pono-v3/claude.env` n'était pas ignoré par Git                                                         | nouveau jeton Claude       |
| La relance n'envoyait que la phrase du chat ; l'agent : « le texte de la spec n'est pas dans le dépôt »                    | spec 002, relance          |
| Les quotas de l'ancien abonnement restaient affichés après un nouveau jeton                                                | page Agents                |
| La règle a refusé l'écriture de `server.js` (le mot `curl` et `http://x` dans le texte) : l'agent n'a pas pu tester        | boulangerie 001            |
| L'aperçu dans le chat s'affichait sans style ni images (cookie `SameSite=Lax` refusé dans un cadre), puis « Link expired » | boulangerie 001, essai-011 |
| Une vérification sans commit laissait la spec « bloquée », sans « Oui » ; l'écran d'aperçu restait vide                    | boulangerie 001, relances  |
| La règle refusait `curl localhost:3107/…` (adresse locale sans `http://`) et un `\n` écrit dans `curl -w`                  | boulangerie 001, relances  |
| L'assistant annonçait « valable une heure » alors que le sandbox se met en pause                                           | essai-011                  |
| Titre « Lancer la première spec avec Claude Code : créer… » : la consigne à Pono dans le titre                             | boulangerie 001            |

## Critères (écrits avant l'exécution)

| #   | Critère             | Réussi si                                                                                                                                                                                                    |
| --- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | Spec bloquée        | L'écran du chat montre « L'agent est bloqué » (point rouge) quand la porte est `stuck`                                                                                                                       |
| C2  | Secrets ignorés     | Un fichier `*.env` à la racine du dépôt est ignoré par Git                                                                                                                                                   |
| C3  | Spec redonnée       | Sur « change », l'agent reçoit numéro, titre, demande de départ et critères, en plus de la phrase                                                                                                            |
| C4  | Quotas frais        | Relier un nouveau jeton efface les quotas gardés pour cet agent                                                                                                                                              |
| C5  | Règle juste         | Écrire un fichier contenant `curl` ou une adresse est permis ; `curl http://localhost:3000` et `curl localhost:3107/x` permis ; `curl https://exemple.com`, `wget http://x/a`, `… \| curl https://…` refusés |
| C6  | Aperçu lisible      | L'écran d'aperçu n'a plus de cadre : dernières captures en grand, bouton « Ouvrir le site » (nouvel onglet)                                                                                                  |
| C7  | Lien honnête        | Le texte rendu à l'assistant dit que le lien vit tant que l'application tourne et comment en avoir un autre                                                                                                  |
| C8  | Titres propres      | Les outils disent à l'assistant d'écrire la demande seule, sans consigne à Pono ni nom d'agent                                                                                                               |
| C9  | Essai réel          | Boulangerie relancée depuis ChatGPT : aucun refus de la règle à tort, écran d'aperçu lisible, spec redonnée                                                                                                  |
| C10 | CI verte            | Job `check` vert sur la PR                                                                                                                                                                                   |
| C11 | Relance sans commit | Une relance qui finit sans nouveau commit, sur une spec qui a déjà sa PR, revient « À relire » (« Oui » possible) ; sans PR, elle reste « bloquée »                                                          |
| C12 | Captures gardées    | Si le dernier travail n'a montré aucune étape, les écrans montrent les captures du travail précédent                                                                                                         |

Hors champ, prévu en 018 quality-loop : navigateur dans le sandbox pour que l'agent se capture et se
relise (le sandbox n'a aujourd'hui ni navigateur ni accès au site de Playwright, vérifié le 2026-12-19).
