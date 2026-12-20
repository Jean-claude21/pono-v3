# 024b — Choisir l'agent depuis le chat

## 1. Validé relu

- Assistant d'abord : tout ce que la console permet se fait aussi dans le chat (mémoire « assistant
  first »). La console laisse choisir l'agent d'une spec ; le chat ne le pouvait pas.
- Pono ne bloque jamais : sans agent nommé, on garde le comportement actuel.

## 2. Constat (essai J2, 21/12/2026)

La personne voulait Codex ; `propose_spec` n'a pas d'argument d'agent, la spec est partie chez Claude
(premier agent connecté), dont la limite d'usage était atteinte. Le bilan (019) garde déjà l'agent
de la spec précédente.

## 3. Choix

1. `propose_spec` et `request_change` reçoivent `agent` (`claude` ou `codex`), seulement quand la
   personne en nomme un ; sinon le premier agent connecté, comme avant.
2. La ligne d'une spec dans le chat dit son agent : « Spec 002 « … » (codex) : … ».

## 4. Grille UX (chat)

| Moment       | Question de la personne      | Réponse                           |
| ------------ | ---------------------------- | --------------------------------- |
| Proposer     | « Fais-le avec Codex »       | la spec part chez Codex           |
| Suivre       | Quel agent la construit ?    | le nom de l'agent sur la ligne    |
| Agent absent | Et s'il n'est pas connecté ? | refus clair `agent_not_connected` |

## 5. Critères

| #   | Critère                                                                  |
| --- | ------------------------------------------------------------------------ |
| C1  | Un agent nommé dans `propose_spec` ou `request_change` construit la spec |
| C2  | Sans agent nommé, rien ne change                                         |
| C3  | La ligne de la spec dit son agent                                        |
| C4  | Essai réel : la suite de J2 passe par Codex nommé depuis le chat         |
| C5  | CI verte                                                                 |
