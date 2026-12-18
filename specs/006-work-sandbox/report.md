# 006 — Rapport des critères

| Critère                    | Résultat   | Preuve                                                                                                                                                                                                              |
| -------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1 Liste réseau            | réussi     | `domain.test.ts` : relais + registre npm, rien d'autre ; doublons et majuscules retirés                                                                                                                             |
| C2 Environnement construit | réussi     | `domain.test.ts` : seules les variables listées ; `anthropic.test.ts` : laissez-passer et adresse du relais, aucun vrai jeton                                                                                       |
| C3 Cycle de vie (simulé)   | réussi     | `work.test.ts` : créé une fois puis réveillé, pause, reprise, pause par l'hôte vue sur la fiche, arrêt (supprimé), recréé ; échec d'environnement puis réouverture ; journal sans secret                            |
| C4 Laissez-passer          | réussi     | `work.test.ts` : rendu une fois, seule son empreinte en base, révoqué à l'arrêt                                                                                                                                     |
| C5 Relais : refus          | réussi     | `work.test.ts` : sans jeton, inconnu, vrai jeton, chemin hors liste, agent déconnecté, sandbox arrêté → 401 `agent_disconnected`, aucun appel au fournisseur ; reconnecté → de nouveau servi                        |
| C6 Relais : transmission   | réussi     | `work.test.ts` : vrai jeton transmis, corps et en-têtes du modèle gardés, réponse en flux ; `anthropic.test.ts` : laissez-passer, cookie et en-têtes de relais retirés                                              |
| C7 Isolement et accès      | réussi     | `work.test.ts` : 404 sur le projet d'un autre compte, 401 sans session, 403 depuis une autre origine                                                                                                                |
| C8 Hébergeur réel          | réussi     | `proofs/real-browser.json`, `proofs/real-relay.json` : Europe (machine virtuelle), environnement en 12 s, example.com, GitHub et le fournisseur bloqués, npm ouvert, pause, reprise en 2 s, aperçu, 404 après arrêt |
| C9 Bout en bout réel       | réussi     | `proofs/real-relay.json` : Claude Code dans le vrai sandbox, abonnement de l'auteur relié dans la console, répond « PONO-006-OK » en 4 s ; pendant le travail, 0 jeton réel ; après l'arrêt, 401 aussitôt           |
| C10 Parcours navigateur    | réussi     | Fiche → Ouvrir → Actif → Pause → Reprendre → Aperçu (vraie application du sandbox) → Arrêter → Arrêté ; projet, dépôt, bases et sandbox effacés                                                                     |
| C11 Captures               | réussi     | `proofs/` : sans sandbox, en préparation, actif, en pause, aperçu refusé puis ouvert, confirmation d'arrêt, arrêté ; page Agents avec l'aide ; ordinateur et téléphone ; sombre ; anglais ; aucun débord            |
| C12 CI verte               | voir la PR | job `check`                                                                                                                                                                                                         |

Écarts trouvés et corrigés pendant l'essai réel :

1. **Création de projet (005)** : juste après le premier commit d'un dépôt neuf, GitHub a répondu
   409 à la lecture de `main` ; l'étape « fichiers de départ » échouait. Les appels Git qui suivent
   sont maintenant redemandés quelques secondes (`repositories.test.ts`).
2. **L'Europe n'offre que des machines virtuelles** chez l'hébergeur : la création échouait
   (400). L'adaptateur demande une machine virtuelle en Europe. Ni conteneur ni machine virtuelle
   ne donne root : le relais reste la défense du jeton (D-016).
3. Les échecs du sandbox n'étaient écrits nulle part côté serveur : ils le sont maintenant (code,
   statut et chemin seulement).
4. Durée annoncée corrigée (moins d'une minute ; 12 s mesurées) ; état de la carte aligné à
   droite comme sur la page Agents ; lien du guide d'installation souligné.

À traiter plus tard : relais pour Codex (007, avant de l'ouvrir) ; registre npm en lecture seule
(risque E3) ; plafond d'appels par travail sur le relais ; `sslmode` du pilote `pg` (008).
