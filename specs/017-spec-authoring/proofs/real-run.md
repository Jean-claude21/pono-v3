# 017 — essai réel (2026-12-20)

Projet `essai-c9` (dépôt privé de l'essai), API locale derrière le tunnel, agent Claude Code dans le
sandbox. Les appels passent par le connecteur, comme un assistant.

1. `propose_spec` avec titre « Page À propos », 3 critères et 3 tâches → « Spec 002 « Page À
   propos »: proposed… Criteria: 3. Tasks: 3. » L'écran du chat rend la spec à valider : critères,
   tâches, « Oui, lance-la », « Pour changer quelque chose, dis-le à ton assistant » (captures 01 à 03).
   Première capture refaite : l'écran montrait les étapes et le résumé de la spec 001 sous la
   spec 002 ; corrigé (seuls les travaux de la spec montrée) et testé.
2. `decide` « yes » → l'agent démarre sur `002-ajoute-une-page-about`, crée
   `specs/002-ajoute-une-page-about/spec.md` et `tasks.md`, puis `about.html` et `index.html`.
3. PR #2 : texte de Pono « tasks ticked: 3 of 3 (specs/002-ajoute-une-page-about/tasks.md) » ;
   fichiers `spec.md` et `tasks.md` présents ; job `checks` vert (5 s).
4. Constat : l'agent a coché « Vérifier la lecture sur téléphone » tout en écrivant qu'il ne l'avait
   pas vérifié. Consigne durcie : une tâche ne se coche que faite et vérifiée ; sinon elle reste
   décochée, avec la raison dans le résumé.
5. `decide` « change » (ajouter une phrase vers Contact, laisser décochée la tâche téléphone) →
   un commit de plus ; `tasks.md` : 3 sur 4 cochées, la tâche téléphone décochée. La console dit
   « Tâches cochées : 3 sur 4 » avec le signe neutre (capture 06). Job `checks` vert (5 s).
6. `decide` « yes » → spec 002 sur staging (PR #2 fusionnée).

Écarts de méthode en réel : `essai-c9` n'a pas de `.pono/method.yaml` et `essai-015` suit une
méthode personnelle sans section `spec` : Pono n'a donc rien à comparer et ne dit aucun écart, ce qui
est juste. Les écarts sont prouvés par `methods.test.ts` ; aucun nouveau projet (et ses bases) n'a
été créé pour cela.

Limite d'usage : non atteinte pendant l'essai ; prouvée par `specs.test.ts` (vraie base) : `quota`
et `resetsAt` rendus par l'API quand le dernier travail attend la limite.
