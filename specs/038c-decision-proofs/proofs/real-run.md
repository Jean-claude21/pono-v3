# 038c — essai réel (22 décembre 2026)

Agents, sandboxes, navigateur et console réels, base locale.

| Projet    | Spec | Avis                    | Images citées et gardées                                           |
| --------- | ---- | ----------------------- | ------------------------------------------------------------------ |
| essai-j2  | 023  | 3 réussis, 2 incertains | 4 sur 8 vues : le lien en français, en anglais, deux refus d'accès |
| essai-015 | 007  | 3 échoués, 2 incertains | 3 sur 4 vues : l'accueil sans les liens, deux parcours bloqués     |

## Ce que l'essai a révélé

1. **L'adresse privée de l'aperçu dans une image.** Quand une page n'existe pas, le navigateur montre
   sa page d'erreur, qui écrit toute l'adresse, clé comprise. Ces images allaient déjà à l'agent
   vérificateur ; les garder les aurait montrées. Corrigé dans l'appareil photo : une page simple donne
   le chemin et le code HTTP, les clés sont retirées des textes, et la raison d'un échec ne garde que
   le chemin. L'image fautive a été remplacée par la vérification suivante.
2. **Sans le code 404, l'avis perdait deux critères** (échoués devenus incertains). Le code est
   maintenant écrit dans l'image : l'avis les retrouve.
3. **Une longue page réduite ne prouve rien** : le pied de page était illisible. L'image s'ouvre à sa
   taille et défile dans son cadre.
4. **Base sans la nouvelle table** (migration oubliée en local) : l'avis a été gardé sans images.
