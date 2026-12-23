# 029 — essai réel (23 décembre 2026)

Un projet d'essai publié chez Netlify, la console et le chat de Pono, et deux vrais noms temporaires sous
`kete.digital`, dont le DNS est géré chez Cloudflare. Tout a été effacé ensuite ; la zone est revenue à ses
9 enregistrements.

## Premier passage : un défaut trouvé

| Étape                                       | Vu                                                                           |
| ------------------------------------------- | ---------------------------------------------------------------------------- |
| « pas une adresse », puis un nom inexistant | une phrase pour chacun                                                       |
| `https://ESSAI-029.KETE.DIGITAL/`           | compris : `essai-029.kete.digital`, CNAME à écrire, géré chez cloudflare.com |
| Avant l'enregistrement                      | « Mène ailleurs » : la zone a un enregistrement `*`                          |
| Enregistrement ajouté, « Vérifier »         | trouvé tout de suite, domaine posé chez l'hébergeur                          |
| Mise en service                             | **trop tôt** : certificat accepté (200) mais pas délivré, `https` en erreur  |

Corrigé : Pono redemande le certificat toutes les 30 secondes et ne continue qu'en le voyant délivré.
Demandé une seconde fois, il est arrivé en 20 secondes.

## Second passage, avec la correction

| Étape                                                 | Vu                                                                  |
| ----------------------------------------------------- | ------------------------------------------------------------------- |
| Retirer, alors que l'hébergeur limite les changements | refusé avec la raison ; rien ne bouge                               |
| Retirer une heure après, au clavier                   | ancienne adresse remise, même version en ligne en 20 s              |
| Le nom retiré, son enregistrement encore là           | 404                                                                 |
| Autre nom donné dans le chat                          | l'enregistrement, son état et ce qui est lu à la place              |
| Vérifier dans le chat                                 | « It is being secured »                                             |
| Pono coupé 7 s après, puis relancé                    | repris au démarrage : certificat, mise en ligne, en service en 35 s |
| `https://` / `http://` / ancienne adresse             | 200 / 301 vers `https` / 200                                        |

## Coolify

Une image jetable sur un vrai serveur, avec les mêmes appels que l'adaptateur : domaine accepté, conflit refusé
en 409, ancienne adresse et domaine à 200 avec un vrai certificat 6 secondes après le déploiement.
