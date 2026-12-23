# 029 — Mon application à mon adresse

## Pourquoi

La version en ligne répond à une adresse technique donnée par l'hébergeur. Un client ne la retient pas et s'en
méfie. La personne veut `cafe-des-arts.fr`, sans apprendre ce qu'est un enregistrement DNS ni risquer de couper
son site ou ses e-mails.

## Ce qui a été décidé avant

| Source                  | Ce qui est tenu                                                             |
| ----------------------- | --------------------------------------------------------------------------- |
| Vague 2 (D-004, 029)    | domaine personnalisé de l'application                                       |
| D-057, D-058 (025, 026) | l'hébergeur est celui de la personne ; rien ne va en ligne sans son « oui » |
| Règles Kete             | aucune interrogation répétée ; vérification à l'heure pile au plus          |
| Assistant d'abord       | tout se fait aussi depuis le chat                                           |
| Demande de l'auteur     | l'hébergement et ses outils sont ceux de la personne                        |

## Ce que l'essai a montré (23 décembre 2026, sites jetables chez Netlify)

| Fait                                                                 | Conséquence                                              |
| -------------------------------------------------------------------- | -------------------------------------------------------- |
| Poser le domaine avant le certificat ne coupe pas l'ancienne adresse | aucun visiteur n'est perdu pendant l'attente             |
| Le certificat est refusé tant que le DNS ne mène pas au site         | Pono lit le DNS d'abord                                  |
| **Trois changements de domaine par heure au plus**                   | Pono pose le domaine une seule fois, quand tout est prêt |
| Un domaine déjà utilisé ailleurs chez l'hébergeur est refusé         | une phrase claire                                        |
| `cafe.fr` et `www.cafe.fr` vont ensemble chez Netlify                | Pono demande les deux enregistrements                    |

## Choix

1. **Trois gestes** : écrire son adresse ; recopier un ou deux enregistrements là où le domaine est géré ; c'est tout.
   Pono vérifie au clic, puis à chaque heure pile pendant sept jours, et met le domaine en service seul.
2. **Le mot de la personne** est donné en écrivant l'adresse. La même version est remise en ligne avec sa nouvelle
   adresse (`APP_URL`), sans toucher au code ni à la base ; elle ne compte pas comme une version où revenir.
3. **Pono lit le DNS chez celui qui gère le domaine**, pas dans un cache : un changement se voit tout de suite.
4. **Chaque enregistrement a son état** : trouvé, pas encore, mène ailleurs (avec ce qui est lu), adresse IPv6 de trop.
5. **`cafe.fr` et `www.cafe.fr`** marchent tous les deux ; celui qu'on a écrit est le principal.
6. **Les e-mails ne sont pas touchés** : l'écran le dit, et ne demande jamais de changer les serveurs de noms.
7. **L'ancienne adresse marche toujours.** Retirer le domaine la remet comme adresse principale, et rappelle
   d'enlever les enregistrements : sinon, quelqu'un d'autre pourrait s'en servir.
8. Un domaine par projet, sur la version en ligne seulement. Pono n'achète pas de domaine et ne demande aucun accès à
   celui qui le gère.
9. Après un retour en arrière, le domaine attend la mise en ligne suivante : remettre en ligne publierait l'autre version.

## Grille UX (Projet → Publier → « Ton domaine »)

| Question de la personne    | Réponse à l'écran                                                                 |
| -------------------------- | --------------------------------------------------------------------------------- |
| Où en est mon adresse ?    | un état en haut : à régler, sécurisation, en service                              |
| Que dois-je faire, et où ? | les lignes à recopier, un bouton « Copier » chacune, et chez qui (« géré par … ») |
| Est-ce que c'est bon ?     | un état par ligne ; ce qui est lu quand c'est faux                                |
| Combien de temps ?         | souvent quelques minutes, parfois un jour ; la page peut être fermée              |
| Mes e-mails ? Mon site ?   | rien ne change pour eux pendant ce temps                                          |
| Et si je change d'avis ?   | « Retirer », ce que ça fait, ce qu'il reste à enlever                             |

## Critères (réussi / échoué)

| #   | Critère                                                                                                             |
| --- | ------------------------------------------------------------------------------------------------------------------- |
| C1  | Une adresse écrite de toutes les façons (`https://`, majuscules, accents, barre) est comprise ; le reste est refusé |
| C2  | Un nom qui n'existe pas, déjà pris dans Pono ou chez l'hébergeur : chacun sa phrase                                 |
| C3  | Les bons enregistrements, avec le bon nom court, pour `cafe.fr`, `www.cafe.fr` et `boutique.cafe.fr`                |
| C4  | Chaque état d'enregistrement est juste, IPv6 et relais compris                                                      |
| C5  | L'hébergeur n'est touché que lorsque tout le DNS est bon, et une seule fois                                         |
| C6  | Le domaine entre en service seul : certificat, `APP_URL`, page vérifiée ; la base et le code ne bougent pas         |
| C7  | Pendant ce temps, l'ancienne adresse répond                                                                         |
| C8  | La vérification est à l'heure pile, seulement pour les domaines en attente, sept jours ; sinon aucune requête       |
| C9  | Un redémarrage de Pono reprend ce qui était en cours                                                                |
| C10 | « Revenir à la version d'avant » ignore le changement d'adresse                                                     |
| C11 | Retirer remet l'ancienne adresse ; retirer le site ou le projet retire le domaine                                   |
| C12 | Le domaine d'un autre compte n'est ni lu ni changé                                                                  |
| C13 | Chat : donner l'adresse, lire les enregistrements et leur état, retirer                                             |
| C14 | Clavier ; aucun débordement à 1920, 1366, 1024 et 390 px, en français et en anglais                                 |
| C15 | Essai réel : un vrai nom, un vrai certificat, le site ouvert à cette adresse, puis retiré                           |
| C16 | Contrôles, tests, Impeccable, CI ; confidentialité à jour                                                           |

## Hors de cette spec

Acheter un domaine ; e-mails à cette adresse ; plusieurs domaines ; réglage automatique chez celui qui gère le
domaine ; domaine de la version de test ; adresse du projet dans la passation (030).
