# 038f — mcp-tools

## Le validé relu (22 décembre 2026)

- « MCP d'abord, clé d'API sinon. » L'agent utilise les outils que la personne a reliés.
- La clé n'entre jamais dans le sandbox : tout passe par le relais de Pono.
- Avant P4. Suite de 038d (comptes reliés) et 038e (skills).

## Constat, mesuré ce jour

Neon, Netlify, Resend et Coolify ont chacun un MCP officiel, qui accepte la clé déjà reliée. Mais cette
clé ouvre **tout le compte** : les autres projets, les mots de passe des bases, les e-mails reçus par
d'autres clients, « tout redéployer ». « Lecture seule » ne protège pas : `get_connection_string` et
`list-emails` sont des lectures.

## Choix

1. **Une liste choisie, pas le MCP entier.** Pour chaque outil, Pono nomme les quelques gestes utiles à
   l'agent. Leurs textes sont ceux de Pono : un outil qui change ses descriptions ne parle pas à l'agent.
2. **Le projet est imposé par Pono**, jamais donné par l'agent : la base de staging du projet, le domaine
   d'envoi choisi. Une valeur envoyée par l'agent pour un autre projet est ignorée.
3. **Lecture seulement.** Écrire dans la base passe par les migrations du dépôt ; publier passe par 025.
4. **Même porte que `look`** : le relais MCP de Pono, avec le laissez-passer du travail.
5. **Ouvert par défaut, visible, coupable** : dans Projet → Outils, chaque outil dit ce que l'agent peut y
   lire, avec un interrupteur.
6. **Hébergement** : les déploiements et journaux demandent un site. Ils viennent avec 025, qui le crée. En
   attendant, seule la documentation de Netlify est offerte, et l'écran ne promet rien pour Coolify.
7. Les bases tenues sur le compte de Pono ne sont pas concernées : l'agent y a déjà sa branche.

## Gestes offerts

| Outil   | Geste                             | Limité à                      |
| ------- | --------------------------------- | ----------------------------- |
| Neon    | tables, structure d'une table     | base de staging du projet     |
| Neon    | requêtes lentes, diagnostic       | base de staging du projet     |
| Neon    | chercher et lire la documentation | texte public                  |
| Resend  | état du domaine d'envoi           | domaine choisi pour le projet |
| Netlify | guide de code officiel            | texte public                  |

## Grille UX

| Question de la personne                  | Réponse à l'écran                                       |
| ---------------------------------------- | ------------------------------------------------------- |
| Mon agent peut-il toucher à mon compte ? | « Ton agent peut lire ici : … » sur la ligne de l'outil |
| Voit-il ma clé, mes autres projets ?     | « Jamais ta clé, ni tes autres projets »                |
| Et si je ne veux pas ?                   | un interrupteur, gardé par projet                       |

## Critères (réussi / échoué)

| #   | Critère                                                                             |
| --- | ----------------------------------------------------------------------------------- |
| C1  | L'agent ne voit que les gestes des outils choisis et ouverts dans son projet        |
| C2  | Un identifiant d'un autre projet envoyé par l'agent n'est jamais transmis           |
| C3  | Un geste hors de la liste est refusé, même s'il existe chez l'outil                 |
| C4  | Aucune clé dans une réponse, une erreur, un journal ou le sandbox                   |
| C5  | L'interrupteur coupe à l'appel suivant, sans attendre un nouveau travail            |
| C6  | Outil muet, lent ou clé refusée : une phrase à l'agent, le travail continue         |
| C7  | Une réponse très longue est coupée, et le dit                                       |
| C8  | La console dit ce que l'agent peut lire ; le chat aussi                             |
| C9  | Clavier ; aucun débordement à 1920, 1366, 1024 et 390 px, en français et en anglais |
| C10 | Essai réel : un vrai agent lit les tables par Neon et l'état du domaine par Resend  |
| C11 | Contrôles, tests, Impeccable, CI ; confidentialité à jour                           |
