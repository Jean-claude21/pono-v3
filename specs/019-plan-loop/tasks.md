# 019 — tâches

- [x] T1 Contrats : `MethodReview` (`points` 1 à 6, par défaut les quatre de base ; `next` propose ou signal), `SpecReview`, `SpecResponse.review` et `proposedBy`
- [x] T2 Méthodes : section `review` des six méthodes de base ; `effectiveMethod` la renvoie
- [x] T3 Specs : table `reviews` (RLS), `specs.proposed_by` ; le passage sur staging (« oui » ou PR fusionnée ailleurs) lance le bilan ; `reviewGiven` garde le bilan, propose la spec suivante (source « bilan », jamais lancée), journal sans texte, puis la file reprend
- [x] T4 Travail : travail de type `review`, session séparée, dossier vide, sans outil ; fichiers du plan lus sur staging dans le miroir ; prompt et lecture JSON bornée ; rien n'est livré
- [x] T5 Connecteur : `specLine` dit le bilan et la spec suivante ; « proposée par le bilan » ; écran (section Bilan) ; consigne de l'assistant
- [x] T6 Console : ligne « Bilan » sur la page de la spec, lien vers la spec suivante ; « proposée par le bilan » dans la carte des specs
- [x] T7 Messages fr et en ; confidentialité (bilan gardé)
- [x] T8 Tests : domaine (prompt, lecture), specs (vraie base : bilan, proposition, signal, illisible, RLS), travail (faux sandbox), connecteur, méthodes
- [ ] T9 Essai réel sur un projet d'essai : spec passée sur staging, bilan réel, spec suivante proposée puis validée depuis le chat ; preuves, rapport, D-032
