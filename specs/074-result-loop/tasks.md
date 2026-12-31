# 074 — Tâches

Conception arrêtée le 31/12/2026, avant tout code.

- [x] Découper `features/goals/application.ts` (637 lignes) : `rows.ts`, `run.ts` (lecture du jour), `choice.ts` (garder ou revenir), `start.ts`.
- [x] Migration `goals/0002` : `goals.guards` et `goals.least` (copiés de la fiche), `written_in` accepte `pono`, table `goal_starts` (une seule fois par projet, même si le but est ensuite supprimé) ; `goal_attempts` : `verdict` (better, same, worse, small), `guard`, `guards_before`, `choice` (kept, undone), `undo_spec_id`, `long`.
- [x] Verdict : 10 % d'écart au moins pour dire mieux ou moins bien. Volume minimum lu sur la période, sinon sur 30 jours avec la comparaison des 30 jours d'avant ; il ne s'applique pas quand le but est ce volume.
- [x] Garde-fous relus chaque jour avec le test des boucles (`resultOf`) ; ceux déjà touchés avant la mise en ligne n'accusent pas le changement.
- [x] Attentes nouvelles : `choice` (avant tout, sauf la date de fin), `few`, `fault`, `undo`.
- [x] Revenir : `goBack` seulement si la version servie contient le changement et pas la précédente, puis une spec de retrait lancée par le même « oui ».
- [x] Démarrage : `releases.onLive` (production), chiffre pris dans la fiche car l'application n'a encore rien dit ; `start_value` se remplit à la première lecture.
- [x] « À décider » : un choix en attente y apparaît.
- [x] Console : boucle dessinée, garde-fous, tours, règles ; assistant : actions garder et revenir.
- [x] Fonctionnalités prêtes `visits` et `feedback`, avec leurs chiffres et leurs tests.
- [x] Un avis laissé dans une application arrive dans « À décider » : une sonnette par projet, créée une seule fois (`bells/0002`).
- [x] Suite complète, captures, rapport.
