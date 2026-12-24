# 030 — Reprendre mon projet et partir

## Pourquoi

La personne doit pouvoir quitter Pono, ou remettre l'application à son client, sans rien perdre et sans couper le
site. Aujourd'hui, le code, le site et le domaine sont déjà chez elle ; la base est souvent sur le compte de Pono,
et effacer le projet efface aussi ses bases et son site.

## Ce qui a été décidé avant

| Source            | Ce qui est tenu                                                          |
| ----------------- | ------------------------------------------------------------------------ |
| Roadmap, vague 2  | reprendre son projet et partir : code, base, domaine                     |
| D-045 (031)       | la copie d'une base relève de cette spec                                 |
| D-054 (038d)      | la base se choisit à la création ; la clé d'un compte ne quitte pas Pono |
| D-036 (022b)      | effacer se confirme en écrivant le nom du projet                         |
| Assistant d'abord | tout se fait aussi depuis le chat                                        |

## Ce que l'essai a montré (23 décembre 2026, projets jetables chez Neon)

| Fait                                                              | Conséquence                                              |
| ----------------------------------------------------------------- | -------------------------------------------------------- |
| Le compte de Pono peut demander le transfert d'un projet (201)    | la base change de propriétaire, sans copie               |
| Une demande s'accepte avec une autre clé que celle de Pono (204)  | un seul geste pour qui a relié son compte                |
| Adresse et mot de passe ne changent pas (documentation de l'hôte) | le site continue ; rien à remettre en ligne              |
| Transfert entre deux organisations                                | **non essayé** : l'essai reste dans Kete, dit au rapport |

## Choix

1. **Dire à qui est chaque chose** : dépôt, bases, site, domaine, clés. « Chez toi » ou « chez Pono ».
2. **« Reprendre les bases »** : la personne choisit son compte de base relié ; Pono transfère les deux bases. Le
   projet continue dans Pono, qui passe désormais par la clé de la personne.
3. **Transfert interrompu** : ce qui est déjà passé n'est pas refait ; recommencer finit le travail. Tant que les
   deux bases ne sont pas du même côté, le projet le dit, et chacune est jointe par la clé du compte où elle est.
4. **« Télécharger une copie »** : la base de production ou de staging, en SQL standard, sans compte à relier.
5. **« Quitter Pono en gardant tout »** : Pono oublie le projet et ne supprime ni dépôt, ni base, ni site, ni clé.
   Refusé tant que les bases sont chez Pono. Confirmé en écrivant le nom du projet.
6. **Une fiche de passation**, en Markdown : où est chaque chose, les noms des clés (jamais leurs valeurs), comment
   lancer et publier sans Pono. Elle ne dit que ce qui est vrai de ce projet.
7. L'écran conseille de changer le mot de passe des bases après le départ : Pono l'a connu.

## Grille UX (Projet → Réglages)

| Question de la personne      | Réponse à l'écran                                                |
| ---------------------------- | ---------------------------------------------------------------- |
| Qu'est-ce qui est à moi ?    | une ligne par chose, avec son propriétaire et son lien           |
| Mon site va-t-il s'arrêter ? | non, dit avant le geste                                          |
| Je n'ai pas de compte Neon   | le lien vers Connexions, ou la copie à télécharger               |
| Effacer ou quitter ?         | deux gestes séparés, chacun dit ce qui reste et ce qui disparaît |
| Que donner à mon client ?    | la fiche de passation                                            |

## Critères (réussi / échoué)

| #   | Critère                                                                                               |
| --- | ----------------------------------------------------------------------------------------------------- |
| C1  | Chaque chose du projet a son vrai propriétaire, console et chat                                       |
| C2  | Reprendre les bases : les deux passent sur le compte choisi, même adresse, site jamais coupé          |
| C3  | Après la reprise, branches, copie avant mise en ligne et effacement passent par la clé de la personne |
| C4  | Coupure entre les deux bases : l'état est dit, recommencer finit sans rien refaire                    |
| C5  | Refus du compte (plein, clé refusée) : une phrase, et rien n'a bougé                                  |
| C6  | La copie téléchargée se restaure dans une base vide, avec les mêmes lignes                            |
| C7  | La copie n'est donnée qu'à la personne ; ni l'adresse de la base ni un secret n'apparaissent          |
| C8  | Quitter ne supprime rien chez GitHub, l'hébergeur ou l'hôte de bases ; le site répond toujours        |
| C9  | Quitter est refusé si les bases sont chez Pono, si un agent travaille, ou si le nom écrit est faux    |
| C10 | La fiche ne contient aucune valeur secrète et seulement des faits de ce projet                        |
| C11 | Le projet d'un autre compte n'est ni lu, ni repris, ni quitté                                         |
| C12 | Clavier ; aucun débordement à 1920, 1366, 1024 et 390 px, en français et en anglais                   |
| C13 | Essai réel : reprendre, quitter, ouvrir le site, restaurer la copie                                   |
| C14 | Contrôles, tests, Impeccable, CI ; confidentialité et accord de traitement à jour                     |

## Hors de cette spec

Transférer le dépôt ou le site à une autre personne (GitHub et l'hébergeur le font) ; déplacer une base vers un autre
hôte ; plusieurs membres par projet (039).
