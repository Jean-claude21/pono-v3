# 018b — essai réel (2026-12-20, essai-c9)

API de développement avec le code de la 018b, tunnel public, vrai sandbox, vrais abonnements.

## 1. Les photos de la boulangerie

| Étape                                                        | Par                    | Résultat                                                                              |
| ------------------------------------------------------------ | ---------------------- | ------------------------------------------------------------------------------------- |
| `add_photo` avec une adresse https (vitrine aux tartes, CC0) | chat (outil MCP)       | ajoutée, réduite à 2000 × 1500, description « Notre vitrine avec les tartes du jour » |
| `add_photo` avec `http://127.0.0.1/…`                        | chat                   | refusée en une phrase (adresse privée)                                                |
| Envoi d'un fichier (comptoir aux baguettes)                  | console, par le tunnel | ajoutée, description enregistrée à la sortie du champ (capture 07)                    |
| Carte « Photos »                                             | console                | captures 01 à 06 (fr, en, bureau, téléphone, vide)                                    |

## 2. Premier essai : spec 004, Claude Code

- Spec proposée depuis le chat avec trois critères, validée par « oui ».
- L'agent a cherché et placé quatre images, une par source : `vitrine.jpg` (photos),
  `pains-levain.jpg` et `pains-cuits.jpg` (banque libre), `four.jpg` (**générée**).
- Livraison en échec : la sortie du paquet dépassait 512 Kio (constat 1, corrigé).
- Le travail suivant est reparti de la copie de Pono : commits perdus (constat 2, corrigé).
- Puis l'agent a atteint sa limite d'usage (`waiting_quota`, reprise annoncée à 12 h 10 UTC).

## 3. Second essai : spec 005, Codex

- La 004 abandonnée, la même demande (mêmes critères et tâches) relancée avec Codex.
- Quatre images placées : `vitrine.jpg` et `baguettes.jpg` (photos de la personne), `miches.jpg`
  (CC0) et `mie.jpg` (CC BY 2.0). Rien de généré : les photos libres convenaient.
- PR #4 : `CREDITS.md` avec auteur, licence et lien ; crédit CC BY visible en pied de page ; CI verte.
- Vérificateur séparé : 3 réussis sur 3.
- « Oui » depuis le chat : spec sur staging.
- Captures du site livré : 08 (bureau), 09 (téléphone, aucun débordement mesuré).
