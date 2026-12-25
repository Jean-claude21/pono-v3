# Rapport

Essai du 25 décembre 2026 : vraie console et vraie API locales, avec un petit serveur protégé écrit pour l'essai (`notes.example`).

| #   | Résultat | Preuve                                                                                                         |
| --- | -------- | -------------------------------------------------------------------------------------------------------------- |
| C1  | réussi   | `door-l.webp` : le site est nommé, le bouton y mène                                                            |
| C2  | réussi   | `linked-l.webp` ; test : un projet l'ouvre à son agent, l'appel passe                                          |
| C3  | réussi   | `refused-l.webp` ; tests : refus, délai, lien rejoué, autre personne, autre émetteur                           |
| C4  | réussi   | tests : deux appels ensemble, un seul renouvellement ; à l'écran : jeton refusé, renouvelé                     |
| C5  | réussi   | `ended-l.webp` ; test : se reconnecter garde le projet                                                         |
| C6  | réussi   | tests ; à l'écran avec le vrai serveur de GitHub : « demande une clé »                                         |
| C7  | réussi   | test : réponses, journal, texte de l'agent ; adresse privée refusée ; accès rendu au retrait                   |
| C8  | réussi   | lecture seule chez Linear, Notion et Sentry : tout ce que Pono exige y est ; GitHub n'a pas l'inscription auto |
| C9  | réussi   | 1920, 1366, 1024 et 390 px, clair et sombre, français et anglais, sans débordement ; parcours au clavier       |

## Trouvé par l'essai

Le lien « Continuer » ne recevait pas le focus. Corrigé.

## Pas prouvé

Une connexion menée jusqu'au bout chez Linear ou Notion : il faut le compte d'une personne.
