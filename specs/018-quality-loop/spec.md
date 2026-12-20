# 018 — boucle qualité : skill de design, l'agent regarde son rendu, vérificateur séparé, CI rouge → reprise

Date : 2026-12-20. Dépend de : 009, 010, 013d, 015, 017. Phase P1 (méthode). Ouvre l'essai E6
(vérificateur séparé, essai à l'aveugle).

## Ce qui a été validé (relu avant d'écrire)

| Validé                                                                                                                  | Où                             | Repris ici                                                                |
| ----------------------------------------------------------------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------- |
| Les instructions de l'agent imposent de charger la skill de design pour toute page visible (6,5 → 8,3 jugé à l'aveugle) | P9.5, `evolutions-v3.md` §4    | skill `impeccable` installée dans le sandbox, consigne de l'agent         |
| L'agent se fait ses captures ordinateur et téléphone avant de finir                                                     | P9.2                           | outil `look` de Pono pour l'agent                                         |
| Captures page entière ou la partie désignée                                                                             | P10.1                          | `look` prend un chemin ; capture page entière                             |
| CI obligatoire ; une CI rouge fait reprendre l'agent, la spec ne passe jamais « À relire » en rouge                     | C3, 17 décembre                | webhook de la CI → reprise, nombre de reprises dans la méthode            |
| Vérificateur séparé de l'agent (autre session), qui ne voit que les critères et les captures                            | C5, 17 décembre ; E6           | session séparée de l'agent de la personne, dans un dossier vide           |
| Juger selon la demande, jamais reprocher ce qui a été demandé                                                           | §4, « Juger selon la demande » | le vérificateur ne juge que les critères écrits                           |
| La méthode est une donnée ; 018 ajoute sa section                                                                       | D-027                          | section `quality` de la méthode                                           |
| Assistant d'abord, Pono ne bloque jamais                                                                                | mémoire                        | le verdict informe le « oui », il ne l'empêche pas                        |
| Multi-assistants : tout passe aussi par un outil ou un fichier lisible                                                  | mémoire                        | skills écrites dans `~/.pono/skills` (lisibles par tout agent) et natives |

## Grille UX

| Personne / moment          | Avant la 018                                  | Après la 018                                                                                 |
| -------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Demande d'une page visible | l'agent écrit sans méthode de design          | l'agent lit et suit la skill de design de la méthode avant tout changement visible           |
| L'agent finit une page     | il ne voit pas son rendu                      | il appelle `look` (ordinateur et téléphone), voit l'image et corrige                         |
| La PR est livrée           | la personne relit seule                       | un vérificateur séparé juge chaque critère (réussi, échoué, incertain) avec une phrase       |
| Relecture dans la console  | critères seuls                                | critères avec le verdict de chacun ; rien n'empêche « oui »                                  |
| Relecture dans le chat     | « oui » ou « changer »                        | l'écran montre le verdict ; l'assistant le dit avant de demander « oui »                     |
| La CI est rouge            | la spec attend la personne, CI rouge affichée | Pono relance l'agent avec les contrôles en échec (deux fois au plus par défaut), puis le dit |
| Téléphone                  | —                                             | verdict lisible à 390 px                                                                     |

## Critères (écrits avant l'exécution)

| #   | Critère         | Réussi si                                                                                                                                                                      |
| --- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | Section qualité | `MethodFile` accepte `quality` (skills, pages à regarder, vérificateur oui/non, reprises CI 0 à 3) ; une valeur fausse est dite en une phrase ; les six méthodes de base l'ont |
| C2  | Skills          | `packages/skills` porte `impeccable` (adaptée à la v3) et `frontend-design`, avec licence Apache-2.0 et source ; aucune skill dans le code d'une feature                       |
| C3  | Installation    | à chaque travail, les skills de la méthode sont écrites dans le sandbox (`~/.pono/skills`, `~/.claude/skills`, `~/.codex/skills`) et la consigne dit de les lire et suivre     |
| C4  | Outil `look`    | l'agent reçoit l'image de son application (chemin, ordinateur ou téléphone) ; un chemin hors de l'application est refusé ; sans travail en cours, refusé                       |
| C5  | Vérificateur    | après une PR livrée, une session séparée de l'agent, dans un dossier vide, sans outil de Pono, reçoit seulement les critères et les captures et rend un verdict par critère    |
| C6  | Verdict gardé   | le verdict (réussi, échoué, incertain, une phrase) est gardé par spec, sous RLS ; le journal le note sans texte de la personne                                                 |
| C7  | Verdict montré  | page de la spec (console), écran du chat et `project_status` ; jamais de blocage du « oui »                                                                                    |
| C8  | CI rouge        | un webhook signé « contrôles terminés en échec » sur la branche d'une spec à relire relance l'agent avec les noms des contrôles, au plus `ci_retries` fois, puis le dit        |
| C9  | E6 à l'aveugle  | sur une vraie PR, le vérificateur dit « échoué » pour un critère que la page ne tient pas, et « réussi » pour ceux qu'elle tient                                               |
| C10 | Textes          | fr et en par paraglide ; aucun texte en dur                                                                                                                                    |
| C11 | Essai réel      | sur un vrai projet : la consigne de design suivie (skill lue au journal), `look` appelé, verdict montré dans la console et le chat                                             |
| C12 | CI              | job `check` vert sur la PR                                                                                                                                                     |

## Hors de la 018

- Images du site (photos, banques, génération) : 018b.
- Bilan et plan réajusté : 019.
- Vérificateur d'un autre modèle que l'agent de la personne : plus tard (la 018 prend une autre
  session du même agent, ce que C5 permet).
