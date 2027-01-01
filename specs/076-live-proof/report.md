# 076 — Rapport

Essai en cours. Chaque défaut trouvé est corrigé dans Pono, jamais dans l'application.

## Trouvé et corrigé

| Défaut                                                                                                                                              | Correction                                                                                                             |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| La page d'une spec disait « dis à l'agent quoi faire » alors que Pono venait de le renvoyer au travail, et restait figée                            | L'état ne demande plus rien pendant le départ, et la page suit les mouvements par un flux en mémoire                   |
| Un parcours ne se jouait qu'au format ordinateur : « sur téléphone » restait un doute à chaque passage                                              | `device: phone` dans les parcours, expliqué à l'agent                                                                  |
| Le vérificateur doutait du style et du prix, sans avoir lu ce que la personne avait demandé                                                         | Il lit la demande, comme une donnée                                                                                    |
| Un critère de la maquette portait sur l'organisation du code, invisible sur une capture                                                             | Retiré des critères, gardé dans la demande                                                                             |
| Une vérification locale était refusée comme un accès extérieur : la règle coupait la commande sur une barre verticale placée dans un nom de fichier | La commande est lue comme un shell la lit, guillemets et sous-commandes compris ; au moindre doute, elle reste refusée |
| Après ce refus, l'agent disait « fini » et le travail restait sans suite                                                                            | Pono lui dit de continuer sans la commande, trois fois au plus                                                         |
| Un seul appel pendant que l'API ne répond pas arrêtait toute la console                                                                             | L'appel reçoit une réponse 502, la console continue                                                                    |
| Une coupure montrait « Something went wrong! fetch failed »                                                                                         | Une page lisible, en français et en anglais, avec « Réessayer »                                                        |
| En affichage Simple, les notes internes de l'agent apparaissaient en anglais                                                                        | Elles sont dans l'affichage Technique, mises en forme                                                                  |
| Un ancien critère pouvait contredire la dernière remarque de la personne                                                                            | Le vérificateur suit la remarque la plus récente, et le dit                                                            |
| La demande de fusion prenait pour titre la dernière remarque                                                                                        | Elle garde la première demande de sa branche                                                                           |
| Une capture prise juste après le commit pouvait manquer : « Pas de capture pour ce travail »                                                        | Pono la redemande une fois, huit secondes plus tard                                                                    |
| L'onglet Application affichait « Pas encore d'image » pendant la lecture                                                                            | Rien n'est affirmé tant que la lecture n'est pas finie                                                                 |
| Une page cassée dans le navigateur était renvoyée à l'agent sans l'erreur : « la page affichée signale un problème »                                | L'agent reçoit l'étape où le parcours casse et ce que le navigateur a dit ; la personne n'en voit rien                 |
| Pendant que l'agent repartait sur une demande, la page disait « le dernier travail n'a rien poussé »                                                | Rien n'est demandé tant qu'il démarre                                                                                  |
| Un travail dont la capture manque n'avait aucune image                                                                                              | Celle de la vérification est montrée                                                                                   |
| L'essai offert s'est terminé en plein travail et la spec est restée arrêtée, alors qu'un agent de la personne était relié                           | L'agent relié continue sur la même branche ; les fichiers en cours sont gardés                                         |
| Un agent sans connexion valable donnait « L'agent a répondu par une erreur. Relance le travail. »                                                   | Pono reconnaît le refus de connexion du protocole, quel que soit l'agent, et dit de refaire la connexion               |
| Le modèle de l'essai offert était montré avec une adresse technique, comme « ton fournisseur, avec ta connexion »                                   | « Le sandbox : modèle inclus de l'essai offert »                                                                       |

## Gestes de la personne pendant l'essai

