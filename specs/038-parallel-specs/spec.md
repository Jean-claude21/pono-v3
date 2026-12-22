# 038 — parallel-specs

## Le validé relu

- D-009 point 8, C8 et schéma 7 : « specs en parallèle, un dossier de travail ou un sandbox par
  spec », gardé pour P3. Schéma 11 : « attend dans la file du projet ».
- J4 : une plage de travail autonome réelle livre **des** specs.
- B3 : seule la parole de la personne fait passer une spec sur staging.
- D-049, D-050 : plages, budget, une spec préparée à la fois par la routine.
- Pono ne bloque jamais la personne ; elle parle d'abord à son assistant.

## Constat

- La file s'arrête dès qu'une spec est « à relire » : une plage livre une spec, puis plus rien
  jusqu'au retour de la personne.
- « Change » sur une spec est refusé (« un travail est déjà en cours ») si l'agent est occupé. Avec
  plusieurs specs ouvertes, ce refus deviendrait courant.
- Le bilan d'une spec fusionnée pendant qu'un agent travaille est perdu, sans trace.
- L'aperçu montre le dossier de travail, donc la dernière spec construite, pas celle qu'on relit.
- Un vrai conflit avec staging est annoncé comme « la CI n'est pas verte » (l'hébergeur de code
  répond 405 dans les deux cas).

## Choix

1. **Plusieurs specs ouvertes, un seul agent à la fois.** Une spec indépendante se construit pendant
   que d'autres attendent d'être relues. Deux agents au même instant ne sont pas faits ici : un
   projet a un sandbox, un pont, un port d'application, et les deux agents useraient le même
   abonnement deux fois plus vite. C8 n'est donc couvert qu'en partie, et c'est dit.
2. **L'indépendance se déclare** (`independent`) : la spec n'a besoin de rien de ce qui est encore
   ouvert et touche d'autres parties. L'assistant ou la routine la dit, la personne peut la dire
   ensuite. Sans rien : elle attend, comme aujourd'hui.
3. **Rien de ce que dit la personne n'est refusé parce que l'agent est occupé** : sa demande est
   notée et part dès qu'il est libre, avant toute nouvelle spec.
4. Ordre quand l'agent se libère : demandes de la personne, CI rouge, vérification, bilan, puis
   prochaine spec.
5. **Conflit au « oui »** : l'agent intègre staging dans la branche, relance les contrôles, et la
   spec revient à relire. Le code a changé, donc un nouveau « oui » est demandé.
6. **L'aperçu est celui de la spec demandée** : Pono remet sa branche dans le dossier et relance
   l'application. Pendant que l'agent travaille sur une autre, l'aperçu est refusé avec la raison ;
   les captures restent.
7. Pono et la routine s'arrêtent à trois specs à relire. La personne n'a pas cette limite.
8. La routine peut préparer la spec suivante si elle est indépendante de celles à relire.
9. Une spec arrêtée qui attend la parole de la personne bloque toujours les suivantes.

## Grille UX

| Question de la personne                 | Réponse à l'écran                                               |
| --------------------------------------- | --------------------------------------------------------------- |
| Pourquoi cette spec attend ?            | une phrase, et « Construire sans attendre » si elle peut partir |
| Ma demande est-elle bien prise ?        | « Ta demande partira dès que l'agent sera libre »               |
| Que fait l'agent pendant que je lis ?   | sur la carte « En ce moment » : le lien vers la spec en travaux |
| Est-ce bien cette version que je vois ? | l'aperçu ouvert depuis une spec montre cette spec               |
| Pourquoi ma spec revient à relire ?     | « l'agent intègre ce qui est arrivé sur staging »               |

## Critères (réussi / échoué)

| #   | Critère                                                                                        |
| --- | ---------------------------------------------------------------------------------------------- |
| C1  | Une spec indépendante démarre pendant qu'une autre est à relire ; une spec ordinaire attend    |
| C2  | Jamais deux travaux en même temps sur un projet, même avec deux demandes simultanées           |
| C3  | « Change » pendant un travail est gardé, puis part avant la spec suivante                      |
| C4  | CI rouge, vérification et bilan arrivés pendant un travail sont faits ensuite, aucun perdu     |
| C5  | Conflit au « oui » : reconnu, intégré par l'agent, retour à relire, nouveau « oui » nécessaire |
| C6  | L'aperçu et la vérification d'une spec portent sur sa branche, jamais sur une autre            |
| C7  | Trois specs à relire : Pono et la routine n'en lancent plus ; la personne le peut              |
| C8  | La routine ne prépare une spec en plus que si elle est déclarée indépendante                   |
| C9  | Console : attente, demande gardée, travail en parallèle, intégration ; bureau et téléphone     |
| C10 | Essai réel : deux specs à relire en même temps, puis les deux sur staging                      |
