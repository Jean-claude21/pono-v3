# 028 — rapport

| #   | Critère                                      | Résultat | Preuve                                                                             |
| --- | -------------------------------------------- | -------- | ---------------------------------------------------------------------------------- |
| C1  | Erreur en ligne → signal → spec, sans compte | réussi   | `real-run.md`                                                                      |
| C2  | Les cinq sortes d'erreur dites               | réussi   | application de départ servie comme en ligne, faux récepteur : `real-run.md`        |
| C3  | Cent fois la même : un signal, une spec      | réussi   | `signals.test.ts`                                                                  |
| C4  | Site qui ne répond plus                      | réussi   | `signals.test.ts` ; pas provoqué en réel                                           |
| C5  | Contrôles rouges des branches communes       | réussi   | `signals.test.ts`, `app.test.ts` ; pas en réel, voir plus bas                      |
| C6  | Trois niveaux                                | réussi   | `signals.test.ts`, `specs.test.ts` ; « proposer » en réel                          |
| C7  | Trois corrections ouvertes au plus           | réussi   | `signals.test.ts` ; refuser une correction = ignorer, vu en réel                   |
| C8  | Réparé quand c'est en ligne ; rouvert        | réussi   | réparé et retour en arrière en réel ; réapparition dans `signals.test.ts`          |
| C9  | Jeton absent, faux, trop d'envois            | réussi   | 401 en réel ; le reste dans `signals.test.ts`                                      |
| C10 | Rien de personnel gardé                      | réussi   | `signals.test.ts` ; en réel, `?email=` absent du signal                            |
| C11 | Une erreur n'est jamais une consigne         | réussi   | citée ligne par ligne : `signals.test.ts` (spec et chat)                           |
| C12 | La base de Pono dort                         | réussi   | zéro requête compté dans `signals.test.ts` ; visite à l'heure pile en réel         |
| C13 | L'application marche sans Pono ; CSRF        | réussi   | `errors.test.ts` ; appel d'un autre site refusé (403)                              |
| C14 | Jeton pour la version en ligne seule         | réussi   | `releases.test.ts` ; absent de la page servie                                      |
| C15 | Projet plus ancien : une spec, une fois      | réussi   | `signals.test.ts`, `not-reported-fr-1366.webp` ; pas fait en réel                  |
| C16 | Chat                                         | réussi   | lecture en réel ; demander et ignorer par les mêmes fonctions que la console       |
| C17 | Clavier, aucun débordement                   | réussi   | 8 écrans, 4 largeurs, 2 langues : 0 défaut ; « voir » et « oui » au clavier        |
| C18 | Essai réel                                   | réussi   | `real-run.md` : de l'erreur au site réparé en 5 min 11 s                           |
| C19 | Contrôles, tests, Impeccable, CI             | réussi   | suite verte ; Impeccable sans constat ; confidentialité et accord à jour ; CI : PR |

## Dit franchement

- Les contrôles rouges de `staging` et `main` arrivent par le webhook du dépôt. Sur la machine d'essai, ce
  webhook n'est pas réglé dans l'application GitHub : ce signal est prouvé par des tests, pas en réel.
- Un site éteint entre deux heures pleines n'est vu qu'à l'heure suivante. C'est voulu : la base et les sites
  ne sont pas interrogés sans cesse.
- Pono retire les adresses e-mail, les jetons et les longs nombres. Si le code de l'application écrit un nom
  dans ses messages d'erreur, ce nom peut arriver chez Pono. C'est écrit dans l'accord de traitement.
- Au premier essai, le vérificateur n'a pas pu juger la page réparée : l'agent ne l'avait pas montrée. La
  demande le dit maintenant ; cette phrase n'a pas encore servi en réel.
- Le compte d'une erreur est approché : chaque application dit la même erreur une fois en dix minutes, et ce
  qui est compté en mémoire depuis l'heure pile se perd si Pono redémarre.