- « Oui, je garde » sur la maquette (spec 001).
- « Oui, construis » sur la spec 002, proposée par Pono.
- « Continue là où tu t'es arrêté et termine les pages. » : nécessaire à cause du refus ci-dessus, avant sa correction.
- Sur la spec 003, qui attendait une adresse d'envoi : « N'envoie pas d'e-mail : garde les adresses dans la base de données du projet, et dis au visiteur que sa place est réservée. »
- La même réponse sur la spec 004 (formulaire de contact).
- Quand la boucle s'est arrêtée sur la spec 004 : « La page de contact est cassée : quand je l'ouvre, je ne vois pas le formulaire. Répare-la. »
- Le choix de l'hébergeur déjà relié, puis « Publier la version de test ».

## Passages

| Spec                          | Passages  | Résultat                                                                                                                |
| ----------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------- |
| 001 Maquette à toucher        | 4         | Renvoyée seule à l'agent ; doutes impossibles à lever avant les corrections, puis gardée                                |
| 002 Accueil et pages          | 1         | 4 critères sur 4, parcours au téléphone compris                                                                         |
| 003 Formulaire de réservation | 1         | 3 critères sur 3 ; la remarque de la personne l'emporte sur le critère qui la contredisait                              |
| 004 Formulaire de contact     | 3, puis 3 | Arrêtée sans progrès au troisième ; après une phrase de la personne, trois passages seuls : 6, 4, puis 4 critères sur 4 |

L'API locale a été arrêtée puis relancée pendant que l'agent construisait la spec 003 : le travail a été repris là où il en était, et la console a continué de répondre.

La spec 004 montre pourquoi l'erreur du navigateur compte. Au deuxième passage, la correction de l'agent cassait la page, alors que ses 36 tests réussissaient. Sans l'erreur, il a changé les parcours, puis accusé un ancien serveur : deux passages sans progrès, et Pono s'est arrêté en le disant. Avec « ReferenceError: Buffer is not defined », il a trouvé la cause au premier essai : le pilote de la base de données partait dans la page du visiteur.

## Version de test

Publiée en 32 secondes chez l'hébergeur de la personne. Une réservation complète y a été faite avec une adresse inventée, au format téléphone, sans erreur. Garder la spec 004 l'a mise à jour toute seule.

## Connexion de l'agent expirée

Le 1er janvier, la spec 005 a été renvoyée à l'agent relié : refusée, car la connexion collée le 18 décembre avait expiré. La page Connexions affichait pourtant « Relié ». Pono lit maintenant la date de fin dans le fichier collé, affiche « Expirée depuis le… » avec le champ pour la refaire, refuse un fichier déjà expiré et ne propose plus cet agent. Prouvé par un test sur une vraie base ; les captures `sign-in-ended*.png` utilisent une date mise à la main dans la base locale.

À la reprise du même jour, un reste du défaut est apparu : la date d'une ancienne connexion n'était lue qu'au moment de s'en servir. Pono a donc encore choisi l'agent expiré une fois, pour un travail refusé, avant de passer à l'agent connecté dans le projet. La date est maintenant lue avant le choix de l'agent. La relance suivante est partie avec l'agent connecté depuis le projet, sans terminal, et la spec 005 a été construite.

## Des critères « incertains » sans fin

Sur la spec 007 de l'essai (langues), la boucle de qualité s'est arrêtée après trois passages : 1 critère réussi, 3 incertains, « aucune capture ne montre la confirmation du contact ». L'agent avait pourtant écrit les bons parcours. La cause était dans Pono :

1. Les 24 images données au vérificateur étaient prises dans l'ordre des parcours : les derniers n'en avaient plus. Elles sont maintenant partagées entre tous les parcours, en gardant d'abord l'endroit où un parcours casse, puis les images demandées.
2. Un nom de parcours de plus de 80 lettres faisait perdre le parcours entier. Il est maintenant raccourci.
3. Un texte vérifié en bas de page n'était pas sur l'image. La page défile maintenant jusqu'à lui.
4. Les textes que le navigateur a réellement trouvés sont dits au vérificateur comme des faits.

Rejouée avec la correction, la même spec donne 4 critères réussis sur 4, ses huit parcours joués. L'agent n'avait changé que les noms des parcours.

