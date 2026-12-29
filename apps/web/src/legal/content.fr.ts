import type { LegalPages } from './content.ts';

// The legal pages in French. Same pages and sections as content.en.ts.
export const legalFr: LegalPages = {
  notice: {
    title: 'Mentions légales',
    lead: 'Qui édite Pono, qui l’héberge, et comment nous joindre.',
    sections: [
      {
        id: 'editeur',
        title: 'Éditeur',
        html: `<p>Pono est un service en ligne qui aide à construire des applications avec un agent d’intelligence artificielle. Il est édité par <strong>Kete</strong> (<a href="https://kete.digital">kete.digital</a>), activité exercée en indépendant.</p>
<ul><li><strong>Contact :</strong> <a href="mailto:contact@kete.digital">contact@kete.digital</a></li></ul>`,
      },
      {
        id: 'hebergement',
        title: 'Hébergement',
        html: `<ul>
<li><strong>Serveur de l’application :</strong> Contabo GmbH, Aschauer Straße 32a, 81549 Munich, Allemagne.</li>
<li><strong>Base de données :</strong> Neon, Inc. Les données sont stockées dans un centre de données situé à Francfort, en Allemagne (Union européenne).</li>
</ul>`,
      },
      {
        id: 'propriete',
        title: 'Propriété intellectuelle',
        html: `<p>Le nom Pono, les textes, l’interface et le code de Pono appartiennent à Kete. Toute reproduction sans accord écrit est interdite.</p>
<p>Le code et les contenus de tes projets t’appartiennent. Voir les <a href="/legal/terms">conditions d’utilisation</a>.</p>`,
      },
      {
        id: 'signaler',
        title: 'Signaler un contenu ou une faille',
        html: '<p>Pour signaler un contenu illicite ou une faille de sécurité, écris à <a href="mailto:contact@kete.digital">contact@kete.digital</a> en décrivant le problème. Merci de ne pas exploiter une faille au-delà de ce qui est nécessaire pour la démontrer.</p>',
      },
    ],
  },
  terms: {
    title: 'Conditions d’utilisation',
    lead: 'Les règles entre Kete, qui édite Pono, et toi qui l’utilises. Elles s’appliquent dès la création de ton compte.',
    sections: [
      {
        id: 'definitions',
        title: 'Définitions',
        html: `<ul>
<li><strong>Kete :</strong> l’activité indépendante qui édite et exploite Pono (voir les <a href="/legal/notice">mentions légales</a>).</li>
<li><strong>Pono :</strong> le service en ligne, sa console et son connecteur pour les assistants d’intelligence artificielle.</li>
<li><strong>Toi :</strong> la personne qui crée un compte Pono et accepte ces conditions.</li>
</ul>`,
      },
      {
        id: 'acces',
        title: 'Accès au service',
        html: `<p>On entre dans Pono avec un compte GitHub. Tu dois avoir l’âge requis par GitHub et par la loi de ton pays pour accepter ces conditions.</p>
<p>Pono peut être réservé à une liste de comptes : la page de connexion le dit alors, et rien n’est créé pour un compte qui n’y est pas. Aucun paiement n’est demandé aujourd’hui.</p>`,
      },
      {
        id: 'compte',
        title: 'Ton compte',
        html: `<p>Ton compte est personnel. Tu gardes l’accès à ton compte GitHub, qui ouvre Pono. Si tu penses que quelqu’un d’autre y a accès, écris-nous sans attendre.</p>
<p>Tu t’engages à ne pas utiliser Pono pour un usage illégal, pour nuire à d’autres personnes ou pour attaquer le service.</p>`,
      },
      {
        id: 'contenus',
        title: 'Tes projets et tes données',
        html: '<p>Le code, les textes et les données de tes projets t’appartiennent. Kete ne s’en sert que pour faire fonctionner Pono pour toi. La <a href="/legal/privacy">politique de confidentialité</a> dit ce que Pono garde et pourquoi.</p>',
      },
      {
        id: 'disponibilite',
        title: 'Disponibilité et responsabilité',
        html: '<p>Kete fait de son mieux pour que Pono fonctionne sans interruption, sans pouvoir le garantir. Kete répond des dommages directs causés par un manquement prouvé à ses obligations, et ne répond pas des dommages indirects.</p>',
      },
      {
        id: 'fin',
        title: 'Fin du compte',
        html: '<p>Tu peux demander la suppression de ton compte à tout moment en écrivant à <a href="mailto:contact@kete.digital">contact@kete.digital</a>. Kete peut fermer un compte utilisé contre ces conditions, après t’avoir prévenu quand c’est possible.</p>',
      },
      {
        id: 'modification',
        title: 'Modification des conditions',
        html: '<p>Kete peut faire évoluer ces conditions. La nouvelle version est datée et te sera présentée à ta prochaine connexion : tu l’acceptes pour continuer, ou tu demandes la suppression de ton compte.</p>',
      },
      {
        id: 'droit',
        title: 'Droit applicable et litiges',
        html: '<p>Ces conditions sont régies par le droit du pays où Kete exerce son activité, sous réserve des règles impératives de ton pays. En cas de désaccord, nous cherchons d’abord une solution amiable pendant 30 jours.</p>',
      },
    ],
  },
  privacy: {
    title: 'Politique de confidentialité',
    lead: 'Ce que Pono garde sur toi, pourquoi, et à qui il le confie. Cette page décrit ce que Pono fait vraiment aujourd’hui.',
    sections: [
      {
        id: 'responsable',
        title: 'Qui est responsable de tes données',
        html: '<p>Kete, qui édite Pono. Pour toute question sur tes données : <a href="mailto:contact@kete.digital">contact@kete.digital</a>.</p>',
      },
      {
        id: 'donnees',
        title: 'Les données que Pono garde',
        html: `<ul>
<li><strong>Ton compte GitHub :</strong> son identifiant numérique, ton nom d’utilisateur, ton nom affiché et, quand GitHub la communique, ton adresse e-mail principale vérifiée. </li>
<li><strong>Ton autorisation GitHub :</strong> le jeton que GitHub remet à Pono à la connexion, chiffré (AES-256-GCM) et lié à ton compte. Pono s’en sert seulement pour créer le dépôt d’un nouveau projet dans ton compte GitHub (et l’effacer si tu le demandes en effaçant le projet), ou, quand tu importes un dépôt existant, pour lister les dépôts dont tu es administrateur (lus à la demande, jamais gardés) et préparer celui que tu choisis, et le renouvelle quand il expire. Tu peux le révoquer à tout moment dans les réglages de GitHub (applications autorisées).</li>
<li><strong>Tes projets :</strong> leur nom, l’idée que tu écris, leur fiche de cadrage (la méthode choisie, tes réponses : pour qui, usages, réussite, ton, à éviter, et les phases convenues, aussi écrites dans ton dépôt), l’adresse du dépôt créé dans ton compte GitHub (ou du dépôt existant que tu as importé, et le fait qu’il a été importé) et les étapes de leur création. Pour chaque projet, Pono crée une base de données de production et une de staging dans son propre compte chez Neon (Francfort) ; leurs adresses de connexion sont chiffrées et jamais affichées. Tu peux reprendre ces bases sur ton propre compte Neon : elles changent alors de propriétaire, avec leurs données. Tu peux aussi en télécharger une copie : Pono l’envoie directement à ton navigateur et n’en garde rien ; le lien s’ouvre une fois, dans les 10 minutes, et Pono n’en garde qu’une empreinte. Si tu quittes Pono en gardant tout, Pono efface ce qu’il a du projet, y compris l’adresse des bases, et ne touche ni à ton dépôt, ni à tes bases, ni à ton site.</li>
<li><strong>Tes méthodes :</strong> les méthodes que tu écris pour cadrer et construire tes projets (questions, phases, exigences), gardées dans ta bibliothèque et visibles de toi seul, jusqu’à ce que ton compte soit supprimé.</li>
<li><strong>L’adresse d’agenda d’un projet :</strong> si tu la crées, Pono ne garde qu’une empreinte de son jeton (jamais l’adresse elle-même), la langue choisie et sa date, jusqu’à ce que tu en crées une nouvelle ou que le projet soit supprimé. Ton agenda lit, à son rythme, les jalons et les échéances du plan ; Pono ne sait pas quel agenda l’utilise.</li>
<li><strong>L’avis du vérificateur :</strong> quand une PR est prête, une session séparée de ton agent regarde des captures de l’application (dans ton sandbox, avec ton abonnement) et juge chaque critère. Pono garde son avis (réussi, échoué ou incertain, une phrase par critère) avec la spec, tant que le projet existe, et les images qu’il cite comme preuves : celles de sa dernière vérification seulement, effacées si tu abandonnes la spec ; les captures des pages qu’il a vues sont gardées pour la spec suivante, qui les compare à ses propres pages : celles d’une spec fusionnée remplacent les précédentes de la même page, celles d’une spec abandonnée sont effacées, toutes partent avec le projet.</li>
<li><strong>Tes photos de projet :</strong> celles que tu ajoutes (dans la console, ou par ton assistant avec l’adresse d’une image), avec leur description. Pono les réduit (2000 px au plus) et retire leurs métadonnées (appareil, date, lieu GPS) avant de les garder ; 24 par projet au plus. Quand ton agent en met une dans ton site, une copie entre dans ton dépôt. Pono note aussi chaque image que ton agent place dans ton dépôt (sa source et son chemin, jamais l’image), pour la limite d’images générées.</li>
<li><strong>Les secrets de ton application :</strong> les clés que tu donnes dans la console (service d’e-mails, paiement…), avec leur nom, leur portée et, si tu l’indiques, le service qu’elles appellent ; ainsi que les demandes de clé faites par ton agent ou ton assistant (nom et raison). Chaque valeur est chiffrée (AES-256-GCM) dès réception et n’est jamais réaffichée, ni écrite dans le journal, qui ne garde que le nom. Les clés « développement » sont copiées dans ton sandbox, où ton agent et ton application les lisent ; les clés « production » n’y entrent jamais. Pono vérifie qu’aucune valeur ne part dans un commit.</li>
<li><strong>Les contrôles de chaque projet :</strong> le niveau que tu choisis pour chacun (coupée, avertit, bloque). Pour la sécurité, une session séparée de ton agent (dans ton sandbox, avec ton abonnement) lit les lignes changées par la PR et la liste des dépendances connues comme dangereuses, que le gestionnaire de paquets demande à son registre public. Pour le relecteur, une autre session lit aussi les fichiers touchés, le nom des fichiers du projet et ses règles écrites (AGENTS.md), jamais un fichier de clés. Pono garde ce qu’elles ont trouvé (gravité, titre, fichier, une ou deux phrases) avec la spec, tant que le projet existe ; le journal n’en garde que des nombres. Pour la charge, Pono ouvre lui-même, plusieurs fois en même temps, les pages publiques de ta version de test, sans compte ni saisie, et garde les adresses des pages, les temps de réponse et le nombre d’erreurs des vingt derniers essais.</li>
<li><strong>Le bilan de chaque spec :</strong> quand une spec passe sur staging, une session séparée de ton agent (dans ton sandbox, avec ton abonnement) lit la spec, l’avis du vérificateur et les fichiers du plan de ton dépôt, puis écrit un bilan : ce qui a tenu, ce que le plan doit changer, les leçons, et parfois la spec suivante, qui attend ton oui, ou que Pono construit dans tes plages de travail autonome si tu l’as choisi (elle attend alors ton oui avant staging, sauf si tu as choisi que Pono la mette en test quand tous les contrôles sont bons). Pono garde ce bilan avec la spec, tant que le projet existe ; le journal n’en garde que des nombres.</li>
<li><strong>Tes outils reliés :</strong> la clé de chaque compte que tu relies (hébergement, base de données, e-mails, paiements, suivi des erreurs, mesure d’audience), ou l’identifiant et le mot de passe quand tu préfères les donner, chiffrés dès réception (AES-256-GCM) et jamais réaffichés ; quand un serveur te demande de te connecter chez lui, l’accès qu’il donne à Pono, chiffré de la même façon, renouvelé tant que le compte est relié et rendu quand tu le retires, si ce serveur le permet ; le nom que tu lui donnes, ceux que tu choisis par défaut pour tes nouveaux projets, l’adresse de ton serveur s’il y en a une, le nom du compte et ses équipes, serveurs, organisations ou domaines, tels que l’outil les donne ; et le compte choisi par chaque projet, avec l’adresse d’envoi des e-mails. Pono se sert de la clé pour l’essayer et pour faire ce que tu choisis : créer et effacer les bases d’un projet, créer et supprimer sa clé d’envoi, mettre en ligne et retirer sa version de test. <strong>Quand tu publies une version de test</strong>, Pono dépose sur le dépôt du projet une clé qui le lit sans pouvoir y écrire et la confie à ton hébergeur, avec l’adresse de la base de staging et les secrets de développement du projet (jamais ceux de production). Il garde l’adresse du site, l’historique des publications, la fin du message de l’hébergeur en cas d’échec, sans tes secrets, et une image de la page d’accueil. Retirer la version de test, ou supprimer le projet, supprime le site et ces clés. <strong>Quand tu mets en ligne</strong>, il fait de même pour la version que voient tes clients, avec la base et les secrets de production ; il copie d’abord la base et garde cette seule copie jusqu’à la suivante. Voir l’<a href="/legal/processing">accord de traitement des données</a>. <strong>Si tu donnes ton domaine</strong>, Pono garde son nom, les enregistrements demandés et ce qu’il lit dans le DNS public, et le donne à ton hébergeur pour qu’il serve ton site à cette adresse. Il ne demande aucun accès à celui qui gère ton domaine. Tout s’efface quand tu retires le domaine, la version en ligne ou le projet. <strong>Si tu choisis un outil de suivi des erreurs</strong> (GlitchTip ou Sentry), Pono y crée un projet, ou reprend celui qu’il y avait créé, et garde son adresse d’envoi parmi les secrets de production. Ton application en ligne y envoie alors elle-même ses erreurs : le message, sans adresse e-mail, les premières lignes de la trace et la page, sans paramètres. Pono n’y lit rien. Si tu arrêtes, ce qui est déjà chez l’outil y reste : tu l’y effaces toi-même. <strong>Si tu choisis un outil de mesure d’audience</strong> (Umami ou PostHog), Pono y crée un site, ou reprend celui que tu choisis, et garde son adresse d’envoi parmi les secrets de production ; dans PostHog, il active le comptage sans cookie du projet choisi. Le navigateur des visiteurs de ton site en ligne envoie alors lui-même à l’outil les pages vues, sans cookie. Quand tu regardes les chiffres d’un projet, Pono les demande à cet outil et à ton application en ligne, une fois par heure au plus, et garde leur dernière réponse : des totaux, comme un nombre d’inscriptions, jamais la liste de tes clients. Pono n’y lit que des totaux et les pages les plus vues, quand tu ouvres la page ou les demandes dans le chat, une fois par heure au plus, sauf si tu demandes à relire ; il garde la dernière lecture, remplacée par la suivante et effacée avec le projet. <strong>Si tu écris une boucle</strong> (« quand ce chiffre bouge, fais ceci »), Pono garde la phrase et ta demande, et lit lui-même ces chiffres une fois par jour ; il garde la dernière lecture avec la boucle, et les chiffres lus dans la spec qu’il te propose. Tout s’efface quand tu retires la boucle ou le projet ; la spec déjà proposée reste avec le projet. <strong>Si tu te fixes un but</strong>, Pono garde la cible, tes deux arrêts et ce que tu souhaites, lit ce chiffre de la même façon une fois par jour, et garde pour chaque essai le chiffre avant et après. Tout s’efface quand tu retires le but ou le projet ; les specs restent avec le projet. Si tu arrêtes, ce qui est déjà chez l’outil y reste. La clé de ton compte n’est jamais donnée à ton agent : dans un projet où tu le laisses ouvert, il demande à Pono de lire pour lui quelques informations de ce seul projet (tables, taille et requêtes en cours de la base de staging, état du domaine d’envoi, état et message de la version de test) ou la documentation de l’outil. <strong>Si tu relies un serveur MCP de ton choix</strong>, Pono garde son adresse, sa clé chiffrée s’il en demande une, et la liste des actions qu’il annonce. Dans un projet où tu l’ouvres, ton agent demande à Pono d’y faire ces actions, selon tes réglages ; ce qu’il envoie et ce qui lui revient passe par Pono sans y être gardé. Quand une action demande ton accord, Pono garde la demande : ses valeurs, la raison écrite par l’agent, ta décision et la réponse du serveur. Tout s’efface avec le projet. Ces services sont les tiens : leurs propres conditions s’appliquent. Tu retires un compte dans Connexions.</li>
<li><strong>Ce qui attend ta décision :</strong> l’accueil liste, à partir de tes specs et des demandes de clé, ce qui attend ta parole ; rien de plus n’est gardé pour cela. Si tu le laisses activé, Pono t’envoie un e-mail par nouvelle attente (le nom du projet, la spec ou la clé, le lien pour décider) à l’adresse de ton compte GitHub, et garde ton choix ainsi qu’une marque de chaque e-mail envoyé (l’attente qu’il annonçait et sa date, jamais son contenu) pour ne jamais l’envoyer deux fois, jusqu’à ce que ton compte soit supprimé. Tu peux couper ces e-mails sur l’accueil.</li>
<li><strong>Ton acceptation des conditions :</strong> la version acceptée et sa date.</li>
<li><strong>Tes sessions :</strong> une empreinte de chaque session ouverte et sa date de fin, jamais la session elle-même.</li>
<li><strong>Tes skills :</strong> le texte et les images des skills que tu ajoutes, leur provenance, et celles que tu actives ou coupes dans chaque projet. Elles sont privées à ton compte et données à ton agent dans les projets où tu les actives. Pour en lire une avant de l’ajouter, Pono demande le dépôt public à GitHub ; pour ta recherche dans l’annuaire public skills.sh, il envoie seulement tes mots, sans rien qui te désigne. Tu retires une skill dans Skills.</li>
<li><strong>Tes agents reliés :</strong> le jeton d’abonnement Claude Code ou le fichier de connexion Codex que tu colles, chiffré dès réception (AES-256-GCM, clé gardée sur le serveur seulement) et lié à ton compte. Pono ne le réaffiche jamais ; il ne l’ouvre que pour lancer un travail que tu demandes ou que tu autorises dans les réglages d’autonomie d’un projet. Si un agent atteint sa limite d’usage, Pono peut faire continuer la même spec par ton autre agent relié : celui-ci reçoit alors le code du projet et la spec. Tu peux le refuser dans chaque projet.</li>
<li><strong>Ton résumé par e-mail :</strong> si tu le demandes, les jours, l’heure et le fuseau que tu choisis. À ce moment, Pono t’envoie ce qui t’attend, ce qui a avancé et les captures des specs à relire, par le même service d’e-mail. Tu l’arrêtes sur ton accueil ; Pono efface alors ce réglage.</li>
<li><strong>Ce qui casse dans ta version en ligne :</strong> le message de l’erreur, les premières lignes de sa trace, la page sans ses paramètres, le nombre de fois et les dates. Pono retire les adresses e-mail, les jetons et les longs nombres avant de les garder. Il ouvre aussi la page d’accueil de ton site toutes les heures et lit le résultat des contrôles de ton dépôt. Ces constats servent à te prévenir ou à écrire la spec qui les répare, que ton agent lit. Ils sont effacés 30 jours après la dernière fois, ou avec le projet.</li>
<li><strong>Ce qui réveille Pono :</strong> pour chaque projet, si Pono écoute les issues de ton dépôt et les remarques sur tes PR, et les sonnettes que tu crées (nom, consigne, niveau, date de la dernière sonnerie). De chaque message reçu (issue, remarque, message d’un outil), Pono garde le titre, un extrait, le lien, le nom d’utilisateur GitHub de son auteur, le nombre de fois, les dates et ce qu’il en a fait. Il retire les adresses e-mail, les jetons et les longs nombres avant de les garder. Ces messages s’effacent 30 jours après leur dernière arrivée, plus tôt au-delà de 200 par projet ; ceux dont la spec est encore ouverte, ou qui attendent leur tour, restent jusque-là.</li>
<li><strong>Tes réglages d’autonomie :</strong> pour chaque projet, jusqu’où Pono va sans toi, ce qu’il fait quand quelque chose casse en ligne, tes plages de travail autonome (jours, heures, fuseau horaire), ton budget en minutes, l’agent qui commence, l’accord pour ton autre agent, et si les dates du plan et les chiffres peuvent lancer ou proposer un travail. Pono les garde aussi longtemps que le projet existe.</li>
<li><strong>Ta connexion à un agent dans un projet :</strong> si tu te connectes à Claude Code depuis un projet, tu le fais sur la page de Claude. La connexion est créée dans le sandbox de ce projet et y reste ; ton agent peut l’utiliser. Pono transmet le code à usage unique que tu colles, sans le garder, et ne garde que la date de ta connexion et sa date de fin. Elle disparaît si tu te déconnectes, si tu arrêtes le sandbox ou si tu supprimes le projet.</li>
<li><strong>Tes quotas :</strong> pour chaque agent relié, la part de ton abonnement consommée par fenêtre et sa date de remise à zéro, lues après tes travaux.</li>
<li><strong>Le sandbox de chaque projet :</strong> quand tu l’ouvres (ou à ton premier travail), Pono crée chez Agent37, dans sa région Europe, une machine où ton agent travaille sur une copie de ton projet. Le jeton d’abonnement que tu colles dans Connexions n’y entre jamais : l’agent n’y reçoit qu’un laissez-passer, dont Pono ne garde qu’une empreinte. Pono garde l’état du sandbox et la liste des adresses qu’il peut joindre.</li>
<li><strong>Les appels de ton agent au modèle :</strong> ils passent par Pono, qui remplace le laissez-passer par ton jeton et les transmet à Anthropic (Claude Code) ou à OpenAI (Codex). Pono n’en garde ni le contenu ni les en-têtes ; il lit seulement la part consommée de ton abonnement.</li>
<li><strong>L’agent inclus (OpenCode) :</strong> si tu l’utilises, tes demandes, le code du projet et les captures à vérifier partent du sandbox vers le modèle inclus, par Agent37. Pono ne garde ni ces échanges ni la clé du modèle ; il garde, pour chaque sandbox, ce qui a été utilisé de ton essai, tant que ton compte existe. N’y mets pas de données sensibles.</li>
<li><strong>L’historique des bases de tes projets :</strong> l’hébergeur de bases garde 6 heures d’historique de chaque base, ce qui permet de revenir à un instant de ces 6 heures ; il n’y a pas d’autre copie de sauvegarde à ce jour.</li>
<li><strong>Le code de tes projets :</strong> une copie du dépôt (miroir) sur le serveur de Pono, pour l’envoyer au sandbox et contrôler les commits de ton agent avant que Pono ne les pousse lui-même. Pour chaque branche de travail, une base de données copiée de ta base de staging, chez Neon (Francfort), supprimée quand la PR est fusionnée ou fermée.</li>
<li><strong>Les captures de tes travaux :</strong> à chaque commit de ton agent et à chaque étape qu’il annonce, une image de ton application telle qu’elle tourne dans le sandbox, prise par un navigateur sans écran sur le serveur de Pono, gardée avec le travail et visible seulement par toi.</li>
<li><strong>Tes specs et tes décisions :</strong> chaque demande (son texte, ses critères, sa branche, son état, sa PR) et chaque décision que tu prends dessus (oui, retour, abandon), avec la date et l’endroit d’où tu l’as prise (console ou assistant). Les décisions ne sont jamais modifiées.</li>
<li><strong>Les personnes sur tes projets :</strong> si tu invites quelqu’un, Pono garde une empreinte du lien (jamais le lien lui-même), le rôle choisi et sa date de fin, jusqu’à ce que le lien serve ou que tu l’annules. Une fois la personne sur le projet, Pono garde son compte, son rôle et la date de son arrivée, jusqu’à son départ ou jusqu’à ce que tu la retires. Vous voyez chacun le nom d’utilisateur de l’autre. Elle voit les specs du projet (demande, critères, captures, avis), son plan et l’adresse de ses sites ; jamais tes clés, tes comptes reliés, le fil de tes travaux ni tes autres projets. Ses propositions te sont montrées avec son nom et restent dans ton projet après son départ ; si elle supprime son compte, elles y restent sans son nom.</li>
<li><strong>Tes demandes d’aide :</strong> si tu demandes de l’aide à Pono sur un projet, Pono garde ce que tu écris, la durée choisie et la réponse, jusqu’à ta demande suivante sur ce projet ou jusqu’à ce que le projet soit effacé. Pendant ce temps seulement, les personnes qui administrent Pono peuvent lire ce projet dans la console : specs, captures, plan et fil des travaux, sans pouvoir le changer. Les clés, les jetons et les adresses e-mail sont masqués dans le fil. Chaque page ouverte est notée dans le journal et tu la vois ; tu fermes l’accès quand tu veux. Ta demande leur est envoyée par e-mail, et leur réponse t’est envoyée de la même façon.</li>
<li><strong>Tes travaux :</strong> la consigne que tu donnes à ton agent, le fil de ce qu’il fait (ses messages, les commandes qu’il lance, les décisions de la règle de Pono), son résumé, son état, ses dates, sa branche et ce que sont devenus ses commits (PR ouverte ou raisons du refus).</li>
<li><strong>Le journal :</strong> les connexions, l’acceptation des conditions, le branchement ou débranchement d’un agent, l’ouverture, la pause ou l’arrêt d’un sandbox et le début et la fin de chaque travail, datés, jamais la valeur collée ni le laissez-passer.</li>
<li><strong>Les instances de tes sandboxes :</strong> l’identifiant de chaque machine ouverte pour ton projet chez Agent37, gardé après son arrêt pour rattacher ce qu’elle a coûté à Pono à ton projet. Seul l’administrateur de Pono voit ces coûts ; toi, tu vois les minutes de travail de ton agent ce mois-ci, jamais un montant.</li>
<li><strong>Les erreurs de Pono :</strong> quand une étape de Pono échoue, son type, son code, sa date et un court message nettoyé (sans jeton, laissez-passer, mot de passe ni paramètres d’adresse), regroupés par type ; visibles par l’administrateur de Pono seulement, pour réparer.</li>
</ul>`,
      },
      {
        id: 'pourquoi',
        title: 'Pourquoi',
        html: '<p>Pour t’ouvrir ton compte, le protéger, prouver ton accord aux conditions, créer tes projets (dépôt et bases de données), faire travailler ton agent avec ton abonnement et te montrer ce qu’il en reste. Rien d’autre : pas de publicité, pas de revente, pas de mesure d’audience.</p>',
      },
      {
        id: 'duree',
        title: 'Combien de temps',
        html: '<p>Ton compte tant qu’il existe. Son journal 12 mois : les lignes plus anciennes sont effacées, et toutes le sont avec ton compte. Un agent relié et ses quotas jusqu’à ce que tu choisisses « Déconnecter partout » ou que ton compte soit supprimé. Ton autorisation GitHub tant que ton compte existe, ou jusqu’à ce que tu la révoques. Tes projets, leurs bases de données et leurs travaux tant que ton compte existe, ou jusqu’à ce que tu effaces le projet : ses bases, son sandbox, ses specs, travaux, bilans, photos, secrets et calendrier sont alors supprimés, son dépôt seulement si tu le demandes ; le journal garde une ligne disant que le projet a été effacé. Tes photos de projet jusqu’à ce que tu les retires, ou que le projet ou ton compte soit supprimé. Les secrets de ton application jusqu’à ce que tu les retires, ou que le projet ou ton compte soit supprimé ; une demande de clé, jusqu’à ce que tu la donnes ou l’ignores, puis tant que le projet existe. Un compte d’outil relié jusqu’à ce que tu le retires, ou que ton compte soit supprimé ; la clé d’envoi faite pour un projet, jusqu’à ce que le projet arrête cet outil ou soit effacé. Un sandbox jusqu’à ce que tu l’arrêtes : il est alors supprimé chez Agent37 avec ce qu’il contient, et ses laissez-passer cessent aussitôt de servir. Une session dure 30 jours au plus ; une session expirée est effacée à la connexion suivante de n’importe qui.</p>',
      },
      {
        id: 'acces',
        title: 'Qui y a accès',
        html: `<ul>
<li><strong>Contabo GmbH</strong> (Allemagne), qui héberge le serveur de Pono.</li>
<li><strong>Neon, Inc.</strong>, qui héberge la base de données de Pono et celles de tes projets à Francfort (Allemagne).</li>
<li><strong>GitHub, Inc.</strong>, chez qui tu te connectes et où vit le code de tes projets, dans ton propre compte : GitHub sait que tu utilises Pono.</li>
<li><strong>Agent37</strong>, qui héberge le sandbox de tes projets dans sa région Europe, dans le compte de Pono.</li>
<li><strong>Agent37, OpenRouter et le fournisseur du modèle inclus</strong>, seulement si tu utilises l’agent inclus : Agent37 transmet ses appels par OpenRouter. Agent37 choisit ce modèle, peut en changer et n’en nomme pas le fournisseur ; il peut se trouver hors d’Europe.</li>
<li><strong>Anthropic, PBC</strong>, à qui Pono transmet les appels au modèle de ton agent Claude Code, avec ton propre abonnement.</li>
<li><strong>OpenAI, L.L.C.</strong>, à qui Pono transmet les appels au modèle de ton agent Codex, avec ton propre abonnement ChatGPT.</li>
<li><strong>Cloudflare, Inc.</strong> (Workers AI), qui génère les images que ton agent demande, sur son réseau mondial, dans le compte de Pono : il reçoit la description écrite par ton agent, jamais tes photos ni ton compte.</li>
<li><strong>Openverse</strong> (WordPress.org), où Pono cherche des photos sous licence libre : il reçoit les mots de la recherche écrits par ton agent ; Pono télécharge ensuite la photo choisie depuis le site qui l’héberge. Rien de ton compte n’est transmis.</li>
<li><strong>Resend, Inc.</strong> (États-Unis), qui envoie les e-mails « À décider » et ceux des demandes d’aide : il reçoit ton adresse e-mail et le contenu du message.</li>
</ul>
<p>Dans Pono, chaque compte est isolé des autres par la base elle-même. Seuls les administrateurs de Pono voient la liste des comptes.</p>`,
      },
      {
        id: 'cookies',
        title: 'Cookies',
        html: `<p>Pono n’utilise aucun cookie de mesure ni de publicité. Il dépose seulement :</p>
<ul>
<li><code>pono_session</code> : garde ta session ouverte, 30 jours.</li>
<li><code>pono_oauth_state</code> : protège la connexion par GitHub, 10 minutes.</li>
<li><code>pono_locale</code> : retient ta langue, 400 jours.</li>
<li><code>pono_theme</code> : retient ton thème clair, sombre ou automatique, 1 an.</li>
<li><code>pono_zone</code> : retient ton fuseau horaire, pour écrire les heures à la tienne, 1 an.</li>
</ul>`,
      },
      {
        id: 'droits',
        title: 'Tes droits',
        html: '<p>Sur la page <a href="/account">Compte</a> de la console, ou en le demandant à ton assistant, tu peux télécharger une copie de tes données (un fichier JSON, sans aucune valeur scellée) et supprimer ton compte : tous tes projets sont effacés comme quand tu effaces un projet, puis ton compte, ton journal et tout ce qui s’y rattache ; tes dépôts restent, sauf si tu demandes de les effacer aussi. Le lien de copie donné à ton assistant s’ouvre une fois, dans les 10 minutes ; Pono n’en garde qu’une empreinte. Pour faire corriger une donnée, ou pour toute question, écris à <a href="mailto:contact@kete.digital">contact@kete.digital</a>. Tu peux aussi saisir l’autorité de protection des données de ton pays.</p>',
      },
      {
        id: 'changements',
        title: 'Changements de cette politique',
        html: '<p>Cette page change quand Pono garde de nouvelles données ou confie des données à un nouveau prestataire. La date en haut de la page dit quand elle a changé.</p>',
      },
    ],
  },
  processing: {
    title: 'Accord de traitement des données',
    lead: 'Ce que Pono fait des données des clients de ton application, quand tu la mets en ligne avec Pono.',
    sections: [
      {
        id: 'roles',
        title: 'Qui décide, qui exécute',
        html: '<p>Ton application peut garder des données de tes propres clients : comptes, commandes, messages. Tu décides de ces données et de leur usage : tu en es le responsable du traitement. Kete, éditeur de Pono, les traite seulement pour ton compte : il en est le sous-traitant au sens de l’article 28 du RGPD. Cet accord complète les <a href="/legal/terms">conditions d’utilisation</a> et vaut tant que Pono garde des données pour toi.</p>',
      },
      {
        id: 'objet',
        title: 'Quelles données, pour quoi faire',
        html: '<p>Les données que ton application écrit dans sa base de production. Pono les garde dans cette base, en prend une copie avant chaque mise en ligne et la remet en place si tu le demandes. Il ne les lit pas, ne les analyse pas, ne s’en sert pas pour lui et ne les donne pas à ton agent : l’agent travaille sur une base de staging séparée.</p><p>Quand ta version en ligne répond, Pono garde une image de sa page d’accueil, telle qu’un visiteur la voit.</p><p>Quand une page casse chez un visiteur, ton application envoie à Pono le message de l’erreur, le début de sa trace et la page, sans ses paramètres ni ce que le visiteur a saisi. Quand tu regardes les chiffres du projet, ton application répond à Pono par des totaux, sans rien qui désigne une personne. Pono en retire les adresses e-mail, les jetons et les longs nombres, puis s’en sert pour te proposer une correction, que ton agent lit. Si ton code écrit d’autres données de tes clients dans ses messages d’erreur, elles peuvent s’y trouver : évite-le.</p><p>Quand tu crées une sonnette, l’outil que tu y branches envoie à Pono le message que tu as choisi. Pono en retire aussi les adresses e-mail, les jetons et les longs nombres ; un nom ou un texte libre y reste. N’envoie que ce dont ton agent a besoin.</p>',
      },
      {
        id: 'instructions',
        title: 'Tes instructions',
        html: '<p>Pono agit sur tes gestes dans la console ou dans ton assistant : mettre en ligne, revenir à la version d’avant, remettre la base, retirer le site, copier ou reprendre les bases, quitter Pono, effacer le projet. Chacun est noté dans le journal de ton compte. Si une instruction semble contraire à la loi, Kete te le dit.</p>',
      },
      {
        id: 'securite',
        title: 'Sécurité et confidentialité',
        html: '<ul><li>L’adresse de la base et les clés de production sont chiffrées (AES-256-GCM) et ne sont jamais affichées.</li><li>Les clés de production ne vont jamais dans le sandbox de ton agent.</li><li>Les personnes que tu invites sur un projet n’ont accès ni à sa base ni à ses clés.</li><li>La base est jointe par une connexion chiffrée.</li><li>Dans la console, l’administration de Pono ne voit le contenu d’un projet que si tu demandes de l’aide, pour la durée que tu choisis, sans accès à la base ni aux clés.</li><li>Seule la personne qui administre Pono peut accéder aux serveurs, pour les faire fonctionner ou répondre à ta demande, et elle est tenue à la confidentialité.</li></ul>',
      },
      {
        id: 'sous-traitants',
        title: 'Les sous-traitants de Pono',
        html: '<ul><li><strong>Neon, Inc.</strong> : héberge les bases de ton application et leur copie, à Francfort (Allemagne), dans le compte de Pono. Si tu as créé le projet sur ton propre compte Neon, ou si tu y as repris ses bases, elles sont les tiennes et relèvent de ton contrat avec Neon.</li><li><strong>Contabo GmbH</strong> (Allemagne) : héberge le serveur de Pono, qui garde l’adresse chiffrée de la base, l’image de la page d’accueil et les erreurs signalées.</li><li><strong>Agent37, OpenRouter et le fournisseur du modèle inclus</strong> : reçoivent le code de ton projet et les captures à vérifier, seulement si tu utilises l’agent inclus. Ce fournisseur n’est pas nommé par Agent37 et peut se trouver hors d’Europe.</li></ul><p>L’hébergeur de ton site (Netlify ou ton serveur) et tes services d’e-mail, de paiement, de suivi des erreurs ou de mesure d’audience sont choisis et reliés par toi : ils travaillent pour toi, sous leurs propres conditions.</p><p>Un nouveau sous-traitant est annoncé sur cette page avant de recevoir des données. Tu peux t’y opposer en écrivant à <a href="mailto:contact@kete.digital">contact@kete.digital</a>.</p>',
      },
      {
        id: 'aide',
        title: 'T’aider à répondre',
        html: '<p>Si l’un de tes clients demande à voir, corriger ou effacer ses données, tu le fais dans ton application. Si tu n’y arrives pas, écris-nous : nous t’aidons. Nous t’aidons aussi à documenter la sécurité si une autorité te le demande.</p>',
      },
      {
        id: 'violation',
        title: 'En cas de fuite',
        html: '<p>Si des données de ton application sont touchées par un incident chez Pono ou l’un de ses sous-traitants, Kete te prévient sans tarder après l’avoir appris, avec ce qu’il en sait, pour que tu puisses informer l’autorité et tes clients.</p>',
      },
      {
        id: 'duree',
        title: 'Durée et effacement',
        html: '<p>Une seule copie de la base est gardée : la suivante la remplace. Si tu remets la base, l’état remplacé est gardé jusqu’à ta mise en ligne suivante. Retirer la version en ligne supprime le site et la copie ; la base reste jusqu’à ce que tu effaces le projet. Effacer le projet ou ton compte supprime ses bases. Pour garder tes données, télécharge une copie des bases en SQL, ou reprends-les sur ton compte et quitte Pono : il efface alors l’adresse des bases et ne garde aucune de tes données. Pense à changer leur mot de passe. L’hébergeur des bases peut garder un historique technique de quelques heures.</p><p>Une erreur signalée est effacée 30 jours après la dernière fois qu’elle s’est produite. La spec qui la répare en cite le message et reste avec le projet.</p>',
      },
      {
        id: 'preuve',
        title: 'Vérifier',
        html: '<p>Tu peux demander à <a href="mailto:contact@kete.digital">contact@kete.digital</a> les informations qui montrent que cet accord est respecté.</p>',
      },
    ],
  },
};
