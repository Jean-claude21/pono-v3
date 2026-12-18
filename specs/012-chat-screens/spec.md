# 012 — chat-screens : les écrans de Pono dans le chat

Date : 2026-12-18. Dépend de : 011 (connecteur), 010 (captures). Preuve P10.6 (écran dans ChatGPT).

## Ce que la personne gagne

Dans son assistant, elle ne lit pas seulement du texte : elle **voit** son application et le travail
de l'agent, dans un écran de Pono affiché au milieu de la conversation, et elle peut **décider** d'un
clic (« Oui, sur staging », « Retour »). Un assistant sans écran garde le repli texte et image (011).

## Livrables

1. **Cadre des écrans** (MCP Apps) : ressources `ui://pono/…` au type `text/html;profile=mcp-app`,
   annoncées et lues par le serveur MCP ; les outils y renvoient (`_meta.ui.resourceUri`) et donnent
   à l'écran ses données (`structuredContent`) en plus du texte et des images.
2. **Écran « fil du travail »** (`wait_progress`, `project_status`) : le projet, la spec et son état,
   les dernières étapes avec leurs captures, le résumé de l'agent, la PR, et la porte : « Oui, sur
   staging » ou « Retour » avec un texte. Le clic de la personne dans l'écran vaut sa parole : l'écran
   appelle `decide` par l'assistant.
3. **Écran « aperçu »** (`show_preview`) : l'application en direct dans l'écran, les trois dernières
   captures, « Ouvrir l'aperçu », « Page de la spec ».
4. **Sécurité de l'écran** : aucune ressource extérieure ; seul le domaine des aperçus est autorisé
   en cadre (donné par l'adaptateur de l'hébergeur, jamais écrit dans la feature) ; aucun jeton dans
   l'écran ni dans ses données.
5. **Clair, sombre, langue** : l'écran suit le thème et la langue que l'assistant lui donne.

## Critères (écrits avant l'exécution)

| #   | Critère               | Réussi si                                                                                                               |
| --- | --------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| C1  | Ressources            | `resources/list` et `resources/read` rendent les deux écrans au bon type, avec leur politique de sécurité               |
| C2  | Outils reliés         | Les trois outils déclarent leur écran ; leurs résultats portent texte, images et données d'écran cohérentes             |
| C3  | Hôte de référence     | Chaque écran, chargé dans un hôte d'essai qui parle le protocole : s'initialise, affiche les données, demande sa taille |
| C4  | Décision par l'écran  | Clic sur « Oui » ou « Retour » dans l'écran → appel `decide` transmis par l'hôte, avec le texte saisi                   |
| C5  | Rien d'extérieur      | Aucune ressource extérieure, aucun jeton dans le HTML ou les données ; domaine des aperçus venu de l'adaptateur         |
| C6  | Captures              | Écrans en clair, en sombre, en anglais, à 390 px (téléphone) sans débord                                                |
| C7  | Assistants réels (E8) | Écrans dans ChatGPT et claude.ai, sinon étape de l'auteur écrite                                                        |
| C8  | CI verte              | Job `check` vert sur la PR                                                                                              |