## Ce qu'aucune image ne montre

La spec 008 de l'essai (moteurs de recherche) a donné quatre critères incertains : un titre d'onglet, une description ou une consigne aux moteurs ne se voient pas sur une image, et l'agent a été relancé pour rien. Le navigateur lit maintenant ces informations dans la page à chaque image (langue, titre, description, consigne aux moteurs, versions dans d'autres langues) et Pono les donne au vérificateur comme des données. L'agent sait aussi qu'il doit ouvrir ces pages dans un parcours, dans chaque langue.

Rejouée, la spec a réussi le critère 3, mais les pages ouvertes avec « ?lang=en » étaient introuvables : Pono mettait la fin de l'adresse dans le nom de la page. Elle est maintenant ajoutée à l'adresse, sans jamais remplacer la clé de l'aperçu.

Un redémarrage du serveur pendant que Pono photographiait les pages faisait perdre la vérification : la spec restait « à relire » sans verdict. La vérification n'est maintenant retirée de la liste qu'une fois lancée ; après un redémarrage, elle est refaite, une seule fois.

## Mise en ligne, et un but sans chiffre

L'application d'essai est en ligne depuis le 1er janvier. Le but prévu a démarré seul à cette première mise en ligne, avec ses garde-fous. Mais l'application ne comptait ni ses visites, ni son taux d'inscription, ni les problèmes signalés : le but attendait un chiffre que personne ne produisait, et l'écran n'offrait rien à faire.

La carte du but nomme maintenant ce qui manque et propose « Les faire compter ». Un clic a créé et lancé la spec 010 de l'essai.

Cette spec a d'abord eu 1 critère réussi et 4 incertains : « aucune capture ne montre le chiffre ». L'agent, renvoyé, n'avait rien à changer. Pono lit maintenant lui-même les chiffres que l'aperçu dit, et le résultat des contrôles du dépôt. Sur le même code, le second passage donne 5 critères réussis sur 5 (2 visites, 1 réservation, donc 0,5 ; 2 problèmes signalés par les parcours).

Le bilan de la spec a ensuite proposé de multiplier le taux par 100, ce qui l'aurait faussé : une part va de 0 à 1 et Pono l'affiche en pourcentage. La proposition a été abandonnée, et la règle est maintenant écrite pour le vérificateur et dans la fonctionnalité prête « visits ».

Un travail qui n'avait rien à changer affichait « Pas de capture pour ce travail » : il montre maintenant l'image prise pendant la vérification.

Au premier tour, la spec proposée disait « 1,4 % (100 % avant, -99 %) » : la semaine d'avant n'avait qu'une visite, qui s'était inscrite. Une période qui n'atteint pas le minimum de visites du but n'est plus comparée. La courbe du but montrait aussi « 1 % » pour 1,4 % : une part garde maintenant une décimale.

**Premier tour, 1er janvier.** L'agent s'est arrêté à la limite d'usage de l'abonnement ; Pono l'a dit, puis l'a relancé seul à l'heure annoncée. Trois défauts de Pono trouvés et corrigés :

- deux critères écrits par Pono (« la raison est écrite », « la façon de compter n'a pas changé ») ne se voyaient sur aucune image : 1 réussi sur 3. Pono lit maintenant lui-même les fichiers changés, ceux qui comptent, et ce que disent les documents du projet. Sur le même code : 3 sur 3 ;
- un travail qui n'avait rien à changer affichait encore « Pas de capture pour ce travail » : la page montre maintenant les images de la version d'avant ;
- le bilan reproposait « Mise en ligne », déjà faite et déjà abandonnée par la personne : il sait maintenant que publier est un bouton de Pono, et ce que la personne a écarté.

**« Donner mon avis » (C8).** Un avis laissé sur le site public, au format téléphone, arrive mot pour mot dans la colonne « À décider ». La version de test garde les siens sans prévenir Pono : un essai ne se mélange pas aux vrais visiteurs.
