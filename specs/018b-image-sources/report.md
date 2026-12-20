# 018b — rapport

Date : 2026-12-20. Essai réel sur `essai-c9` : `proofs/real-run.md`. Suite complète verte ;
`pnpm check` vert.

| #   | Critère          | Résultat     | Preuve                                                                                                                       |
| --- | ---------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| C1  | Méthode          | ✅ réussi    | `methods.test.ts` : six méthodes de base avec `images` ; valeur fausse : « photos, library or generate »                     |
| C2  | Envoi des photos | ✅ réussi    | `images.test.ts` (adaptateur : EXIF et GPS retirés, rotation, adresses privées) ; réel : console (fichier) et chat (adresse) |
| C3  | Liste et RLS     | ✅ réussi    | `images.test.ts` (feature, vraie base) : description, retrait, 24 au plus, un autre compte ne voit rien                      |
| C4  | `find_images`    | ✅ réussi    | `work.test.ts` (faux sandbox) ; réel : photos et banque libre, avec Claude puis avec Codex                                   |
| C5  | `place_image`    | ✅ réussi    | réel : 7 images placées (2 essais), `CREDITS.md` juste dans la PR #4 d'essai-c9                                              |
| C6  | `generate_image` | ✅ réussi    | réel : `four.jpg` générée et placée (premier essai) ; limite par jour : `images.test.ts`                                     |
| C7  | Consigne         | ✅ réussi    | `work.test.ts` : consigne dite seulement avec les outils ; réel : crédit CC BY visible sur le site sans qu'on le demande     |
| C8  | Console et chat  | ✅ réussi    | captures 01 à 07 (fr, en, téléphone, vide, enregistré) ; `connector.test.ts` : `project_status` dit les photos               |
| C9  | Confidentialité  | ✅ réussi    | pages légales fr et en : photos, métadonnées retirées, durée, sous-traitants (génération, banque libre)                      |
| C10 | Textes           | ✅ réussi    | `check:strings` et contrôle d'architecture verts (aucun nom de fournisseur hors adaptateurs, `main.ts` et pages légales)     |
| C11 | Essai réel       | ⚠️ partiel\* | `proofs/real-run.md`, captures 08 et 09 : le site montre la photo de la personne et deux photos libres créditées             |
| C12 | CI               | voir PR      | job `check` de la PR de la 018b                                                                                              |

\* C11 : l'image générée a bien été produite et écrite dans le sandbox au premier essai (Claude), mais
ce commit a été perdu par le défaut n° 2 ci-dessous. Au second essai (Codex), la demande disait
« une illustration générée si rien ne convient » : l'agent a trouvé deux photos libres qui
convenaient et n'a rien généré. Le site final n'a donc pas d'image générée ; la génération est
prouvée en réel, pas sur le site.

Constats :

1. **La sortie d'une commande du sandbox est coupée à 512 Kio.** Le paquet des commits (quatre
   images) dépassait : livraison en `git_failed`. Corrigé : le paquet revient en morceaux de 360 Ko,
   chacun vérifié (`download_incomplete` sinon).
2. **Un travail qui suivait une livraison échouée perdait les commits** : il repartait de la copie
   de Pono. Corrigé (`keepUndelivered`) : la branche du sandbox est gardée quand elle prolonge la
   copie.
3. **Les écritures de la console doivent venir de l'origine publique**, et la garde même-origine
   n'accepte que du JSON : l'envoi de photo passe donc en JSON (base64), pas en `image/*`.
4. **Quand l'agent atteint sa limite d'usage, l'autre agent relié peut reprendre** : la spec a été
   relancée avec Codex au lieu d'attendre une heure. Pono devrait le proposer lui-même (noté pour le
   bilan de P1).
5. Codex et Claude utilisent les outils d'images de la même façon : la consigne suffit aux deux.
