# 029 — rapport

| #   | Critère                                | Résultat | Preuve                                                                |
| --- | -------------------------------------- | -------- | --------------------------------------------------------------------- |
| C1  | Adresse comprise ou refusée            | réussi   | `releases.test.ts` ; `real-run.md`                                    |
| C2  | Chaque refus a sa phrase               | réussi   | `releases.test.ts` ; tests des deux hébergeurs ; `taken-fr-1366.webp` |
| C3  | Les bons enregistrements               | réussi   | `releases.test.ts`, tests des hébergeurs ; sous-domaine en réel       |
| C4  | État de chaque enregistrement          | réussi   | `releases.test.ts` ; `extra-en-1920.webp`                             |
| C5  | Hébergeur touché une fois, DNS juste   | réussi   | `releases.test.ts`, `netlify.test.ts`                                 |
| C6  | En service seul, code et base intacts  | réussi   | `real-run.md` ; `releases.test.ts`                                    |
| C7  | L'ancienne adresse répond              | réussi   | `real-run.md`, Netlify et Coolify                                     |
| C8  | Heure pile, sept jours, sinon rien     | réussi   | `releases.test.ts` ; l'heure pile n'a pas été attendue en réel        |
| C9  | Reprise après un redémarrage           | réussi   | `real-run.md`                                                         |
| C10 | Revenir ignore le changement d'adresse | réussi   | `releases.test.ts`                                                    |
| C11 | Retirer                                | réussi   | `real-run.md` ; `releases.test.ts`                                    |
| C12 | Un autre compte ne lit ni ne change    | réussi   | `releases.test.ts`                                                    |
| C13 | Chat                                   | réussi   | `real-run.md` ; `connector/release.test.ts`                           |
| C14 | Clavier, aucun débordement             | réussi   | 10 états, 4 largeurs, 2 langues : 0 défaut ; gestes faits au clavier  |
| C15 | Vrai nom, vrai certificat, retiré      | réussi   | `real-run.md`                                                         |
| C16 | Contrôles, tests, Impeccable, CI       | réussi   | suite verte ; Impeccable sans remarque ; CI : voir la PR              |

## Dit franchement

- **Un domaine entier avec son « www » n'est pas prouvé de bout en bout** : seul un sous-domaine l'est. Vérifié chez
  Netlify : les deux noms sont acceptés en un seul changement. Le certificat pour les deux ne l'est pas.
- Chez Coolify, les appels et le certificat sont prouvés, mais pas en passant par la console de Pono.
- Netlify n'accepte que trois changements de domaine par heure pour tout le compte : Pono le dit et recommence.
- Chez Coolify, si l'adresse principale commence par « www », les deux noms répondent sans redirection.
- Après sept jours, ou une fois en service, Pono ne relit plus le DNS. Un site qui ne répond plus est signalé (028).
