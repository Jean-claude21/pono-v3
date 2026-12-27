# 063 — claude-sign-in

## Le validé relu

- L'auteur ne veut plus de jeton à copier depuis son ordinateur : une personne novice n'installera pas Claude Code (27 décembre 2026).
- Un projet reste un sandbox, et une personne en ouvre autant qu'elle veut. La connexion se fait donc une fois par projet.
- Les minutes et les limites de l'abonnement restent celles de la personne.

## Constat

- Pono garde le jeton d'abonnement (D-014) et le relaie (D-016). Les règles de Claude interdisent à un produit de collecter, garder ou faire
  transiter ces jetons. Elles permettent à la personne de se connecter elle-même dans Claude Code non modifié, même hébergé.
- Essayé dans un vrai sandbox le 27 décembre : `claude auth login` donne un lien à ouvrir, puis attend un code. Le réseau du sandbox bloque
  aujourd'hui les adresses de Claude.

## Choix

1. **« Se connecter avec Claude » dans le projet.** Pono lance la commande officielle dans le sandbox, montre le lien et un champ pour le code.
2. **Le jeton naît et reste dans le sandbox.** Pono ne le lit pas, ne le garde pas, ne l'écrit dans aucun journal. Le code à usage unique passe
   vers la commande et n'est pas gardé.
3. **Claude Code parle directement à Claude** : plus de relais ni de laissez-passer de modèle pour lui. Le laissez-passer reste pour les outils.
4. **Le réseau s'ouvre aux seules adresses de Claude nécessaires**, trouvées par l'essai, et rien d'autre.
5. **Pono demande l'état à la commande officielle**, au démarrage d'un travail et à l'ouverture de l'écran, jamais en boucle.
6. **Le jeton collé reste accepté tant que le nouveau chemin n'est pas prouvé**, puis il disparaît et les jetons gardés sont effacés.
7. **La relecture, la sécurité et le juge** utilisent la même connexion du projet.

## Ce que cela change pour la sécurité

L'agent peut lire la connexion dans son sandbox, ce qui était impossible avec le relais (preuve E3). Ce qui limite le risque : réseau fermé, dépôt
sans accès, une connexion par projet, déconnexion en un geste. La conversation, les journaux et le dépôt ne doivent jamais la contenir.

## À trancher avant d'ouvrir au public

Les règles ne disent pas si piloter Claude Code par un adaptateur ACP, ou transmettre le code de connexion par l'écran de Pono, reste dans ce
qui est permis. Question à poser à Anthropic, avec l'accord sur ses conditions commerciales.

## Hors de cette spec

OpenCode, Codex par lien et code, une clé Gemini.

## Critères (réussi / échoué)

| #   | Critère                                                                                              |
| --- | ---------------------------------------------------------------------------------------------------- |
| C1  | depuis un téléphone, sans rien installer, la personne se connecte à Claude pour un projet            |
| C2  | un code faux, périmé ou un abandon : la raison est dite, on recommence sans casser le sandbox        |
| C3  | aucun jeton dans la base, les journaux, les réponses de l'API, la conversation ou le dépôt           |
| C4  | un vrai agent construit une petite demande avec cette connexion, relecture et vérification comprises |
| C5  | la connexion tient après une pause et un réveil du sandbox ; sa date de fin est montrée              |
| C6  | connexion absente ou finie : le travail ne démarre pas, et l'écran comme le chat disent quoi faire   |
| C7  | « Se déconnecter » retire la connexion du sandbox ; supprimer le projet aussi                        |
| C8  | seules les adresses de Claude nécessaires sont ouvertes en plus ; une autre adresse reste bloquée    |
| C9  | un projet dont le jeton était collé continue de marcher jusqu'à sa nouvelle connexion                |
| C10 | français et anglais, 390 et 1920 px, sans débordement                                                |
