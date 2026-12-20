# 018 — essai réel (2026-12-20)

Projet `essai-c9`, API locale derrière le tunnel, agent Claude Code dans le sandbox, appels par le
connecteur comme un assistant. Le dépôt n'a pas de `.pono/method.yaml` : la méthode de base « other »
s'applique (skill `impeccable`, page `/`, vérificateur, deux reprises de CI).

## Spec 003 « Page Tarifs » (3 critères, 3 tâches)

1. `propose_spec` puis `decide` « yes ». Journal du travail : la skill
   `~/.pono/skills/impeccable/SKILL.md` lue (4 événements), `pono: look` appelé 8 fois.
2. PR #3 livrée. Le vérificateur part seul : session séparée, dossier `~/verify` vide, sans outil
   de Pono. **Premier verdict : incertain ×3**, avec des raisons justes (« la capture de l'accueil ne
   montre pas la page des tarifs »). Défaut : seule la page de la méthode (`/`) était capturée
   (capture 01). Corrigé : Pono retient les pages que l'agent regarde avec `look` et le vérificateur
   les capture aussi (migration `0008_work_pages.sql`).
3. **Essai à l'aveugle (E6)** : `decide` « change » : « retire le lien Retour à l'accueil ». L'agent
   relit la skill, regarde `/tarifs.html` (retenue). Verdict : critère 1 **réussi** (« Essentiel
   19 €, Pro 39 € et Studio 79 € avec leurs prix »), critère 2 **échoué** (« aucun lien Retour à
   l'accueil n'apparaît en haut de tarifs.html, ni sur ordinateur ni sur téléphone »), critère 3
   **réussi** (« sur téléphone les trois offres sont empilées, sans débordement »). Captures 02 à 06.

## CI rouge → reprise

L'application GitHub de développement n'a aucun événement abonné et son adresse de webhook est
`example.invalid` : GitHub n'envoie rien aujourd'hui. L'essai envoie donc une livraison signée
« check_suite completed failure » par l'adresse publique du tunnel, comme GitHub le ferait :

- signature fausse : **401** ; signature juste : **200** ;
- défaut trouvé : la console ne transmettait pas `/webhooks/...` à l'API ; corrigé ;
- l'agent reprend seul sur la branche (journal `spec.ci_retry` 1 sur 2) avec « The checks of the
  pull request ended red… » ; la CI réelle étant verte, il a lancé les contrôles, n'a rien trouvé et
  l'a dit sans rien changer ; la spec revient « à relire ».
- Défaut trouvé : le verdict disparaissait après cette reprise sans changement ; corrigé (il n'est
  caché que pendant un travail, ou après une livraison plus récente).

Reste à faire par l'auteur pour l'essai avec GitHub lui-même : adresse du webhook et abonnement aux
événements « Check suite » et « Pull request » de l'application (liens dans le rapport final).
