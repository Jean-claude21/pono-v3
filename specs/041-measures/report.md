# 041 — rapport

| #   | Critère                               | Résultat  | Preuve                                                                                                               |
| --- | ------------------------------------- | --------- | -------------------------------------------------------------------------------------------------------------------- |
| C1  | Relier Umami et PostHog               | en partie | Umami : `real-run.md` ; PostHog et Umami en ligne : `audience.test.ts` avec de fausses réponses                      |
| C2  | Site créé ou repris, jamais un autre  | réussi    | `audience.test.ts`, `tools` ; site créé pour de vrai, reprise testée seulement                                       |
| C3  | Seul le site en ligne envoie          | réussi    | `real-run.md` : version de test, 0 envoi                                                                             |
| C4  | Ni cookie ni stockage                 | réussi    | `real-run.md`                                                                                                        |
| C5  | Les chiffres sont ceux de l'outil     | réussi    | `real-run.md` pour la période en cours ; celle d'avant par `audience.test.ts` : le site d'essai n'avait pas de passé |
| C6  | Source muette, vide ou refusée : dite | réussi    | `measures.test.ts` ; `unread-fr-390.webp`                                                                            |
| C7  | Une mesure ajoutée se montre partout  | réussi    | `measures.test.ts`                                                                                                   |
| C8  | Rien ne lit sans regard ; une heure   | réussi    | `measures.test.ts` ; exception voulue : relire tant qu'aucune visite n'est arrivée                                   |
| C9  | Copie, suppression, pages légales     | réussi    | `privacy.test.ts` ; pages fr et en                                                                                   |
| C10 | Console et chat, clavier, débordement | réussi    | 13 états, 4 largeurs, 2 langues : 0 débordement ; Impeccable sans remarque                                           |
| C11 | Essai réel, mêmes chiffres            | réussi    | `real-run.md`                                                                                                        |
| C12 | Contrôles, tests, CI                  | réussi    | suite verte ; CI : voir la PR                                                                                        |

## Dit franchement

- **PostHog et Umami en ligne n'ont jamais été essayés avec un vrai compte** : aucune clé. Une clé `umami_…` non plus :
  la version auto-hébergée de l'essai n'en donne pas.
- PostHog, sans cookie, compte une personne de nouveau chaque jour. Le nom de sa mesure le dit.
- « Visiteurs touchés par une panne » n'est pas livré : les outils ne le disent pas.
- Les robots qui se déclarent, et les captures de Pono, ne comptent pas. Un robot déguisé en visiteur compte, dans
  l'outil comme dans Pono. Un bloqueur de publicité peut, lui, cacher une vraie visite.
- La spec de mise à niveau d'un projet plus ancien est testée sans agent réel.
- Les membres d'un projet (039) ne voient pas ces chiffres.

## Trouvé en route

- Le logo de Sentry était vide depuis la 028b : corrigé avec ceux d'Umami et de PostHog.
- Lancé sur une adresse locale, Pono demandait à l'hébergeur de l'y prévenir : refus 422, mise en ligne perdue. Il
  interroge maintenant lui-même quand son adresse n'est pas en `https`.
