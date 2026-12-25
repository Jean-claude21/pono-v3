# 048b — mcp-sign-in

## Le validé relu

- 048 : n'importe quel serveur MCP, par son adresse ; lire, écrire, supprimer réglés par projet. La page de connexion était laissée ici.
- L'agent ne reçoit jamais la clé : Pono appelle le serveur à sa place.
- Que du réel : si Pono ne sait pas se connecter à un serveur, il le dit.

## Constat

Certains serveurs (Notion, Linear) n'ont pas de clé à coller : ils demandent à la personne de se connecter chez eux. Pono répond
aujourd'hui « ce serveur demande une clé », sans issue.

## Choix

1. **Rien à choisir d'avance.** La personne colle l'adresse. Si le serveur demande une connexion, Pono dit où elle va se passer et montre
   un seul bouton. Une clé reste possible pour qui en a une.
2. **Le protocole des serveurs MCP** : découverte de l'adresse de connexion, inscription automatique de Pono, code avec PKCE (S256), jeton
   limité à ce serveur. Un serveur sans inscription automatique ou sans S256 est refusé, avec la raison.
3. **Une connexion n'appartient qu'à la personne qui l'a commencée** : dix minutes, une seule fois, liée à sa session.
4. **Le jeton est scellé comme une clé** et renouvelé tout seul avant sa fin. Deux appels en même temps ne le renouvellent qu'une fois.
5. **Une connexion finie se dit** : « Connexion à refaire », et un bouton « Se reconnecter ». Les réglages du projet restent.
6. **Retirer le compte** demande aussi au serveur d'oublier l'accès, quand il le permet.

## Hors de cette spec

Un serveur qui exige que Pono soit inscrit à la main chez lui (GitHub) : sa clé reste le chemin.

## Grille UX

| Question de la personne          | Réponse                                               |
| -------------------------------- | ----------------------------------------------------- |
| Je n'ai pas de clé, que faire ?  | rien : l'adresse suffit, Pono dit la suite            |
| Où est-ce que je vais atterrir ? | le nom du site de connexion est écrit avant le bouton |
| Et après ?                       | retour sur la même page, le serveur est dans la liste |
| J'ai refusé ou j'ai trop attendu | la page le dit, et on peut recommencer                |
| Ça ne marche plus                | « Connexion à refaire », un bouton                    |

## Critères (réussi / échoué)

| #   | Critère                                                                                                                 |
| --- | ----------------------------------------------------------------------------------------------------------------------- |
| C1  | Une adresse sans clé qui demande une connexion : la page nomme le site, le bouton y mène                                |
| C2  | Au retour, le serveur est relié avec ses gestes, et un projet peut l'ouvrir à son agent                                 |
| C3  | Refus, délai passé, lien rejoué, autre personne, mauvais émetteur : rien n'est relié, la page le dit                    |
| C4  | Jeton proche de sa fin ou refusé : renouvelé une fois, l'appel passe ; deux appels ensemble ne renouvellent qu'une fois |
| C5  | Connexion retirée chez le serveur : « Connexion à refaire » ; se reconnecter garde les réglages des projets             |
| C6  | Sans inscription automatique ou sans S256 : refusé avec la raison ; une clé marche toujours                             |
| C7  | Aucun jeton dans une réponse, le journal, la copie des données ou un message à l'agent ; adresse privée refusée         |
| C8  | Découverte essayée sur de vrais serveurs publics                                                                        |
| C9  | Quatre tailles, clair et sombre, français et anglais, clavier                                                           |
