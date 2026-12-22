# 037 — assistant-fallback

## Le validé relu

- D-004 (17 décembre) : « un budget par boucle, puis file d'attente et bascule d'assistant » ; plages
  configurées librement, jamais nommées. B6 dit la même chose de l'abonnement de la personne.
- D-004 encore : une boucle peut faire reprendre un travail ; elle ne valide jamais rien.
- D-017 : un travail arrêté par la limite garde l'heure de la remise à zéro.
- 024e : un agent encore limité passe en dernier dans le choix par défaut.
- D-047 (027b) : la limite attend la personne « tant que Pono ne relance pas lui-même ».
- REGLES §2 : aucune interrogation répétée de la base, tâches à l'heure pile, une par heure au plus.

Hors de cette spec : le budget **par boucle** (il suppose les réglages de 035) et le choix du modèle.

## Constat (code lu)

1. Rien ne relance un travail en `waiting_quota` : la personne doit dire « changer ».
2. « changer » reprend toujours le **même** agent, même si sa limite n'est pas levée.
3. Les fichiers que l'agent n'avait pas encore enregistrés dans un commit sont **perdus** : la
   relance remet la branche au propre (`git reset --hard`, `git clean`).
4. Si l'agent avait déjà fait des commits, ils deviennent une PR et la spec passe « à relire »
   alors que le travail n'est pas fini.

## Choix

1. **Bascule d'abord** : si un autre agent relié n'est pas à sa limite, il continue tout de suite
   sur la même branche. Il reçoit la spec entière et la consigne de lire ce qui est déjà fait. Si l'agent coupé répondait à un
   « changer » ou à une CI rouge, cette demande suit, même après plusieurs coupures.
2. **Sinon, file** : la spec garde l'heure de reprise (`resume_at`), l'heure pile qui suit la
   première limite levée. À cette heure, l'agent de la spec repart s'il est libre, sinon l'autre.
3. **Sans sondage** : une seule minuterie en mémoire, réglée sur la prochaine reprise ; relue une
   fois au démarrage. Sans spec limitée, aucune minuterie.
4. **Cinq reprises automatiques au plus** entre deux paroles de la personne ou deux livraisons.
   Ensuite, ou quand la date de levée est inconnue, la spec revient dans « À décider » (027b).
5. **Rien n'est perdu** : à la limite, Pono enregistre les fichiers en cours dans un commit avant de
   reprendre les commits. Si ce commit est refusé (secret, fichier de CI, taille), il est retiré et
   les commits de l'agent partent sans lui.
6. **Un travail coupé n'est jamais « à relire »** : sa PR est gardée, la spec reste en cours.
7. La personne garde la main : « changer » et « abandonner » marchent pendant l'attente, et
   « changer » prend un agent libre.
8. Une reprise prévue n'est pas une attente : ni « À décider », ni e-mail.

9. Le vérificateur et le bilan prennent eux aussi un agent libre quand celui de la spec est limité.
10. Trouvé pendant l'essai réel de 015 : le bilan lisait le verdict du vérificateur, jamais la parole
    de la personne. Il a proposé d'annuler une correction qu'elle avait demandée puis acceptée. Le
    bilan reçoit désormais ses commentaires de décision, et la consigne de ne jamais les défaire.

## Grille UX

| Écran                 | Question de la personne           | Réponse                                                          |
| --------------------- | --------------------------------- | ---------------------------------------------------------------- |
| Projet, feuille       | « Pourquoi ça n'avance pas ? »    | « Limite d'usage atteinte. Pono relance l'agent {jour, heure}. » |
| Page de la spec       | « Dois-je faire quelque chose ? » | la même phrase ; « changer » et « abandonner » restent là        |
| Accueil « À décider » | « Qu'est-ce qui m'attend ? »      | la spec n'y est que si Pono ne peut pas la relancer              |
| Agents                | « Que fait Pono à la limite ? »   | une phrase, quand un agent est relié                             |
| Chat                  | « Où en est ma spec ? »           | l'heure de la reprise automatique, sans rien demander            |

Aucun nouvel écran, aucun nouveau composant : des phrases dans les emplacements existants.

## Critères (réussi / échoué)

| #   | Critère                                                                                          |
| --- | ------------------------------------------------------------------------------------------------ |
| C1  | Agent limité, autre agent libre : l'autre continue aussitôt, même branche, spec entière reçue    |
| C2  | Aucun agent libre : `resume_at` = heure pile après la première levée ; reprise à cette heure     |
| C3  | Une seule minuterie, réglée sur la plus proche ; aucune sans spec limitée ; relue au démarrage   |
| C4  | Deux reprises simultanées : une seule passe                                                      |
| C5  | Après cinq reprises, ou sans date connue : « À décider » et un e-mail ; sinon ni l'un ni l'autre |
| C6  | Les fichiers non enregistrés survivent ; un secret dedans ne bloque pas les commits de l'agent   |
| C7  | Un travail coupé avec PR reste « en cours » ; la livraison suivante passe « à relire »           |
| C8  | « changer » pendant l'attente annule la reprise prévue et prend un agent libre                   |
| C9  | Écrans et chat, fr et en, bureau et téléphone, sans débordement                                  |
| C10 | Essai réel : un travail réellement limité repris par Pono seul                                   |
| C11 | Le bilan reçoit les commentaires de décision de la personne, dans l'ordre                        |
| C12 | `pnpm check`, suite complète et CI verts                                                         |
