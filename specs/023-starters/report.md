# 023 — rapport, critère par critère

| Critère                                                                                      | Résultat   | Preuve                                                                                            |
| -------------------------------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------- |
| C1 Le starter s'installe, se type, se construit dans la CI de Pono, avec les fonctionnalités | réussi     | `packages/starters/starters.test.ts` (install, test, typecheck, build)                            |
| C2 Starter + fichiers de Pono en un commit ; « vide » comme avant ; import sans starter      | réussi     | test « starts from the application starter… » ; essai-023 sur GitHub ; import : `starter: 'none'` |
| C3 FR/EN en haut, logo vers l'accueil, pages légales seulement sur faits                     | réussi     | tests du starter (legal, i18n) ; essai local et aperçu d'essai-023                                |
| C4 Catalogue et consigne pour l'agent ; choix du départ dans le chat et la console           | réussi     | test du travail (fichiers et consigne) ; l'agent a copié les deux fonctionnalités ; preuves 01–02 |
| C5 `emails` n'envoie rien sans clé et le dit ; `contact` n'affirme pas un envoi              | réussi     | tests `email` et `contact` ; preuves 03–05                                                        |
| C6 Console : choix du départ, fr/en, bureau et téléphone, aucun débordement ni texte en dur  | réussi     | preuves 01–02, débordement 0, `check:strings`                                                     |
| C7 Essai réel jusqu'à la PR                                                                  | réussi     | `proofs/real-run.md` (PR #1 d'essai-023, contrôles réussis)                                       |
| C8 CI verte                                                                                  | voir la PR |                                                                                                   |
