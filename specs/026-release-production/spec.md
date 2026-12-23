# 026 — Mettre en ligne, et pouvoir revenir

## Pourquoi

La version de test (025) montre ce que la personne a accepté. Ses clients ne voient encore rien. Il manque
le second « oui » (D-005) : « mets en production », et le moyen de revenir en arrière si cela se passe mal.

## Ce qui a été décidé avant

| Source           | Ce qui est tenu                                                                        |
| ---------------- | -------------------------------------------------------------------------------------- |
| D-005            | `staging` → `main` sur la parole de la personne ; retour arrière du code et de la base |
| D-015            | l'accord de traitement des données (DPA) est publié avant la première mise en ligne    |
| D-034 (021)      | les secrets de production ne vont jamais dans le sandbox                               |
| D-045 (031)      | la restauration d'une base appartient à cette spec                                     |
| D-057 (025)      | même port `SiteHost`, même suivi, un site par étape                                    |
| Maquette validée | « Version en ligne : ce que voient tes clients. Rien n'y arrive sans ton oui »         |
| Règles Kete      | la base de production n'a qu'une branche, `main`                                       |

## Ce que l'essai a montré (23 décembre 2026, base jetable, effacée)

| Fait                                                  | Conséquence                                                            |
| ----------------------------------------------------- | ---------------------------------------------------------------------- |
| Un instantané de la base se fait en 1 à 3 s           | Pono en prend un avant chaque mise en ligne                            |
| Un seul instantané par base sur l'offre actuelle      | le nouveau remplace l'ancien : on revient à **une** version, pas à dix |
| La restauration prend 4 s, l'adresse ne change pas    | le site n'a rien à réécrire                                            |
| L'état d'avant la restauration reste dans une branche | il est gardé jusqu'à la mise en ligne suivante, puis effacé            |

## Choix

1. **Un site à part**, chez le même hébergeur : sa clé de lecture, la branche `main`, la base de production,
   les secrets de production, `APP_STAGE=production`. Rien de staging n'y va.
2. **Un geste, sur ce qui est en test** : ce qui part est exactement ce que la version de test montre.
3. **Contrôles fixes, montrés avant le geste** (les mêmes pour toute méthode) :

   | Contrôle                                                    | S'il manque                                |
   | ----------------------------------------------------------- | ------------------------------------------ |
   | La version de test est en ligne et à jour                   | bloque                                     |
   | Les contrôles du dépôt sont verts                           | bloque                                     |
   | Chaque clé de développement a sa valeur de production       | prévient, la personne peut passer outre    |
   | Les migrations nouvelles gardent l'ancienne version vivante | prévient : revenir demandera aussi la base |

4. **Ordre** : instantané de la base → PR `staging` → `main` → fusion → construction → page ouverte par Pono.
   Un instantané raté arrête tout avant la fusion.
5. **Revenir à la version d'avant** : l'hébergeur ressert la construction précédente, sans reconstruire. La base
   ne change pas.
6. **Remettre aussi la base** : un second geste, séparé, sur le nom du projet écrit. L'écran dit l'heure de
   l'instantané et que tout ce qui a été écrit depuis disparaît du site.
7. **Le chat** met en ligne et revient en arrière sur la parole de la personne, après avoir montré les
   contrôles. Remettre la base ne se fait que dans la console.
8. **Jamais seul** : ni l'autonomie, ni un bilan, ni l'agent ne mettent en ligne.
9. **Un échec garde l'ancienne version** et propose la correction, comme en 025.
10. **DPA** publié en français et en anglais, lié au pied des pages et montré à la première mise en ligne.

## Grille UX (Projet → Publier)

| Question de la personne           | Réponse à l'écran                                                      |
| --------------------------------- | ---------------------------------------------------------------------- |
| Que voient mes clients ?          | l'adresse et l'image de la version en ligne                            |
| Qu'est-ce qui va changer ?        | les specs acceptées qui ne sont pas encore en ligne                    |
| Est-ce prêt ?                     | les contrôles, chacun avec le geste qui le règle                       |
| Et si ça casse ?                  | « Revenir à la version d'avant », toujours visible, et ce qu'il change |
| Est-ce que je perds des données ? | non en revenant ; oui en remettant la base, dit avec l'heure           |

## Critères (réussi / échoué)

| #   | Critère                                                                                         |
| --- | ----------------------------------------------------------------------------------------------- |
| C1  | Un geste : `main` reçoit exactement ce qui est en test, le site répond, son adresse est montrée |
| C2  | Version de test absente, en retard, ou contrôles rouges : refusé, avec la raison                |
| C3  | Clé de production manquante : dite avant ; la personne peut continuer, et c'est journalisé      |
| C4  | Migration qui supprime ou renomme : dite avant, avec le fichier                                 |
| C5  | L'instantané existe avant la fusion ; s'il échoue, rien n'est fusionné                          |
| C6  | La production reçoit sa base et ses secrets, aucun de staging ; aucun n'apparaît nulle part     |
| C7  | Revenir : l'ancienne page est resservie sans reconstruire, la base est intacte                  |
| C8  | Remettre la base : l'état d'avant revient, l'adresse ne change pas, l'état remplacé est gardé   |
| C9  | Échec de construction : l'ancienne version reste servie, la correction est proposée             |
| C10 | Reprendre après une coupure ne fusionne ni ne crée deux fois                                    |
| C11 | Seule la personne met en ligne : autonomie, bilan et agent n'ont pas le geste                   |
| C12 | Chat : contrôles, mise en ligne, retour ; pas la base                                           |
| C13 | Retirer le site ou supprimer le projet efface site, clés et instantané                          |
| C14 | DPA en deux langues, liens au pied des pages publiques                                          |
| C15 | Clavier ; aucun débordement à 1920, 1366, 1024 et 390 px, en français et en anglais             |
| C16 | Essai réel : deux mises en ligne, une donnée écrite, un retour, une base remise                 |
| C17 | Contrôles, tests, Impeccable, CI ; confidentialité à jour                                       |

## Hors de cette spec

Domaine personnalisé (029) ; erreurs après la mise en ligne (028) ; copie de la base (030) ; mise en ligne
progressive ; plus d'un instantané (dépend de l'offre de l'hébergeur de la base).
