# 039 — rapport

| #   | Critère                                    | Résultat | Preuve                                                                     |
| --- | ------------------------------------------ | -------- | -------------------------------------------------------------------------- |
| C1  | Lien unique, qui expire, annulable         | réussi   | `members.test.ts` ; `real-run.md`                                          |
| C2  | Le lecteur lit, le contributeur propose    | réussi   | `members.test.ts` ; `real-run.md`                                          |
| C3  | Aucune route du propriétaire ne répond     | réussi   | `members.test.ts` ; `real-run.md` (console et chat)                        |
| C4  | Rien de caché n'apparaît dans une réponse  | réussi   | `members.test.ts`                                                          |
| C5  | Attend le « oui », avec son auteur         | réussi   | `members.test.ts` (niveau « build ») ; `real-decide-fr-1366.webp`          |
| C6  | Accès retiré, refusé à la requête suivante | réussi   | `members.test.ts` ; `real-run.md` ; `refused-fr-390.webp`                  |
| C7  | Capture d'un autre projet refusée          | réussi   | `members.test.ts`                                                          |
| C8  | RLS, export, suppression, confidentialité  | réussi   | `members.test.ts`, `privacy.test.ts` ; pages légales fr et en              |
| C9  | Console et chat, clavier, débordement      | réussi   | 18 états, 4 largeurs, 2 langues : 0 débordement ; Impeccable sans remarque |
| C10 | Essai réel avec deux comptes               | réussi   | `real-run.md` ; second compte créé par la connexion de développement       |
| C11 | Contrôles, tests, CI                       | réussi   | suite verte ; CI : voir la PR                                              |

## Dit franchement

- **Deux vrais comptes GitHub n'ont pas été essayés.** L'application GitHub de développement est privée : seul son
  propriétaire peut s'y connecter. Celle de production devra être publique (034), sinon personne d'invité n'entre.
- **Choix pris sans réponse** : un membre propose, seul le propriétaire décide, car l'agent et l'abonnement sont à lui.
  Laisser un membre dire « oui » serait une autre spec.
- Pono n'envoie pas l'invitation : le propriétaire donne le lien lui-même. La première personne qui l'ouvre et l'accepte entre.
- Une demande réécrite par le propriétaire se lit telle quelle chez les membres.
- Un membre voit l'adresse des sites, staging compris. Il ne voit pas l'aperçu du sandbox.
