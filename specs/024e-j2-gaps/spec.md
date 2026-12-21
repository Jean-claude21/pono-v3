# 024e — Les manques de J2 : un parcours par critère, avant / après, agent limité, bilan sans « à compléter »

## Le validé relu

- Le vérificateur juge chaque critère depuis des captures (018), voit les pages touchées (020) et des
  parcours joués (024c, D-041), au plus 4 parcours et 12 captures de parcours.
- Le bilan propose la spec suivante, la personne valide (019, D-032).
- « Que du réel » : aucun texte ne promet ou n'annonce ce qui n'existe pas, pas de « à compléter »
  (REGLES §7).
- Assistant d'abord, Pono ne bloque jamais : un avis, jamais un refus.
- Une base qui dort : aucun sondage ; ce qui est gardé l'est en base, nettoyé à la fusion.

## Les constats (rapport J2)

1. 007 et 010 ont gardé 2 et 3 critères « incertains » : 4 parcours ne suffisent pas à une spec à
   5 ou 6 critères répartis sur trois rôles.
2. Une régression d'espacement (inscription) est passée la CI, le vérificateur et le bilan : aucun
   ne voit la page telle qu'elle était avant la spec.
3. Le bilan de 010 a proposé des pages légales avec « l'adresse et l'hébergeur restent à
   renseigner ».
4. Sans agent nommé, la spec part avec le premier agent connecté, même quand son dernier travail
   attend la levée d'une limite d'usage.

## Les choix

1. **Un parcours par critère** : 8 parcours au plus (une spec a rarement plus de 6 critères), 24
   captures de parcours au plus ; la consigne de l'agent dit « un parcours par critère qui demande
   des actions ».
2. **Avant / après** : les captures de pages du vérificateur sont gardées par projet, page et
   appareil. Quand la spec arrive sur `staging`, elles deviennent « la page telle qu'elle est sur
   staging » (les plus anciennes partent) ; une spec abandonnée ne garde rien. Le vérificateur
   suivant reçoit, avant chaque capture, la même page « avant cette spec ». Sa consigne : une page
   qui s'est dégradée sans qu'un critère le demande (espacement, alignement, débordement, élément
   perdu) fait échouer le critère le plus proche, raison commençant par « Régression ». La personne
   voit donc un « échoué » et peut dire « change » ; rien n'est bloqué.
3. **Bilan sans texte provisoire** : sa consigne interdit « à compléter », « à renseigner »,
   « TBD » ; ce qui n'est pas connu est laissé de côté.
4. **Agent limité en dernier** : sans agent nommé, un agent dont le dernier travail attend une
   limite pas encore levée passe après les autres. Nommé, il reste choisi.

## Grille UX

Aucun écran nouveau. Dans la console et le chat, le verdict montre « échoué : Régression … » comme
tout autre critère échoué ; les captures « avant » ne sont données qu'au vérificateur.

## Critères (réussi / échoué)

| #   | Critère                                                                                                           |
| --- | ----------------------------------------------------------------------------------------------------------------- |
| C1  | Un fichier de 8 parcours est accepté, un de 9 refusé ; la consigne dit « one journey per criterion »              |
| C2  | Le vérificateur reçoit la capture « avant cette spec » d'une page vue sur staging, juste avant la nouvelle        |
| C3  | Les captures d'une spec fusionnée remplacent les anciennes de la même page ; celles d'une spec abandonnée partent |
| C4  | La consigne du vérificateur parle de « Regression » ; celle du bilan interdit les textes provisoires              |
| C5  | Sans agent nommé, un agent en attente de limite passe en dernier ; nommé, il est gardé                            |
| C6  | Essai réel : sur essai-j2, la spec 015 (correctif d'espacement) est vérifiée avec ses captures « avant »          |
| C7  | `pnpm check` et la suite complète verts                                                                           |
