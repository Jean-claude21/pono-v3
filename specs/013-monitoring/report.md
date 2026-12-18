# 013 — Rapport des critères

| Critère               | Résultat   | Preuve                                                                                                                                                                           |
| --------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1 Erreurs regroupées | réussi     | `monitoring.test.ts` : deux erreurs semblables → une ligne, compte 2, exemple `pono-pass-[hidden]` ; jetons, paramètres d'adresse, mots de passe et longues chaînes effacés      |
| C2 Erreurs du serveur | réussi     | `app.test.ts` : la 500 est signalée, la 409 et la 404 ne le sont pas                                                                                                             |
| C3 Santé à la demande | réussi     | `monitoring.test.ts` : chaque vérification rend vrai ou faux et sa durée ; la panne simulée est dite, nettoyée, sans faire tomber la page                                        |
| C4 Coûts par projet   | réussi     | `monitoring.test.ts` : 1,20 $ d'une instance arrêtée + 0,30 $ d'une active → 1,50 $ au bon projet ; 0,50 $ hors projets ; total 2,00 $, plafond 10 $                             |
| C5 Minutes            | réussi     | `monitoring.test.ts` : 45 min en 2 travaux, le mois précédent à part ; réel : 3 min en 13 travaux, égal à la somme des durées en base (3,3 min)                                  |
| C6 Montants protégés  | réussi     | `monitoring.test.ts` et réel : 403 pour un membre, corps sans montant ni projet ; `/v1/me/minutes` ne rend que `minutes` et `works` ; un membre qui ouvre `/admin` revient à `/` |
| C7 Réel               | réussi     | `proofs/monitoring-013.json` : 4 vérifications réelles (base 5 ms, sandboxes, code, bases ~200 à 400 ms) ; vraie dépense du mois chez l'hébergeur ; vraie consommation Neon      |
| C8 Captures           | réussi     | `proofs/41` à `47` : administration (ordinateur, téléphone, anglais, sombre), accueil (ordinateur, téléphone), membre refusé ; aucun débord (`overflow-013.json`)                |
| C9 CI verte           | voir la PR | job `check`                                                                                                                                                                      |

Constats de l'essai réel :

1. **La dépense des projets effacés n'a plus de projet** : les projets d'essai 008 à 010 ont été effacés
   avant que les instances soient gardées, et l'instance suit son projet quand il est effacé. Leur
   dépense apparaît donc sur une ligne à part, « Instances sans projet Pono actif » (3,51 $ ce mois-ci,
   avec l'usage du même compte par la v2). Le total reste exact.
2. **Une petite dépense lue « 0,00 $ »** : sous un cent, le montant s'affiche maintenant à quatre
   décimales (0,0047 $), pour qu'un court essai ne passe pas pour gratuit.
3. **La jauge du plafond restait grise** (élément `meter` stylé différemment selon le navigateur) :
   remplacée par une barre simple, orange au-delà de 80 % du plafond.
4. Aucune erreur réelle n'a été gardée pendant l'essai : le regroupement est prouvé par les tests.
   L'adresse e-mail du compte administrateur est masquée dans les captures.
