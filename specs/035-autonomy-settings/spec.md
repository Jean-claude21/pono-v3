# 035 — autonomy-settings

## Le validé relu

- D-004, B4 : un niveau par boucle, choisi par la personne : signaler, proposer, construire (la spec
  construite attend le « oui »). Production : « proposer » par défaut.
- B3, schéma 0 : l'autonomie ne franchit jamais le « oui » ni « mets en production ».
- B5, schéma 7 : plages de travail autonome configurées librement (toutes heures, tous jours), jamais
  imposées ni nommées ; ou un lancement à n'importe quel moment.
- B6, schéma 7 : budget par boucle ; atteint, « signalée à la personne, rien ne part ».
- Schéma 7 : à la limite, « un autre assistant de la personne est-il **autorisé** ? ». 037 bascule
  sans demander : cette spec ajoute l'autorisation.
- D-032 : `review.next` (signaler ou proposer) vit dans la méthode ; « coder sans attendre » viendra
  avec les plages.
- 10 décembre : une règle du dépôt ne peut que resserrer. L'agent écrit dans le dépôt : il ne doit
  pas pouvoir augmenter sa propre autonomie.
- L'utilisateur ne voit que des minutes, jamais un montant.

Hors de cette spec : la boucle Production (028), les routines et le résumé au moment choisi (036),
les boucles écrites (042). Seule la boucle **Plan** existe : aucun réglage n'est montré pour les autres.

## Choix

1. Les réglages vivent dans Pono, par projet, pas dans le dépôt : niveau de la boucle Plan, plages,
   budget en minutes de travail par semaine, agent de secours (oui ou non).
2. Par défaut, rien ne change : niveau « proposer », aucune plage, aucun budget, secours autorisé.
3. La méthode peut seulement resserrer : `review.next: signal` l'emporte sur « proposer » et
   « construire ».
4. Niveau « construire » : la spec proposée par le bilan part sans attendre le premier « oui », dans
   une plage, si le budget le permet. Elle s'arrête toujours « à relire ».
5. La décision est notée comme venant de l'autonomie, jamais comme un « oui » de la personne.
6. Sans plage configurée, « construire » ne part pas seul : la spec attend, et l'écran le dit.
7. Une plage : des jours, une heure de début et une heure de fin **à l'heure pile**, dans le fuseau de
   la personne. Elle peut passer minuit. L'attente utilise la minuterie de 037, sans sondage.
8. Budget atteint : rien ne part, la spec revient dans « À décider » avec la raison.
9. Ce que la personne lance elle-même part tout de suite, sans plage ni budget.
10. Sans agent de secours, 037 garde seulement la reprise à l'heure pile, avec le même agent.

## Grille UX (carte « Autonomie » sur la page du projet)

| Question de la personne         | Réponse à l'écran                                                 |
| ------------------------------- | ----------------------------------------------------------------- |
| Que fait Pono sans moi ?        | une phrase qui résume le réglage, avant les champs                |
| Jusqu'où va-t-il ?              | trois niveaux, chacun dit où il s'arrête ; « oui » toujours à moi |
| Quand travaille-t-il ?          | la liste des plages, ajouter, retirer ; aucune plage nommée       |
| Combien ?                       | minutes cette semaine, sur le budget si j'en ai mis un            |
| Et si l'agent est à sa limite ? | un interrupteur « continuer avec mon autre agent »                |
| Et depuis le chat ?             | le même réglage, par l'outil `autonomy`                           |

## Critères (réussi / échoué)

| #   | Critère                                                                                      |
| --- | -------------------------------------------------------------------------------------------- |
| C1  | Défauts : comportement identique à 037 sur un projet sans réglage                            |
| C2  | Signaler, proposer, construire : la boucle s'arrête au bon endroit ; jamais de fusion seule  |
| C3  | La méthode du dépôt resserre et n'élargit jamais                                             |
| C4  | Plages : jours, passage de minuit, changement d'heure ; départ au début de la plage          |
| C5  | Hors plage ou sans plage, rien ne part seul ; un lancement de la personne part aussitôt      |
| C6  | Budget atteint : rien ne part seul, « À décider » donne la raison                            |
| C7  | Secours refusé : pas de bascule ; autorisé : comme 037                                       |
| C8  | Aucune interrogation répétée : une minuterie, au plus proche                                 |
| C9  | Chaque compte ne voit et ne change que ses réglages                                          |
| C10 | Console et chat, fr et en, bureau et téléphone, sans débordement ; Impeccable sans constat   |
| C11 | Essai réel : une spec proposée par le bilan se construit dans une plage et attend le « oui » |
| C12 | `pnpm check`, suite complète et CI verts                                                     |
