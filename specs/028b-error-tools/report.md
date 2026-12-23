# 028b — rapport

| #   | Critère                               | Résultat | Preuve                                                             |
| --- | ------------------------------------- | -------- | ------------------------------------------------------------------ |
| C1  | Refus à la liaison, chacun sa phrase  | réussi   | `real-run.md` ; `error-tracker.test.ts`                            |
| C2  | Projet créé, puis repris sans doublon | réussi   | `real-run.md`                                                      |
| C3  | `ERRORS_DSN` en production seulement  | réussi   | `real-run.md` ; `tools.test.ts`                                    |
| C4  | L'erreur arrive à l'outil et à Pono   | réussi   | `real-run.md`                                                      |
| C5  | L'outil ne répond pas                 | réussi   | outil mis en pause : `real-run.md`                                 |
| C6  | Sans outil, rien ne part ailleurs     | réussi   | `tracker.test.ts` ; après l'arrêt, en réel                         |
| C7  | Ni e-mail ni paramètres d'adresse     | réussi   | `real-run.md` ; `tracker.test.ts`                                  |
| C8  | Arrêter ; compte utilisé gardé        | réussi   | `real-run.md` ; `tools.test.ts`                                    |
| C9  | Application plus ancienne             | réussi   | `signals.test.ts`, `older-fr-1366.webp` ; pas fait en réel         |
| C10 | Liens directs, chat compris           | réussi   | captures ; `connector/signals.test.ts`                             |
| C11 | Clavier, aucun débordement, logos     | réussi   | 9 écrans, 4 largeurs, 2 langues : 0 défaut ; choix fait au clavier |
| C12 | Essai réel avec un vrai GlitchTip     | réussi   | `real-run.md`                                                      |
| C13 | Contrôles, tests, Impeccable, CI      | réussi   | suite verte ; confidentialité et accord à jour ; CI : voir la PR   |

## Dit franchement

- **Sentry n'est pas prouvé de bout en bout** : aucun compte de Sentry n'est à ma disposition. Vérifié : le refus d'un
  faux jeton par le vrai sentry.io, et les chemins, droits et régions dans son schéma publié. GlitchTip, qui
  reprend les mêmes chemins, est prouvé en entier.
- Les erreurs capturées ici viennent du navigateur ; celles du serveur passent par la même fonction, prouvée en 028.
- L'outil reçoit la même erreur une fois en dix minutes au plus, comme Pono : son compte est donc approché.
- Si le code écrit un nom dans un message d'erreur, ce nom arrive chez l'outil. Seules les adresses e-mail sont effacées.
