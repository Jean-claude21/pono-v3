# 018b — tâches

- [x] T1 Contrats : `IMAGE_SOURCES` (photos, library, generate), `MethodQuality.images` (défaut : les trois), `ProjectPhoto`, `PhotosResponse`
- [x] T2 Méthodes : `images: [photos, library, generate]` dans la section `quality` des six méthodes de base
- [x] T3 Feature `images` : photos du projet (24 au plus, réduites à 2000 px, métadonnées retirées), description, retrait, aperçus ; `find_images`, `place_image`, `generate_image` (20 par jour) ; `CREDITS.md` ; RLS
- [x] T4 Adaptateur `images` : bibliothèque d'images libres (CC0, domaine public, CC BY), génération d'images, réduction (sharp), récupération publique (https seul, adresses privées refusées, redirections revérifiées)
- [x] T5 Travail : sources de la méthode enregistrées ; outils d'images donnés à l'agent seulement quand ils existent, avec leur consigne ; images écrites dans le sandbox par morceaux
- [x] T6 Connecteur : `add_photo` (adresse ou fichier joint du chat), refus lisibles ; `project_status` dit les photos et le lien de la console ; consigne de l'assistant
- [x] T7 Console : carte « Photos » (envoi de plusieurs fichiers, glisser-déposer, description enregistrée à la sortie du champ, retrait avec « Annuler »)
- [x] T8 Messages fr et en ; confidentialité (photos gardées, sous-traitants)
- [x] T9 Défauts trouvés par l'essai réel : sortie du sandbox coupée à 512 Kio (morceaux de 360 Ko vérifiés) ; commits perdus après une livraison échouée (`keepUndelivered`)
- [x] T10 Tests : feature, adaptateur (EXIF retiré, rotation, adresses privées), méthodes, travail (faux sandbox : outils d'images, sortie coupée), livraison, connecteur
- [x] T11 Essai réel sur `essai-c9` : spec 004 « Vraies images de la boulangerie », preuves, rapport, D-031
