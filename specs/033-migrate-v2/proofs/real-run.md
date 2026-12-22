# 033 — essai à blanc réel (21 décembre 2026)

Base de la v2 de production lue dans une transaction en lecture seule ; v3 = base locale
`pono_dev`. Commande : `V2_DATABASE_URL=… DATABASE_URL=… pnpm --filter @pono/server migrate:v2`
(adresses non écrites ici).

```text
account Jean-claude21: v3 account present
  project mihoney (Jean-claude21/mihoney): to import (022 path)
  project site-cabinet (Jean-claude21/site-cabinet): to import (022 path); hosted on netlify by the v2, to take back after 025
  project cabinet-test (Jean-claude21/cabinet-test): to import (022 path)
  project test-gabarit-5 (Jean-claude21/test-gabarit-5): to import (022 path)
  project test-gabarit-6 (Jean-claude21/test-gabarit-6): to import (022 path)
  project test-gabarit-6b (Jean-claude21/test-gabarit-6b): to import (022 path)
  project atelier-fil-d-or (Jean-claude21/atelier-fil-d-or): to import (022 path); hosted on netlify by the v2, to take back after 025
  project atelier-fil-d-or-essai-2 (Jean-claude21/atelier-fil-d-or-essai-2): to import (022 path)
```

Sortie : code 0. v3 avant / après (projets / sessions / comptes) : 13/18/4 et 13/18/4.
`--apply` n'a pas été lancé : il attend la bascule (034) et l'OK de l'auteur, qui choisira quels
projets importer (quatre semblent des essais : `cabinet-test`, `test-gabarit-5`, `-6`, `-6b`).
