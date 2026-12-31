# 068 — Rapport

| N°  | Verdict  | Preuve                                                                                                                            |
| --- | -------- | --------------------------------------------------------------------------------------------------------------------------------- |
| C1  | réussi   | `pnpm audit --prod` : « No known vulnerabilities found » (trois alertes graves avant)                                             |
| C2  | réussi   | Images témoins faites avec 0.34.5 puis 0.35.6 : mêmes dimensions, même format, écart moyen de 0,000                               |
| C3  | réussi   | Image tournée redressée, aucune métadonnée dans le résultat                                                                       |
| C4  | réussi   | Un fichier qui n'est pas une image est refusé, par la suite existante                                                             |
| C5  | en cours | Suite locale verte ; trois tests Git avaient dépassé 60 s sous la charge, relancés seuls : 23 sur 23. CI et serveur : à la fusion |
