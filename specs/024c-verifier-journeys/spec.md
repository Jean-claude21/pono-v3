# 024c — Le vérificateur suit des parcours

## 1. Validé relu

- 018 : un vérificateur séparé, sans outils, juge chaque critère sur des captures ; son verdict est
  un avis, la personne décide. Pono ne bloque jamais.
- 020 : il photographie aussi les pages touchées par la livraison. Constat laissé ouvert alors : « le
  vérificateur ne juge que des images ; un critère qui demande un clic reste incertain ».
- Méthode en données (D-027) ; code en anglais, textes du chat en anglais pour l'assistant.

## 2. Constat (essai J2, 21/12/2026)

Spec « Inscription et connexion » d'essai-j2 : 4 critères sur 5 « incertains » parce qu'aucune
capture ne montre une inscription faite, « Mon espace » après connexion, ni un refus. Le bilan de
Pono a écrit la même leçon (« prévoir des captures avec et sans session »).

## 3. Choix

1. Pour un critère qui demande des actions, l'agent écrit `specs/<branche>/journeys.yaml` : quatre
   parcours au plus, chacun avec un nom, les numéros des critères qu'il montre et ses étapes.
2. Étapes, lisibles par une personne : `goto: /chemin`, `fill: <libellé>` avec `with: <valeur>`,
   `click: <texte du bouton ou du lien>`, `check: <libellé de la case>`, `see: <texte attendu>`,
   `shot: <nom de la capture>`. Les champs se trouvent par leur libellé, comme une personne.
3. Pono joue les parcours dans le vrai navigateur, sur l'aperçu, en bureau ; une capture après chaque
   clic, chaque `shot` et à la fin ; douze captures de parcours au plus.
4. Une étape qui échoue arrête son parcours, avec une capture « échec à l'étape n : raison ». C'est
   une preuve, pas une erreur de Pono.
5. Un fichier absent ou faux : rien ne change (les pages seules, comme avant) ; un fichier faux est
   dit dans le journal, sans bloquer.
6. Le vérificateur est prévenu : les captures de parcours montrent des étapes faites par une
   personne.

## 4. Grille UX (chat et console : rien de neuf à l'écran)

| Moment         | Question de la personne                  | Réponse                                       |
| -------------- | ---------------------------------------- | --------------------------------------------- |
| Verdict        | Le vérificateur a-t-il vraiment essayé ? | la raison cite l'étape vue (« après Créer… ») |
| Parcours cassé | Pourquoi « échoué » ?                    | la capture « échec à l'étape n » le montre    |

## 5. Critères

| #   | Critère                                                                                            |
| --- | -------------------------------------------------------------------------------------------------- |
| C1  | Le fichier des parcours est une donnée vérifiée ; un fichier faux est ignoré et dit, sans bloquer  |
| C2  | L'agent sait écrire ses parcours (consigne de la spec)                                             |
| C3  | Pono joue les étapes dans le navigateur et ajoute leurs captures à celles du vérificateur          |
| C4  | Une étape qui échoue donne une capture « échec à l'étape n » et arrête ce parcours                 |
| C5  | Essai réel : une spec de J2 avec connexion ; le vérificateur juge des critères d'action « réussi » |
| C6  | CI verte                                                                                           |
