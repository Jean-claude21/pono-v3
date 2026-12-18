# 013 — monitoring : la santé de Pono, ses erreurs, les minutes et les coûts

Date : 2026-12-18. Dépend de : 006 à 012. Règle de l'auteur : les montants restent en
Administration ; la personne ne voit que des minutes.

## Ce que chacun gagne

- **L'administrateur** voit d'un coup d'œil si Pono va bien (base, hébergeur des sandboxes,
  hébergeur de code, bases Neon), les erreurs regroupées, ce que coûtent les sandboxes ce mois-ci
  projet par projet, ce que consomment les bases, et les minutes de chaque personne.
- **La personne** voit combien de minutes son agent a travaillé ce mois-ci, jamais un montant.

## Livrables

1. **Erreurs de Pono** : toute erreur inattendue du serveur et tout échec d'étape (sandbox,
   livraison, capture, démarrage d'une spec, travail) gardés, **regroupés** par sorte et code, avec
   le nombre, la première et la dernière fois, et un exemple nettoyé (jamais de jeton ni d'adresse
   avec paramètres).
2. **Santé, à la demande** : à l'ouverture de la page d'administration, Pono vérifie la base,
   l'hébergeur des sandboxes, l'hébergeur de code et Neon, avec la durée de chaque vérification.
   Rien ne tourne en boucle.
3. **Coûts (Administration seulement)** : dépense du mois chez l'hébergeur des sandboxes, par projet
   (y compris les sandboxes arrêtés : l'historique des instances est gardé), total et plafond mensuel ;
   consommation de chaque base Neon (heures de calcul, stockage), telle que Neon la mesure.
4. **Minutes** : pour chaque personne, les minutes de travail de son agent ce mois-ci et le nombre de
   travaux ; montrées à la personne (accueil) et à l'administrateur.
5. **Console** : Administration enrichie (santé, erreurs, coûts, minutes) ; une ligne sur l'accueil
   de la personne. Fr et en.

## Critères (écrits avant l'exécution)

| #   | Critère            | Réussi si                                                                                                                |
| --- | ------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| C1  | Erreurs regroupées | Vraie base : deux erreurs semblables → une ligne comptée deux fois ; jeton, laissez-passer, paramètres d'adresse effacés |
| C2  | Erreurs du serveur | Une erreur inattendue d'une route est gardée (500), une erreur attendue (404, 409) ne l'est pas                          |
| C3  | Santé à la demande | Chaque vérification rend vrai ou faux avec sa durée ; une panne simulée est dite, sans faire tomber la page              |
| C4  | Coûts par projet   | Dépense rattachée au bon projet, y compris un sandbox arrêté ; total et plafond                                          |
| C5  | Minutes            | Minutes et travaux du mois exacts pour la personne ; un mois précédent ne compte pas                                     |
| C6  | Montants protégés  | Une personne sans rôle administrateur reçoit 403 sur les coûts ; ses minutes ne contiennent aucun montant                |
| C7  | Réel               | Page d'administration avec les vraies dépenses de l'hébergeur et la vraie consommation Neon des projets d'essai          |
| C8  | Captures           | Administration et accueil ; ordinateur et téléphone ; sombre ; anglais                                                   |
| C9  | CI verte           | Job `check` vert sur la PR                                                                                               |
