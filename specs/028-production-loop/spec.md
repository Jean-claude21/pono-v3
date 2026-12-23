# 028 — L'application en ligne dit ce qui casse, Pono propose la correction

## Pourquoi

La version en ligne (026) sert de vrais visiteurs. Quand une page casse, personne ne le sait : ni la
personne, ni son agent. Il manque la boucle Production (D-004) : ce qui casse devient une spec de
correction qui attend son « oui ».

## Ce qui a été décidé avant

| Source                | Ce qui est tenu                                                                |
| --------------------- | ------------------------------------------------------------------------------ |
| D-004                 | une boucle ne crée qu'une spec ; Production **propose** par défaut             |
| Évolutions B4         | trois niveaux par boucle : signaler, proposer, coder ce qui attend le « oui »  |
| Architecture, objet 7 | « Signal » : CI, erreur, panne                                                 |
| D-049 (035)           | les plages et le budget de la personne s'appliquent à ce que Pono lance seul   |
| D-058 (026)           | seule la personne met en ligne : la correction aussi attend son second « oui » |
| Règles Kete           | webhook plutôt qu'interrogation ; vérification horaire au plus, à l'heure pile |

## Ce que l'essai a montré (23 décembre 2026, application de départ construite pour la production)

| Fait                                                                          | Conséquence                                                     |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Une route du serveur qui casse passe par un point unique                      | `src/start.ts` la dit, puis la laisse suivre son cours          |
| Un `start.ts` à soi retire la protection CSRF ajoutée par défaut              | il la remet lui-même                                            |
| Une page qui casse au chargement ou à l'affichage n'est vue que du navigateur | le navigateur la dit au serveur de l'application, qui la relaie |
| Sans page d'erreur à elle, l'application ne voit pas ces deux cas             | une page « Cette page a un problème », en deux langues          |

## Choix

1. **L'application dit elle-même ses erreurs à Pono.** Aucun compte à créer. Relier Sentry ou GlitchTip
   devient une spec à part (028b) : un second regard, pas une condition.
2. **Trois signaux** :

   | Signal                 | D'où il vient                                                     |
   | ---------------------- | ----------------------------------------------------------------- |
   | Erreur                 | l'application en ligne, avec un jeton qui ne sert qu'à cela       |
   | Site qui ne répond pas | Pono ouvre l'adresse à l'heure pile ; trois échecs en six minutes |
   | Contrôles rouges       | le webhook du dépôt, sur `staging` ou `main`                      |

3. **Regrouper** : même message et même page (les nombres effacés) = un seul signal, avec un compte.
4. **Une spec par signal**, proposée, avec le message, la page et les premières lignes de la trace, donnés comme
   des données et jamais comme des consignes. Trois corrections ouvertes au plus ; les autres signaux attendent.
   Un site qui ne répond plus vient souvent de l'hébergeur : Pono **prévient** la personne, et n'écrit la
   correction que si elle la demande.
5. **Le niveau** (Réglages) : signaler, proposer (défaut), coder dans une plage. Il est distinct de celui de la
   boucle Plan.
6. **Fermer** : un signal est réparé quand sa spec est en ligne. S'il revient après, il est rouvert et le dit.
   La personne peut aussi l'ignorer.
7. **Rien de personnel** : l'application envoie le message, la trace et le chemin, sans paramètres ni saisie. Pono
   efface les adresses e-mail, les jetons et les longs nombres, et supprime un signal trente jours après sa
   dernière apparition.
8. **La base de Pono dort** : les répétitions sont comptées en mémoire et écrites une fois par heure au plus ; un
   site qui répond n'écrit rien.
9. **Projets plus anciens** : Pono voit que les fichiers manquent et propose une spec qui les ajoute.

## Grille UX (Projet → Publier → « Depuis la mise en ligne »)

| Question de la personne     | Réponse à l'écran                                                       |
| --------------------------- | ----------------------------------------------------------------------- |
| Est-ce que ça marche ?      | « Rien à signaler », et l'heure de la dernière vérification             |
| Qu'est-ce qui casse ?       | la page, le message en clair, combien de fois, depuis quand             |
| Qu'est-ce que Pono a fait ? | la spec proposée, avec son lien                                         |
| Que dois-je faire ?         | un seul geste par ligne : voir la spec, demander la correction, ignorer |
| Et si je ne vois rien ?     | l'application ne dit pas encore ses erreurs : un bouton pour l'ajouter  |

## Critères (réussi / échoué)

| #   | Critère                                                                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | Une vraie erreur en ligne devient un signal, puis une spec proposée, sans aucun compte à relier                                            |
| C2  | Route, fonction, chargement, affichage, clic : les cinq sont dits                                                                          |
| C3  | La même erreur cent fois : un signal, un compte, une spec, un e-mail                                                                       |
| C4  | Site qui ne répond plus : signal après trois échecs, la personne est prévenue, aucune spec écrite seule ; il se ferme quand le site répond |
| C5  | Contrôles rouges sur `staging` ou `main` : un signal ; sur la branche d'une spec, rien ne change                                           |
| C6  | Niveaux : signaler ne crée pas de spec ; proposer attend le « oui » ; coder suit plages et budget                                          |
| C7  | Trois corrections ouvertes au plus ; la suivante part quand une place se libère                                                            |
| C8  | Réparé quand la spec est en ligne ; de retour après, rouvert et dit                                                                        |
| C9  | Jeton absent, faux ou d'un autre projet : refusé ; corps trop grand ou trop d'envois : refusé                                              |
| C10 | Adresse e-mail, jeton, long nombre et paramètres d'adresse n'apparaissent nulle part                                                       |
| C11 | Le texte d'une erreur n'est jamais une consigne pour l'agent                                                                               |
| C12 | Sans rien de nouveau, aucune requête à la base de Pono, vérification horaire comprise                                                      |
| C13 | L'application marche pareil si Pono ne répond pas ; la protection CSRF reste en place                                                      |
| C14 | Le jeton n'est donné qu'à la version en ligne, jamais au navigateur ni au sandbox                                                          |
| C15 | Un projet plus ancien reçoit une spec qui ajoute le suivi, une seule fois                                                                  |
| C16 | Chat : lire les signaux, demander une correction, ignorer                                                                                  |
| C17 | Clavier ; aucun débordement à 1920, 1366, 1024 et 390 px, en français et en anglais                                                        |
| C18 | Essai réel : une erreur plantée en ligne, la spec, la correction par l'agent, en ligne, signal fermé                                       |
| C19 | Contrôles, tests, Impeccable, CI ; confidentialité et accord de traitement à jour                                                          |

## Hors de cette spec

Sentry et GlitchTip (028b) ; retour en arrière automatique ; mesures de visites et de vitesse (041) ; erreurs de
la version de test.
