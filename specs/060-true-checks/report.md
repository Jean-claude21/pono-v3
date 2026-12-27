# Rapport

Essai du 27 décembre 2026, en local : un vrai Chromium, un vrai Postgres, et un petit hôte de cartes dont les réponses sont écrites pour
l'essai.

| #   | Résultat | Preuve                                                                                                                |
| --- | -------- | --------------------------------------------------------------------------------------------------------------------- |
| C1  | réussi   | `browser.test.ts` : logo « Samira », tailles en choix masqués ; « M » est choisi                                      |
| C2  | réussi   | même test : « Ajouter au panier » avant « Ajouter au panier plus tard » ; « voir le panier » ; « A » absent échoue    |
| C3  | réussi   | même test, page servie selon la langue du navigateur ; `domain.test.ts` pour la langue de la demande et `lang`        |
| C4  | réussi   | hôte de cartes, français et anglais : état « L'agent travaille », plus de bouton                                      |
| C5  | réussi   | hôte de cartes : « C'est déjà décidé » ; `connector.test.ts` : le second « oui » est refusé sans second démarrage     |
| C6  | réussi   | hôte de cartes : erreur et silence donnent la phrase à écrire ; un vrai refus garde sa raison ; `card-*.png`          |
| C7  | réussi   | `connector.test.ts` : démarrage retenu, réponse rendue avant lui (délai réduit à 0,3 s pour le test), un seul travail |
| C8  | réussi   | `connector.test.ts` : `decide decision_not_allowed`, rien d'autre                                                     |
| C9  | réussi   | code de la boutique lancé en local, ses deux parcours joués jusqu'à « Commande envoyée » ; une commande dans la base  |

## Pas prouvé

- La carte dans ChatGPT lui-même : à refaire par la personne, une fois en ligne.
- La cause exacte du premier message vide. Aucun refus n'était tracé ; ils le sont maintenant.
