# 071 — La nouvelle interface

**Pourquoi.** Huit onglets par projet, des mots de développeur et une couleur partout : la personne ne voit pas d'un coup d'œil où en est
son but, ce qui se fait et ce qui l'attend. La maquette validée le 31 décembre 2026 répond à ça.

## Ce qui change

- **Cinq onglets par projet** : Objectif, Travail, Application, Outils, Réglages. Tout ce que portaient les huit y trouve sa place.
- **Le menu** se ferme et s'ouvre (bouton ou Ctrl+B), et liste les projets avec leur état.
- **Ctrl+K** : chercher une page, un projet, un travail.
- **Simple ou Technique** : les mêmes données, avec ou sans les détails de code. Le choix est gardé.
- **Le tableau** a quatre colonnes : À décider, En cours, À valider, On mesure. Un élément s'ouvre à côté, sans quitter le tableau.
- **L'accueil** dit ce qui attend, ce qui avance, ce qui est mesuré et ce qui est en panne.
- **Le dessin** : noir, blanc et gris chauds, une couleur seulement pour un projet ou un état, coins arrondis, police Geist.

## Où va chaque chose

| Avant                                    | Maintenant                                                      |
| ---------------------------------------- | --------------------------------------------------------------- |
| Vue d'ensemble                           | Objectif ; les images de l'application passent dans Application |
| Améliorer (but, boucles, chiffres)       | Objectif                                                        |
| Plan (phases, calendrier, jalons, texte) | Travail, vue « Feuille de route »                               |
| Specs (tableau, listes, travaux)         | Travail, vues « Tableau » et « Liste »                          |
| Usine                                    | Réglages, vue « Ton usine »                                     |
| Publier                                  | Application                                                     |
| Outils et skills                         | Outils                                                          |
| Réglages                                 | Réglages, vue « Le projet »                                     |

## Critères, écrits avant le travail

| N°  | Critère                                                                                                                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Cinq onglets ; chaque écran et chaque action des huit anciens onglets reste atteignable (liste ci-dessus, vérifiée une par une) |
| C2  | Une ancienne adresse (`?tab=plan`, `?tab=improve&view=figures`, `#secrets`…) ouvre le bon endroit                               |
| C3  | Le menu se ferme et s'ouvre par le bouton et par Ctrl+B ; le choix est gardé sans clignoter au chargement                       |
| C4  | Ctrl+K ouvre la recherche ; tout se fait au clavier ; Échap ferme et rend la main là où elle était                              |
| C5  | Simple et Technique montrent les mêmes données ; le choix est gardé ; Simple n'affiche ni numéro, ni branche, ni code           |
| C6  | Chaque carte est dans une seule colonne ; rien de ce que montraient les cinq anciennes colonnes ne disparaît                    |
| C7  | Un élément s'ouvre à côté du tableau ; Échap ferme et rend le focus à sa carte                                                  |
| C8  | Une couleur désigne un projet ou un état, et un état a toujours un mot                                                          |
| C9  | Contraste du texte d'au moins 4,5, en clair et en sombre                                                                        |
| C10 | Aucun débordement à 390, 768, 1024 et 1440 pixels, en français et en anglais                                                    |
| C11 | Les blocs de l'onglet Objectif et des réglages se replient ; le choix est gardé                                                 |
| C12 | Sans but, l'onglet Objectif dit où en est le projet et quoi faire ensuite ; jamais une page vide                                |

## Hors du champ

- Raconter un projet à Pono et les fiches d'objectif (072), les consignes en phrases (073), les garde-fous et le retour proposé (074).
- « Montrer du doigt », Telegram et Slack : gardés pour plus tard, à la demande de l'auteur.
