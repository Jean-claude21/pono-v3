# 025 — rapport

| #   | Critère                                    | Résultat | Preuve                                                                   |
| --- | ------------------------------------------ | -------- | ------------------------------------------------------------------------ |
| C1  | Un clic : créé, construit, répond          | réussi   | `real-run.md` : 33 s                                                     |
| C2  | Une spec acceptée met à jour               | réussi   | `real-run.md` : 36 s ; `releases.test.ts`                                |
| C3  | La dernière fusion gagne                   | réussi   | `releases.test.ts` ; pas provoqué en réel                                |
| C4  | Échec dit, ancienne adresse servie         | réussi   | `real-run.md`, `failed-fr-1366.webp`                                     |
| C5  | Reprise sans second site ni seconde clé    | réussi   | `releases.test.ts`                                                       |
| C6  | Clé en lecture, pour ce dépôt              | réussi   | `real-run.md`, `app.test.ts`                                             |
| C7  | Aucun secret visible                       | réussi   | `releases.test.ts`                                                       |
| C8  | Webhook sans signature refusé              | réussi   | `releases.test.ts`, `netlify.test.ts`                                    |
| C9  | Aucune requête à la base pendant l'attente | réussi   | `releases.test.ts`                                                       |
| C10 | Fichiers manquants : une spec, une fois    | réussi   | `releases.test.ts` ; pas fait en réel                                    |
| C11 | Retrait et suppression effacent tout       | réussi   | `real-run.md`                                                            |
| C12 | L'agent lit le seul site de son projet     | réussi   | `releases.test.ts` ; l'agent n'en a pas eu besoin en réel                |
| C13 | Publier et connaître l'état dans le chat   | réussi   | `release.test.ts` ; état lu en réel, publication par la console          |
| C14 | L'application de départ passe ses tests    | réussi   | `starters.test.ts`                                                       |
| C15 | Clavier, aucun débordement                 | réussi   | 8 états, 4 largeurs, 2 langues : 0 défaut ; échec et retrait au clavier  |
| C16 | Netlify de bout en bout ; Coolify          | partiel  | Netlify réussi ; Coolify non terminé, réseau du serveur (`real-run.md`)  |
| C17 | Contrôles, tests, Impeccable, CI           | réussi   | suite verte ; Impeccable sans constat ; confidentialité à jour ; CI : PR |

## Dit franchement

- Netlify ajoute sa pastille « Powered by Netlify » aux sites d'un compte gratuit. Pono n'y peut rien.
- En cas d'échec, l'API de Netlify ne donne qu'une phrase, pas le journal complet. L'agent refait la
  construction dans son sandbox pour trouver la cause ; c'est ce qu'il a fait.
- L'essai réel a trouvé trois défauts invisibles aux tests : deux versions dites « En ligne », un message
  d'échec trompeur au retrait, et une clé dont le calcul bloquait le serveur. Tous corrigés.
- Une spec dont l'agent n'est plus relié passe à un agent relié. Un agent relié dont l'abonnement a pris
  fin reste choisi tant qu'il n'est pas retiré dans Connexions.
