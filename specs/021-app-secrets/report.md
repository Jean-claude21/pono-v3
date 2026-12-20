# 021 — rapport

Date : 2026-12-20. Essai réel sur `essai-c9` : `proofs/real-run.md`. Détecteur Impeccable lancé sur
les fichiers changés.

| #   | Critère                          | Résultat  | Preuve                                                                                                                                |
| --- | -------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Scellé, jamais rendu             | ✅ réussi | `secrets.test.ts` (réponses, base, journal) ; réel : valeur absente de la page, des tables, du log, du dépôt ; preuve 04              |
| C2  | Refus précis                     | ✅ réussi | `secrets.test.ts` (nom, nom réservé, vide, 8 Kio, portée, service, 40 au plus) ; réel : preuve 07                                     |
| C3  | Remplacer, retirer, journal, RLS | ✅ réussi | `secrets.test.ts` : remplacé, retiré, journal nom et portée seulement, rôle sans privilège ne voit rien, valeur copiée ne s'ouvre pas |
| C4  | Fichier du sandbox               | ✅ réussi | `secrets.test.ts` : `&`, `'`, `$`, `` ` ``, retours à la ligne lus intacts par sh ; `work.test.ts` : fichier réel, production absente |
| C5  | L'aperçu s'en sert               | ✅ réussi | réel : `/api/status` → `{"mail":true}`, accueil « configuré » (preuve 05), après correction de l'orphelin du port                     |
| C6  | Demande de l'agent               | ✅ réussi | réel : Codex a appelé `request_secret` (preuves 01, 02) ; la donner l'a fermée ; `work.test.ts` (outil du relais)                     |
| C7  | Chat                             | ✅ réussi | `connector.test.ts` ; réel : `project_secrets` liste puis demande `MAPS_API_KEY` (preuve 06)                                          |
| C8  | Valeur refusée dans un commit    | ✅ réussi | `work.test.ts` : commit avec la valeur de production refusé (`known_secret`), rien poussé                                             |
| C9  | Fr, en, téléphone, textes        | ✅ réussi | preuves 01 à 08, débordement 0 partout ; `check:strings` vert ; confidentialité fr et en                                              |
| C10 | Essai réel                       | ✅ réussi | `proofs/real-run.md`                                                                                                                  |
| C11 | CI                               | voir PR   | job `check` de la PR de la 021                                                                                                        |

Constats de l'essai, corrigés :

1. **L'aperçu ne démarrait pas l'application Node** : un ancien serveur de fichiers de Pono, lancé
   par deux démarrages qui se chevauchaient, tenait le port depuis la 010. Corrigé et essayé dans le
   vrai sandbox. Ce défaut faussait aussi les captures du vérificateur sur les sites avec serveur.
2. La carte disait « Aucun secret… il la demande ici » juste sous une demande : phrase cachée quand
   une demande est affichée.
3. « Maintenant » disait « L'agent attend une clé » même pour une demande du chat : « Clé à donner ».
4. Le sandbox ne joignait que la base et npm : une clé d'un service externe était inutile. Chaque
   secret peut nommer son service, ouvert dans la liste réseau (développement seulement).

Constats ouverts :

- Les captures du vérificateur faites avant la correction de l'aperçu (essai-015 spec 006, essai-c9
  spec 007) ont vu des fichiers servis tels quels : à garder en tête en relisant ces avis.
- La portée « production » est gardée mais ne sert qu'à partir des specs 025-026.
