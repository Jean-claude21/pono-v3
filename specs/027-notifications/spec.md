# 027 — Être prévenu de ce qui attend sa parole : un e-mail, un écran « À décider »

## Le validé relu

- Fiche (PRODUCT.md, cas 2) : suivre une spec « dans le chat, la page du projet ou un e-mail ».
- ROADMAP P2 : « e-mail, format unique À décider ; écran À décider ».
- Rien ne part sans la parole de la personne : Pono attend aux portes (`validate`, `review`,
  `stuck`) et quand un secret est demandé (021).
- Assistant d'abord : ce qui se décide dans le chat ne réveille pas la personne par e-mail.
- Base qui dort : aucun sondage ; un e-mail part au moment où l'état change (événement), jamais
  sur un minuteur.
- Français et anglais partout, e-mails compris ; aucun nom de fournisseur hors adaptateurs, `main.ts`
  et pages légales ; la console tutoie.
- Design Nettio, accent indigo ; garder l'existant de l'accueil (phrase d'accueil, minutes).

## L'analyse

Aujourd'hui, quand le bilan propose une spec, qu'une PR attend sa relecture ou qu'un agent demande
un secret, la personne ne le sait que si elle ouvre le bon projet. L'accueil ne dit rien d'utile
(« Pono v3 se construit… »). Dans J2, chaque attente a été trouvée par l'assistant qui sondait.

## Les choix

1. **Ce qui attend** (une seule liste, calculée à la lecture, rien de nouveau gardé) : specs à
   valider, à relire (avec le verdict en une ligne : n réussis sur m), bloquées, et secrets demandés.
   Chaque ligne : projet, quoi, depuis quand, un lien direct.
2. **L'accueil devient « À décider »** : la liste en tête, la plus ancienne d'abord ; vide, une
   phrase « Rien n'attend ta parole. » La phrase d'accueil et les minutes restent dessous.
3. **Un e-mail par attente nouvelle**, au même format : objet « À décider · projet · quoi », le
   texte en français puis en anglais, un seul bouton-lien vers l'endroit où décider. Il part quand
   Pono crée l'attente (bilan, livraison de l'agent, agent bloqué, secret demandé), jamais quand la
   personne vient elle-même de proposer la spec depuis le chat ou la console. Un même objet n'envoie
   qu'un e-mail par attente.
4. **Couper les e-mails** : un interrupteur sur l'accueil (« Me prévenir par e-mail »), gardé sur le
   compte, activé par défaut quand le compte a une adresse.
5. **Adaptateur d'e-mail** séparé ; sans clé configurée, rien ne part et rien ne casse (l'écran
   suffit). Confidentialité : l'adresse sert aussi à ces e-mails, le service d'envoi est nommé.

## Grille UX (accueil)

| Question                    | Réponse                                                                   |
| --------------------------- | ------------------------------------------------------------------------- |
| Qui arrive ici, pour quoi ? | La personne connectée : « qu'est-ce qui attend ma parole ? »              |
| L'action principale         | Ouvrir l'attente la plus ancienne (lien de la ligne)                      |
| Ce qu'on voit d'abord       | Le nombre d'attentes et la liste ; vide : la phrase calme                 |
| Densité                     | Une ligne par attente : projet, quoi, verdict court, ancienneté           |
| Téléphone                   | Même liste en une colonne, lien sur toute la ligne, interrupteur en bas   |
| États                       | vide, une, plusieurs ; e-mail coupé ; pas d'adresse (interrupteur absent) |
| Ce qu'on garde              | Phrase d'accueil et minutes, sous la liste                                |

## Critères (réussi / échoué)

| #   | Critère                                                                                                                                                                 |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | L'accueil liste les specs à valider, à relire (verdict court), bloquées et les secrets demandés, de tous les projets de la personne seulement, la plus ancienne d'abord |
| C2  | Une spec proposée par le bilan, une PR livrée, une spec bloquée, un secret demandé envoient chacun un e-mail, une fois                                                  |
| C3  | Une spec proposée par la personne (chat ou console) n'envoie pas d'e-mail                                                                                               |
| C4  | E-mails coupés : rien ne part ; sans clé d'envoi : rien ne part, rien ne casse                                                                                          |
| C5  | L'e-mail est en français puis en anglais, son lien ouvre l'endroit où décider                                                                                           |
| C6  | Bureau et téléphone : pas de débordement, états vide et plein capturés                                                                                                  |
| C7  | Essai réel : un e-mail reçu pour une attente d'essai-j2                                                                                                                 |
| C8  | `pnpm check` et suite complète verts                                                                                                                                    |
