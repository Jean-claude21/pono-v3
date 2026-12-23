# 028b — Suivre les erreurs aussi dans Sentry ou GlitchTip

## Pourquoi

Depuis la 028, l'application en ligne dit ses erreurs à Pono, qui propose la correction. Certaines
personnes ont déjà un outil de suivi : leurs alertes, leur historique, leur équipe y sont. Elles veulent
y retrouver l'application, sans rien coller à la main, et garder cette trace si elles quittent Pono.

## Ce qui a été décidé avant

| Source       | Ce qui est tenu                                                                  |
| ------------ | -------------------------------------------------------------------------------- |
| D-054 (038d) | chacun ses comptes, par catégorie, choisis par projet ; clé essayée puis scellée |
| D-059 (028)  | cet outil est un second regard, jamais une condition : sans lui, rien ne change  |
| Maquette     | Connexions → Outils, Projet → Outils ; style inchangé ; vrais logos              |
| Règles Kete  | aucun sondage : Pono n'interroge pas l'outil                                     |

## Ce que l'essai de l'API a montré (23 décembre 2026)

| Fait                                                                 | Conséquence                                            |
| -------------------------------------------------------------------- | ------------------------------------------------------ |
| GlitchTip répond aux mêmes chemins que Sentry                        | un seul adaptateur, deux outils                        |
| GlitchTip dit les droits du jeton                                    | un jeton trop faible est refusé dès la connexion       |
| Recréer un projet du même nom en fait un second (« -2 »)             | Pono retrouve d'abord celui qui existe                 |
| Une erreur s'envoie en une requête                                   | aucune bibliothèque ajoutée à l'application            |
| Sentry a deux régions (États-Unis, Allemagne) dans son schéma publié | les deux sont lues, la région est gardée avec l'équipe |

## Choix

1. **Catégorie « Suivi des erreurs »**, facultative : GlitchTip (en ligne ou chez soi, avec son adresse) et Sentry.
2. **Pono crée le projet** chez l'outil, dans l'équipe choisie, nommé `pono-<projet>`, et donne à l'application
   son adresse d'envoi (`ERRORS_DSN`), pour la production seulement. S'il existe déjà, il est repris.
3. **L'application envoie elle-même** : l'outil reçoit l'erreur même si Pono ne répond pas. La copie vers Pono reste.
4. **Arrêter ne supprime rien chez l'outil** : l'historique appartient à la personne. L'application cesse d'envoyer à
   la mise en ligne suivante. Pono n'a donc pas besoin du droit de supprimer.
5. **Rien de personnel** : message (adresses e-mail effacées), trace et page sans paramètres. Ni adresse IP, ni compte.
6. **Une application plus ancienne** ne sait pas envoyer : Pono le voit au fichier manquant et propose la même spec
   de mise à jour que la 028.
7. L'agent ne lit pas l'outil : ce qu'il lui faut est déjà dans la spec de correction.

## Grille UX

| Question de la personne        | Où                  | Réponse à l'écran                                   |
| ------------------------------ | ------------------- | --------------------------------------------------- |
| En ai-je besoin ?              | Projet → Outils     | « Facultatif : Pono suit déjà les erreurs »         |
| Quelle clé créer ?             | Connexions → Outils | les droits à cocher et le lien direct vers la page  |
| Quand est-ce que ça commence ? | Projet → Outils     | « à la prochaine mise en ligne »                    |
| Où voir mes erreurs ?          | Outils et Publier   | un lien direct vers le projet chez l'outil          |
| Et si j'arrête ?               | Projet → Outils     | ce qui cesse, et que rien n'est effacé chez l'outil |

## Critères (réussi / échoué)

| #   | Critère                                                                                                        |
| --- | -------------------------------------------------------------------------------------------------------------- |
| C1  | Relier : clé fausse, trop faible, adresse privée ou en http refusées, chacune avec sa phrase                   |
| C2  | Choisir une équipe crée le projet chez l'outil ; choisir de nouveau le reprend, sans doublon                   |
| C3  | `ERRORS_DSN` est un secret de production seulement ; jamais dans une réponse, le journal ou la version de test |
| C4  | Une erreur en ligne arrive chez l'outil avec le message, la page et la trace, et toujours à Pono               |
| C5  | L'outil ne répond pas : l'application marche pareil et Pono reçoit l'erreur                                    |
| C6  | Sans outil, rien ne part ailleurs qu'à Pono                                                                    |
| C7  | Adresses e-mail et paramètres d'adresse n'arrivent pas chez l'outil                                            |
| C8  | Arrêter retire le secret, laisse le projet chez l'outil ; un compte utilisé ne se retire pas                   |
| C9  | Une application plus ancienne : la phrase le dit, un bouton crée la spec, une seule fois                       |
| C10 | Lien direct vers l'outil dans Outils et dans « Depuis la mise en ligne » ; le chat le donne aussi              |
| C11 | Clavier ; aucun débordement à 1920, 1366, 1024 et 390 px, en français et en anglais ; vrais logos              |
| C12 | Essai réel avec un vrai GlitchTip : relier, choisir, erreur reçue, arrêter                                     |
| C13 | Contrôles, tests, Impeccable, CI ; confidentialité et accord de traitement à jour                              |

## Hors de cette spec

Lire les erreurs de l'outil dans Pono ; alertes de l'outil ; mesures de vitesse ; Sentry installé chez soi.
