# 006 — Sandbox du projet : ouvrir, pause, arrêt, liste réseau, relais du modèle, aperçu

**Phase** : P0 · **Branche** : `006-work-sandbox` · **Décision** : D-016 · **Date** : 2026-12-18

## Pourquoi

L'agent de la personne travaille dans un sandbox par projet (D-002). Avant de le piloter (007), il
faut un sandbox qu'on ouvre, met en pause, arrête et regarde, dont le réseau est fermé sauf le
nécessaire, et où **le vrai jeton d'abonnement n'entre jamais** (preuve E3, 18 décembre : un jeton
factice + un relais de Pono qui met le vrai jeton ; 8 critères sur 8).

## Ce qui est livré

1. **Port `SandboxHost`** et son adaptateur (hébergeur actuel des sandboxes) : créer, lire, réveiller,
   mettre en pause, supprimer, régler la liste réseau, lancer une commande, lien d'aperçu signé.
   Région Europe, 2 vCPU et 4 Go, pause automatique après 15 minutes sans activité, plafond
   mensuel par sandbox.
2. **Feature `work`** (partie sandbox) : tables `sandboxes` et `model_passes`, RLS forcée.
   - Ouvrir : crée le sandbox s'il n'existe pas (premier travail), sinon le réveille ; construit
     l'environnement (dossiers, adaptateurs ACP épinglés) ; pose la liste réseau.
   - Pause, reprise, arrêt (le sandbox est supprimé, ses laissez-passer révoqués ; il est recréé au
     prochain travail). Aperçu : lien signé d'une heure vers le port de l'application.
   - **Liste réseau** par défaut : le relais de Pono et le registre npm. Ni GitHub (bundles, P4), ni
     fournisseur du modèle (relais, E3).
   - **Laissez-passer du modèle** : un jeton factice par sandbox et agent, gardé seulement haché ;
     `agentEnvironment()` construit à la main l'environnement de l'agent (007 s'en sert).
3. **Relais du modèle** `/relay/model/*` : n'accepte que les chemins d'appel au modèle ; reconnaît le
   jeton factice, ouvre la connexion de la personne (004) et transmet en continu. Agent déconnecté,
   laissez-passer révoqué ou sandbox arrêté : refus immédiat `agent_disconnected`. Le relais n'écrit
   jamais d'en-tête ni de corps dans ses journaux.
4. **Console** : sur la fiche du projet, la carte « Sandbox » : état, ouvrir / pause / reprendre /
   arrêter, liste réseau lisible, « Aperçu ». Page Agents : aide quand la commande `claude` n'est
   pas reconnue (lien d'installation officiel).
5. Cohérence : D-011 ne parle plus d'un « premier déploiement (005) » ; « utilisateur séparé » est
   remplacé par le relais (D-016) tant que l'hébergeur n'offre pas de root.

Hors de 006 : piloter l'agent par ACP (007) ; bundles, contrôle des secrets à la sortie et poussée
(008, avec le contrôle prouvé par E3) ; relais pour Codex (prouvé en 007 avant de l'ouvrir) ;
registre en lecture seule (risque E3 écrit).

## Grille UX

| Question de la personne             | Réponse à l'écran                                                                      |
| ----------------------------------- | -------------------------------------------------------------------------------------- |
| Mon projet a-t-il un sandbox ?      | Carte « Sandbox » : aucun encore (créé au premier travail), actif, en pause, arrêté    |
| Est-ce que ça me coûte en continu ? | « Se met en pause seul après 15 min sans activité » ; bouton Pause                     |
| Que peut joindre l'agent ?          | Liste réseau en clair : Pono, registre npm ; « ni GitHub ni accès direct au modèle »   |
| Mon abonnement est-il exposé ?      | « Ton jeton reste chez Pono ; le sandbox n'a qu'un laissez-passer révocable »          |
| Je veux voir l'application          | « Aperçu » ouvre un lien signé d'une heure ; message clair si rien n'écoute encore     |
| Je veux tout arrêter                | « Arrêter » avec confirmation : sandbox supprimé, recréé au prochain travail           |
| `claude` n'est pas reconnu          | Page Agents : comment installer Claude Code (lien officiel), puis `claude setup-token` |

## Critères (écrits avant l'exécution)

| #   | Critère                  | Réussi si                                                                                                                                                      |
| --- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Liste réseau             | Domaine : liste = hôte du relais + registre npm, sans hôte GitHub ni fournisseur du modèle ; doublons et majuscules retirés                                    |
| C2  | Environnement construit  | `agentEnvironment` ne contient que les variables listées, le jeton factice et l'adresse du relais ; aucune variable du serveur ne passe                        |
| C3  | Cycle de vie (simulé)    | Ouvrir crée une fois puis réveille ; pause, reprise, arrêt changent l'état ; arrêt supprime et révoque ; rouvrir après arrêt recrée ; journal sans secret      |
| C4  | Laissez-passer           | Rendu une seule fois, gardé haché (le clair absent de la base) ; révoqué à l'arrêt                                                                             |
| C5  | Relais : refus           | Sans jeton, jeton inconnu, révoqué, agent déconnecté, chemin hors liste : refus, sans appel au fournisseur                                                     |
| C6  | Relais : transmission    | Jeton factice valide : le fournisseur reçoit le vrai jeton (et jamais le factice), réponse rendue telle quelle, en continu                                     |
| C7  | Isolement et accès       | Un compte n'agit pas sur le sandbox d'un autre ; 401 sans session, autre origine refusée                                                                       |
| C8  | Hébergeur réel           | Sandbox créé en Europe, environnement construit, liste réseau active (example.com et GitHub bloqués, npm ouvert), pause, réveil, aperçu, suppression           |
| C9  | Bout en bout réel        | Claude Code dans le vrai sandbox, avec le laissez-passer et l'abonnement de l'auteur relié dans la console, répond ; le vrai jeton absent du sandbox ; coupure |
| C10 | Parcours navigateur réel | Fiche du projet → Ouvrir → actif → Pause → Reprendre → Aperçu → Arrêter ; captures                                                                             |
| C11 | Captures                 | Carte sans sandbox, active, en pause, page Agents avec l'aide ; ordinateur et téléphone ; sombre ; anglais                                                     |
| C12 | CI verte                 | Job `check` vert sur la PR                                                                                                                                     |
