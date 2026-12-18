# 007 — Rapport des critères

| Critère                  | Résultat   | Preuve                                                                                                                                                                                                                         |
| ------------------------ | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1 Règle des commandes   | réussi     | `domain.test.ts` : `git push`, `curl`/`wget` vers l'extérieur (même après un `localhost` ou un guillemet), `rm -r` hors du dossier, dossiers de CI refusés ; `npm test`, `git commit`, `curl` local permis                     |
| C2 Rejeu ignoré          | réussi     | `domain.test.ts` (`ReplayGuard`) ; `work.test.ts` : demande rejouée jamais répondue deux fois, liaison rétablie sans ligne en double, un seul travail vivant par projet                                                        |
| C3 Travail (simulé)      | réussi     | `work.test.ts` : pont démarré avec sa clé, agent lancé avec le seul environnement construit, `git push` refusé, fin `end_turn`, résumé, journal `work.started`/`work.done`, fil en flux, aucun secret gardé, fil en ajout seul |
| C4 Reprise (simulé)      | réussi     | `work.test.ts` : redémarrage de Pono → rattaché et fini ; agent disparu → `agent_lost` ; agent mort → `agent_exited` ; sandbox muet → `sandbox_unreachable` ; sandbox arrêté → `sandbox_stopped`                               |
| C5 Quotas et refus       | réussi     | `work.test.ts` : quota gardé ; 429 épuisé → « en attente du quota » avec l'heure ; 401 → `agent_token_rejected` ; `anthropic.test.ts` et `openai.test.ts` : en-têtes réels des deux fournisseurs                               |
| C6 Isolement et accès    | réussi     | `work.test.ts` : 404 sur le travail d'un autre compte (fiche, flux, arrêt), 401 sans session, 403 depuis une autre origine, consigne trop courte refusée                                                                       |
| C7 Pont réel             | réussi     | `proofs/real-007.json` : sans clé ou mauvaise clé, refus avant toute ligne ; `since=250` rend 251 à 255 ; journal sans message de démarrage, laissez-passer ni jeton ; l'agent ne voit que `HOME`, `LANG`, `PATH`              |
| C8 Claude Code réel (E1) | réussi     | Consigne donnée depuis la console avec l'abonnement de l'auteur : page et README créés, commit sans Co-Authored-By, `end_turn` ; quotas gardés (5 h : 4 %, semaine : 19 %)                                                     |
| C9 Règle en réel         | réussi     | Claude : `git push` et `curl https://example.com` refusés, visibles dans le fil ; Codex : `curl` local permis, `rm -rf /tmp/…` refusé, puis le travail continue jusqu'au résumé                                                |
| C10 Coupure réelle       | réussi     | API arrêtée 20 s pendant un vrai travail : rattaché au redémarrage, fini `end_turn`, 112 lignes gardées sans doublon ; les seuls numéros absents sont des réponses du protocole                                                |
| C11 Codex réel           | réussi     | Codex à travers le relais avec l'abonnement ChatGPT de l'auteur : pied de page ajouté, test passé, commit ; quotas lus (5 h : 45 %, semaine : 74 %)                                                                            |
| C12 Captures             | réussi     | `proofs/` : Travaux vide (ordinateur, téléphone), liste, en cours, fini (clair, sombre, anglais, téléphone), interrompu, Codex ; aucun débord                                                                                  |
| C13 CI verte             | voir la PR | job `check`                                                                                                                                                                                                                    |

Écarts trouvés et corrigés pendant l'essai réel :

1. **Reprise** : Postgres rend les `bigint` en texte ; l'identifiant de la requête du prompt relu ne
   correspondait plus et le travail repris ne finissait pas. Converti à la lecture (test C4).
2. **Codex 0.178 a retiré `approval_policy = "untrusted"`** : l'agent ne démarrait pas. Codex
   tourne en `on-request` dans son bac à sable d'écriture, avec des règles `prefix_rule` qui le
   font demander avant `git push`, `curl`, `wget` et `rm` ; Pono tranche.
3. **Codex termine son tour quand on refuse** (son seul « non » est « dis-moi quoi faire
   autrement ») : un refus arrêtait le travail. Pono lui dit ce qui a été refusé et le travail
   continue, trois fois au plus ; jamais après un arrêt demandé par la personne ni un refus de
   quota.
4. **La règle refusait `curl` vers `localhost`** quand un guillemet précédait l'adresse. La ligne
   « téléchargement » lit maintenant toutes les adresses de la commande.
5. **Les instructions de l'agent étaient plus strictes que la règle** (« le réseau ne joint que
   npm ») : Codex refusait de lui-même `localhost`. Elles disent maintenant ce qui est permis.
6. **Le pont héritait des variables de l'hébergeur** (dont ses propres jetons) : il est lancé avec
   un environnement vide. L'agent, lui, n'en a jamais eu.
7. **L'adresse du relais peut changer** : la liste réseau d'un sandbox ouvert est remise à jour au
   lancement d'un travail.
8. **Console** : résumé en markdown brut → rendu sûr (éléments React, jamais de HTML) ; décision de
   la règle affichée sur la commande elle-même ; dernier message non répété sous le résumé ;
   commandes longues limitées à quatre lignes.

Risques restants écrits : la clé du pont est lisible par l'agent (même utilisateur, pas de root
chez l'hébergeur) ; avec elle, il pourrait parler au pont mais pas au relais (laissez-passer
inchangé). Registre npm en lecture seule et plafond d'appels par travail : avant l'ouverture au
public. Pono ne renouvelle pas la connexion Codex (elle entrerait en conflit avec le Codex local de
la personne) : à son expiration, refus et « relie de nouveau ».
