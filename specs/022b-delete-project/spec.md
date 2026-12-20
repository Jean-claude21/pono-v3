# 022b — Effacer un projet

## 1. Ce qui est déjà validé (relu avant d'écrire)

- ROADMAP P1 : « effacer un projet depuis la console ou le chat : dépôt (au choix), bases, sandbox,
  lignes ; confirmation écrite ». Ajoutée parce que le nettoyage des essais E8 s'est fait à la main.
- D-035 : un dépôt importé n'est jamais effacé sans que la personne le demande.
- D-023 : la dépense du sandbox est lue chez l'hébergeur ; ce qui n'est plus rattaché à un projet est
  montré à part (« autre usage »), le total reste juste.
- Mémoires : assistant d'abord (la parole de la personne dans le chat vaut accord) ; ne rien retirer
  sans accord ; textes vrais seulement.

## 2. Analyse de l'existant

| Ce que le projet possède                            | Où                                 | Effacé comment                      |
| --------------------------------------------------- | ---------------------------------- | ----------------------------------- |
| Dépôt                                               | compte GitHub de la personne       | seulement si elle le demande        |
| Bases production et staging                         | compte Neon de Pono                | suppression des deux projets Neon   |
| Bases des branches                                  | branches du projet Neon de staging | partent avec lui                    |
| Sandbox (et anciennes instances)                    | hébergeur du sandbox               | détruites (404 = déjà fait)         |
| Miroir du dépôt                                     | disque du serveur de Pono          | dossier supprimé                    |
| Specs, travaux, photos, secrets, calendrier, bilans | base de Pono                       | lignes supprimées (cascade)         |
| Journal                                             | base de Pono                       | gardé : une ligne `project.deleted` |

Aujourd'hui rien n'efface un projet.

## 3. Personas

| Persona                       | Ce qu'il veut                      | Risque                      |
| ----------------------------- | ---------------------------------- | --------------------------- |
| Awa, a fini un essai          | tout enlever, dépôt compris        | oublier une base qui coûte  |
| Marc, a importé son vrai site | sortir de Pono en gardant son code | perdre son dépôt par erreur |
| L'auteur, nettoie ses essais  | le faire depuis le chat, vite      | effacer le mauvais projet   |

## 4. Choix

1. **Confirmation écrite** : la personne écrit le nom (ou l'identifiant) du projet ; sinon refus
   `confirmation_mismatch`. Dans le chat, l'assistant passe le nom tel que la personne l'a écrit.
2. **Dépôt au choix, décoché par défaut**, créé ou importé ; pour un dépôt importé l'écran rappelle
   qu'il existait avant Pono.
3. **Un agent qui travaille bloque** : `work_running`, la personne l'arrête d'abord (rien d'effacé).
4. **Ordre sûr et reprenable** : sandbox et miroir, puis bases, puis dépôt (si demandé), puis les
   lignes. Chaque effacement chez un hébergeur accepte « déjà parti » ; si l'un échoue, les lignes
   restent et on recommence.
5. **Journal gardé** : `project.deleted` (dépôt effacé ou gardé, origine), jamais de secret.
6. **Chat** : un outil `delete_project` (project, confirm, repository), à n'appeler que sur la
   demande explicite de la personne.

## 5. Grille UX (page du projet, en bas : « Effacer le projet »)

| Question              | Réponse de l'écran                                                       |
| --------------------- | ------------------------------------------------------------------------ |
| Où ?                  | Dernière carte de la page du projet, bouton discret                      |
| Qu'est-ce qui part ?  | Liste avant la confirmation : bases, sandbox, specs, photos, secrets     |
| Et mon dépôt ?        | Case « Effacer aussi le dépôt … », décochée ; « gardé » sinon            |
| Comment je confirme ? | Champ « écris le nom du projet », bouton actif seulement s'il correspond |
| Après ?               | Retour à la liste des projets                                            |
| Téléphone             | Une colonne, aucun débordement                                           |

## 6. Critères (chacun réussi / échoué)

| #   | Critère                                                                                                                                        |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Sans le bon nom écrit, rien n'est effacé (`confirmation_mismatch`)                                                                             |
| C2  | Les bases, le sandbox (toutes ses instances) et le miroir sont effacés ; les lignes aussi                                                      |
| C3  | Le dépôt n'est effacé que si la personne le demande ; sinon il reste intact                                                                    |
| C4  | Un agent qui travaille bloque l'effacement (`work_running`), rien n'est touché                                                                 |
| C5  | Un hébergeur en échec laisse le projet en place ; recommencer finit le travail                                                                 |
| C6  | Le journal garde `project.deleted` ; un autre compte ne peut rien effacer                                                                      |
| C7  | Console : ce qui part est dit avant ; bouton actif seulement avec le nom ; fr et en, téléphone                                                 |
| C8  | Chat : `delete_project` efface avec le nom écrit, refuse sinon                                                                                 |
| C9  | Essai réel : un projet d'essai effacé (bases Neon et sandbox vérifiées absentes chez l'hébergeur), dépôt gardé puis un autre avec dépôt effacé |
| C10 | CI verte                                                                                                                                       |
