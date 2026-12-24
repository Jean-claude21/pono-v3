# 042 — written-loops

## Le validé relu

- Schéma 6 : une boucle est **une phrase gardée comme donnée**, en quatre parts : Quand, Alors, Jusqu'où, Sur. Elle ne
  crée qu'une spec. Elle n'ajoute ni moteur, ni outil, et tout passe par le même tuyau.
- Faisable, en trois réponses : **oui** ; **il manque un outil**, lequel ; **non**, pourquoi, et le plus proche.
- D-004 : trois niveaux (signaler, proposer, construire) ; jamais « oui » ni mise en ligne à la place de la personne.
- D-049 : construire demande une plage de travail autonome et respecte le budget. Aucune plage n'est nommée.
- 041 et 041b : les mesures se nomment elles-mêmes ; un chiffre inconnu n'est pas zéro.
- Assistant d'abord : la parole de la personne dans le chat suffit. Règles Kete : heure pile, jamais de sondage.

## Constat

La personne voit ses chiffres, mais il faut qu'elle pense à les regarder. Pono n'agit tout seul que sur ce qui casse.

## Choix

1. **Quand** : une mesure du projet, un test et une période de 7 ou 30 jours. Quatre tests : passe sous une valeur, passe
   au-dessus, baisse de plus de x %, monte de plus de x %, par rapport à la période d'avant.
2. **Alors** : ce que la personne veut voir fait, avec ses mots. C'est la demande de la spec, avec les chiffres lus.
3. **Jusqu'où** : me le dire ; me proposer une spec (par défaut) ; la construire dans mes plages.
4. **Sur** : ce projet, et d'autres projets de la personne si elle les coche. Chaque projet garde sa boucle.
5. **Une lecture par jour**, à une heure pile, les projets ensemble. Sur 7 jours, lire plus souvent ne dirait rien de plus.
   Sans boucle active, aucun réveil.
6. **Une fois, pas tous les jours** : une boucle qui a parlé se tait tant que le chiffre n'est pas revenu, ou que sa spec
   est ouverte. Un chiffre inconnu, ou trop peu de monde pour un pourcentage (moins de 10 avant), ne déclenche rien et
   se dit.
7. **Pono ne devine pas la phrase.** Dans le chat, l'assistant la traduit ; dans la console, la phrase se remplit mot par
   mot. Pono répond par les trois réponses avant de garder.
8. **Modèles** : des phrases prêtes, en données, montrées seulement si leur mesure existe dans le projet.

## Écran

Projet → Publier, sous « Les chiffres » : « Boucles ». Chaque boucle est une phrase relue, son dernier chiffre lu et ce
qu'elle a fait ; Mettre en pause, Modifier, Retirer. « Écrire une boucle » ouvre la phrase à trous.

| Personne              | Question                             | Réponse de l'écran                                                |
| --------------------- | ------------------------------------ | ----------------------------------------------------------------- |
| Vendeuse en ligne     | « Préviens-moi si je ne vends plus » | la mesure, « passe sous », 1, sur 7 jours, « me le dire »         |
| Freelance             | « Pareil pour mes trois clients »    | Sur : cocher les projets ; ceux qui n'ont pas la mesure le disent |
| Personne prudente     | « Que va-t-il se passer ? »          | la phrase entière relue avant de garder, et le chiffre de ce jour |
| Personne pressée      | « Je l'ai déjà dit à mon assistant » | la boucle est là, avec « écrite dans le chat »                    |
| Personne au téléphone | « Je peux l'arrêter d'ici ? »        | Mettre en pause, une colonne                                      |

## Critères (réussi / échoué)

| #   | Critère                                                                                                              |
| --- | -------------------------------------------------------------------------------------------------------------------- |
| C1  | Une boucle s'écrit dans la console et dans le chat, et se relit en une phrase, fr et en                              |
| C2  | Trois réponses : oui ; l'outil à relier ou le chiffre à demander ; non et les mesures les plus proches               |
| C3  | Le test est juste aux limites ; un chiffre inconnu ou trop petit ne déclenche rien et le dit                         |
| C4  | Signaler : « À décider » et un e-mail. Proposer : une spec avec la demande et les chiffres                           |
| C5  | Construire : seulement dans une plage et le budget ; la spec attend toujours le « oui »                              |
| C6  | Une boucle parle une fois ; elle reparle au retour du chiffre, ou une période après la fin de sa spec ou « J'ai vu » |
| C7  | Une lecture par jour à l'heure pile, regroupée ; aucun réveil sans boucle active ; reprise au démarrage              |
| C8  | Une nouvelle mesure, d'un outil ou de l'application, se choisit sans changer le code des boucles                     |
| C9  | Pause, modification, retrait ; la boucle d'une autre personne n'est ni vue ni touchée                                |
| C10 | Copie et suppression du compte ; confidentialité et traitement des données à jour                                    |
| C11 | Console : bureau et téléphone, clavier, aucun débordement, Impeccable                                                |
| C12 | Essai réel : un vrai chiffre d'une application en ligne déclenche une vraie spec                                     |
| C13 | Contrôles, tests et CI verts                                                                                         |

## Hors de cette spec

- Objectifs chiffrés avec arrêt (043). Pannes et contrôles rouges : la boucle Production (028) les tient déjà.
- Partager ses modèles avec d'autres personnes. Des boucles qui lisent plus d'une fois par jour.
