# 037 — rapport

| #   | Critère                                                                   | Résultat                 | Preuve                                                                                                        |
| --- | ------------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------- |
| C1  | L'autre agent libre continue aussitôt, spec et demande interrompue reçues | réussi                   | `specs.test.ts` ; réel : 31 s puis 31 s                                                                       |
| C2  | Heure pile après la première levée, reprise à cette heure                 | réussi                   | `specs.test.ts` ; réel : levée 01 h 55, prévue 02 h 00, travail créé à 02:00:34                               |
| C3  | Une seule minuterie, aucune sans spec limitée, relue au démarrage         | réussi                   | `alarm.test.ts` ; réel : API redémarrée à 01 h 46, reprise à l'heure                                          |
| C4  | Deux reprises simultanées : une seule passe                               | réussi                   | `specs.test.ts`                                                                                               |
| C5  | Cinq reprises ou date inconnue : « À décider » et un e-mail ; sinon rien  | réussi                   | `specs.test.ts`, `inbox.test.ts` ; réel : absente de l'accueil pendant l'attente                              |
| C6  | Fichiers non enregistrés gardés ; un secret ne bloque pas les commits     | réussi                   | `changes.test.ts` avec un vrai git ; réel : commit « Unfinished work… » repris par Claude                     |
| C7  | Travail coupé avec PR : « en cours », puis « à relire » à la livraison    | réussi                   | `specs.test.ts` ; réel : PR 13 d'essai-j2                                                                     |
| C8  | « changer » annule la reprise prévue et prend un agent libre              | réussi                   | `specs.test.ts`                                                                                               |
| C9  | fr et en, bureau et téléphone, sans débordement                           | réussi                   | 16 vues à 0 px ; `proofs/` ; Impeccable : aucun constat                                                       |
| C10 | Essai réel                                                                | réussi, avec une réserve | `proofs/real-run.md` : la limite est provoquée, le reste est réel                                             |
| C11 | Le bilan reçoit les commentaires de décision                              | réussi                   | `specs.test.ts`, `review.test.ts` ; réel : bilan de la 017 d'essai-j2, la parole de la personne est respectée |
| C12 | Contrôles et suite                                                        | réussi                   | `pnpm check` 0 ; 289 réussis, 1 ignoré, puis 40 sur les parties retouchées ; CI de la PR                      |

## Trouvé pendant l'essai et corrigé

1. La reprise ne redonnait que la spec : un « changer » en cours était oublié et l'agent finissait en
   22 secondes sans rien faire. La demande interrompue suit désormais.
2. Le bilan de 015 proposait de défaire une correction acceptée par la personne (choix 10).

## Reste

- Le budget par boucle attend les réglages de 035.
- La limite rencontrée par le vérificateur lui-même n'est pas rejouée : la personne relit alors les
  critères, comme avant. Il choisit seulement un agent libre au départ.
