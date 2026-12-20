# 017 — écrire la spec : critères et tâches montrés avant le code

Date : 2026-12-20. Dépend de : 009, 011, 012, 015. Phase P1 (méthode). Reprend la correction C7
validée le 17 décembre (`pono-strategie/v3/evolutions-v3.md`) : « la spec et ses critères sont
montrés avant le code, validés par la personne ou par son autonomie ». Reprend D-027 : ce qu'une
bonne spec doit contenir est écrit dans la **méthode** (section `spec`), pas dans le code.

## Ce qui a été validé (relu avant d'écrire)

| Validé                                                                                  | Où                | Repris ici                                             |
| --------------------------------------------------------------------------------------- | ----------------- | ------------------------------------------------------ |
| Une spec = une branche = une PR ; les étapes dans `tasks.md`                            | C1, 17 décembre   | `specs/<branche>/spec.md` et `tasks.md` dans la PR     |
| Spec et critères montrés avant le code                                                  | C7, 17 décembre   | écran « spec à valider » dans le chat et la console    |
| La méthode est une donnée ; 017 ajoute sa section                                       | D-027, ROADMAP P1 | section `spec` dans `MethodFile`, six méthodes de base |
| Assistant d'abord : la parole de la personne dans le chat valide, Pono ne bloque jamais | mémoire           | les écarts à la méthode sont dits, jamais refusés      |
| « Limite d'usage atteinte » au lieu de « rien poussé »                                  | constat 016       | spec, chat, console, feuille de route                  |

## Grille UX

| Personne / moment                          | Avant la 017                                      | Après la 017                                                                                  |
| ------------------------------------------ | ------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| « Ajoute une page contact »                | l'agent part, critères facultatifs, rien à relire | l'assistant propose la spec (titre, critères, tâches) ; écran « spec à valider » avec « Oui » |
| Personne pressée                           | —                                                 | « vas-y » dans le chat suffit : l'assistant lance avec la spec qu'il a montrée                |
| Personne prudente                          | elle découvre ce qui a été fait à la fin          | elle lit les critères avant ; ils reviennent dans la PR et à la relecture                     |
| Développeur                                | pas de `tasks.md`                                 | `specs/NNN-…/spec.md` et `tasks.md` dans la PR, tâches cochées par l'agent                    |
| Méthode exigeante (deux critères au moins) | rien ne le dit                                    | Pono dit l'écart en une phrase à l'assistant, sans refuser                                    |
| Limite d'usage de l'agent atteinte         | « le dernier travail n'a rien poussé »            | « limite d'usage atteinte, reprise possible à 02:10 »                                         |
| Téléphone                                  | —                                                 | l'écran et la page de la spec se lisent à 390 px                                              |

## Critères (écrits avant l'exécution)

| #   | Critère             | Réussi si                                                                                                                                                |
| --- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Section de méthode  | `MethodFile` accepte une section `spec` (critères min et max, tâches min et max, règles d'écriture) ; une section fausse est dite en une phrase          |
| C2  | Méthodes de base    | Les six méthodes de base ont leur section `spec`, sans problème ; aucune règle de spec dans le code                                                      |
| C3  | Écarts              | Une spec proposée ou lancée est comparée à la section `spec` de la méthode du projet ; chaque écart est dit en une phrase ; rien n'est refusé            |
| C4  | Tâches              | Une spec garde ses tâches (20 au plus) ; l'API, la console et le chat les rendent                                                                        |
| C5  | Chat, avant le code | `propose_spec` rend l'écran « spec à valider » (titre, demande, critères, tâches, « Oui ») ; « Oui » passe par `decide` ; consigne de l'assistant à jour |
| C6  | Console             | La page de la spec montre critères et tâches ; une spec proposée se valide d'un clic                                                                     |
| C7  | Agent               | L'agent reçoit les tâches et écrit `specs/<branche>/spec.md` et `tasks.md`, puis coche les tâches faites                                                 |
| C8  | PR                  | Le texte de la PR de Pono dit « tâches cochées n sur m » lu dans `tasks.md`, sans bloquer                                                                |
| C9  | Limite d'usage      | Une spec arrêtée par la limite d'usage le dit, avec l'heure de reprise quand elle est connue (console, chat, feuille de route)                           |
| C10 | Textes              | fr et en par paraglide ; aucun texte en dur                                                                                                              |
| C11 | Essai réel          | Sur un vrai projet : spec proposée depuis le chat avec critères et tâches, validée par « oui », PR avec `spec.md`, `tasks.md` cochés et CI verte         |
| C12 | CI                  | Job `check` vert sur la PR                                                                                                                               |

Hors champ : la validation par l'autonomie (035) ; la relecture en captures et le vérificateur
séparé (018) ; la reprise automatique à la fin de la limite d'usage (037).
