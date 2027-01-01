# Décisions de Pono v3

Chaque décision une seule fois. Les décisions de la v2 restent dans le dépôt `pono` ; celles qui
sont reprises ici le disent.

## D-001 — Pono v3 repart d'un dépôt neuf (2026-12-14, validée)

La v2 est devenue trop lourde (64 outils MCP, règles empilées, chat qui code à distance). La v3 est
construite dans ce dépôt privé, seulement à partir de ce qui est validé. La v2 reste en production,
gelée, jusqu'à la bascule (spec 034).

## D-002 — Les sept décisions d'architecture (2026-12-15, validées)

1. L'agent de la personne travaille dans le sandbox, avec son abonnement, piloté par ACP.
2. ACP est le protocole pour tous les agents (adaptateurs officiels épinglés).
3. ~~Une tâche = une branche = une PR~~ → remplacée par D-005.
4. Le chat ne code plus : il cadre, lance, montre et fait décider.
5. Un sandbox par projet.
6. Jeton GitHub court limité au dépôt, aucun droit sur les workflows, liste réseau ; aucune clé
   GitHub dans le sandbox (Pono échange par bundles et pousse lui-même, preuve P4).
7. Arrêt et pause automatiques du sandbox.

## D-003 — Ligne directrice (2026-12-17, validée)

Pono apporte l'ingénierie à ceux qui construisent avec l'IA : la personne décide dans son chat, son
agent construit selon une méthode éprouvée, et rien ne part sans sa parole. Tout ajout doit servir
la méthode, passer par le seul tuyau et laisser la décision à la personne.

## D-004 — Les boucles (2026-12-17, validées)

Plan, Qualité et Production d'abord ; Rythme et Objectifs ensuite. Une boucle ne fait que créer une
spec ou faire reprendre un travail ; elle ne valide jamais et ne met jamais en production. Niveau
d'autonomie par boucle (signaler, proposer, construire) ; Production propose par défaut. Plages de
travail autonome configurées librement par la personne, jamais imposées ni nommées. Un budget par
boucle, puis file d'attente et bascule d'assistant.

## D-005 — Corrections de l'architecture (2026-12-17, validées)

1. L'unité du tuyau est la **spec** : une spec = une branche = une PR ; les tâches sont des étapes
   dans `tasks.md` ; une petite demande devient une spec courte.
2. Deux portes : « oui » → `staging` ; « mets en production » → `staging` → `main`.
3. CI obligatoire sur la PR, branches protégées.
4. Une branche Neon par spec ; migrations compatibles en avant et en arrière ; retour arrière du
   code et de la base.
5. Vérificateur séparé de l'agent.
6. Le bilan écrit les décisions et les leçons dans le dépôt.
7. La spec et ses critères sont montrés avant le code.
8. Specs en parallèle en P3.

## D-006 — Forme du code (2026-12-17, validée)

Monolithe modulaire dans un monorepo pnpm. Un seul niveau métier, `features/`, nommé pour le besoin
de la personne (forme d'app validée en v2, D-120), partagé par `apps/server` (Hono) et `apps/web`
(TanStack Start). Chaque feature est un paquet `@pono/<nom>` dont le seul point d'entrée est
`index.ts`. Fournisseurs dans `packages/adapters/<nom>`, branchés seulement dans
`apps/server/src/main.ts`. Règles vérifiées par `pnpm check:architecture`.

## D-007 — Ajouts à la feuille de route (2026-12-17)

Retenus : abonnement à Pono, secrets de l'application, import d'un dépôt, reprise du projet,
sauvegardes et données personnelles, suivi de Pono, banc de qualité, starters et fonctionnalités
prêtes, domaine personnalisé, plusieurs personnes par projet, accès de l'opérateur avec accord.
Pono se construit avec Pono dès la fin de P1. Le connecteur MCP est découpé : outils et OAuth
(011), écrans MCP Apps (012 puis un écran par spec concernée).

## D-008 — Travail autonome (2026-12-17)

L'auteur autorise l'implémentation autonome de la v3, specs enchaînées, jusqu'à la fusion
`staging` → `main`, toujours par PR avec CI verte. Les preuves qui ont besoin de l'auteur (E1) sont
signalées, jamais contournées.

## D-009 — Squelette du dépôt (spec 001)

Workspaces pnpm `apps/*`, `features/*`, `packages/*`, `packages/adapters/*`. TypeScript strict
exécuté directement (tsx côté serveur, Vite côté console), sans étape de compilation des paquets :
chaque paquet expose ses sources par `exports`, ce qui interdit aussi les imports profonds.
`/health` du serveur ne touche pas la base. CI : types, lint, format, architecture, textes, tests
sur une vraie base Postgres, recherche de secrets.

## D-010 — Design de la console : celui de Nettio, accent indigo (2026-12-17)

L'auteur : « Pour le design, utilise celui de nettio avec la couleur que je te laisse proposer ».
La console reprend **mot pour mot** la feuille de style validée de Nettio (maquette Yoji, arrondis
de 2, 3 et 4 px, boutons inspirés de Porsche, thème clair, sombre ou automatique choisi par la
personne), ses polices (Inter, Geist Mono, hébergées chez nous) et ses icônes d'interface. Seul
l'accent change : **indigo** (`#4f46e5` en remplissage, texte blanc ; `#a5b4fc` en encre sur fond
sombre, `#4338ca` sur fond clair). C'est la couleur d'action de la console v2 : il assure la
continuité de Pono et se distingue du jaune de Nettio. Comme chez Nettio, les boutons principaux
prennent la couleur du texte (noir en clair, blanc en sombre, à la manière de Porsche) ; l'accent
marque les signaux : compteurs, case cochée, ce qui attend la personne.
`packages/design/styles/pono.css` n'est pas reformaté, pour rester comparable ligne à ligne à celui
de Nettio : l'écart tient en deux lignes. Les ajouts propres à Pono vont dans `pono-shell.css`. Pour
la v3, cette décision remplace la règle v2 « rayon 0 ».

## D-011 — Portée des données, RLS forcée, migrations (spec 002)

Chaque requête vit dans une transaction à portée : `withAccount` (un compte) ou `withSystem` (Pono
lui-même : boucles, webhooks, administration). Les politiques lisent `pono.account_id` et
`pono.scope`. La RLS est **forcée** sur chaque table (le contrôle d'architecture le vérifie), si
bien qu'un oubli de portée ne montre rien au lieu de tout montrer. Le journal est en ajout seul :
des déclencheurs refusent la modification, la suppression et la troncature, y compris pour le
propriétaire. Les migrations sont des fichiers `.sql` numérotés, appliqués une fois sous verrou et
jamais modifiés ensuite (somme de contrôle). En production, le serveur refuse de démarrer si son
rôle contourne la RLS (superutilisateur ou BYPASSRLS).
**À vérifier au premier déploiement de la v3 (pas encore planifié)** : si le rôle propriétaire de la base Neon a BYPASSRLS,
créer un rôle d'application dédié, sans cet attribut.

## D-012 — `main` n'exige plus une branche à jour (2026-12-17)

Avec l'option « à jour » sur `staging` et sur `main`, chaque mise en production créait sur `main`
un commit de fusion absent de `staging` : la PR suivante `staging` → `main` comme la PR de retour
`main` → `staging` restaient bloquées. L'option est retirée **sur `main` seulement** ; la PR et la
CI « check » y restent obligatoires et les administrateurs y restent soumis. Rien n'est perdu : la
CI d'une PR teste le résultat de la fusion avec la base. Les fusions vers `staging` gardent
l'option.

## D-013 — Comptes et connexion (spec 003)

On entre par **GitHub** (choix de la v2, D-015 de la v2) : chaque projet vit dans un dépôt de la
personne. Le fournisseur d'identité est un port ; GitHub et une connexion locale (développement
seulement, `PONO_DEV_SIGN_IN=1`, jamais en production) sont des adaptateurs. Le jeton GitHub reçu à
la connexion n'est pas gardé : l'accès aux dépôts viendra par l'application GitHub (008). Session :
jeton aléatoire dans un cookie httpOnly, seule son empreinte SHA-256 est en base, 30 jours. Les
POST exigent du JSON et, quand le navigateur l'indique, l'origine de la console. Conditions : case à
cocher avec liens vers les vraies pages, bouton inactif tant qu'elle n'est pas cochée, acceptation
datée sur le compte et dans le journal ; une nouvelle version des pages redemande l'accord. Rôle :
`admin` pour les identifiants de `PONO_ADMIN_LOGINS`, relu à chaque connexion. Une personne ne peut
modifier que les colonnes des conditions de son compte (déclencheur), jamais son rôle. La console
relaie `/auth` et `/v1` vers le serveur : une seule origine, les mêmes cookies.
Pages légales (mentions, conditions, confidentialité avec les cookies) en français et en anglais,
faits vérifiés le 17 décembre : serveur chez Contabo GmbH (registre RIPE de l'adresse de
pono.kete.digital, partagée avec Nettio et Firmo), base Neon à Francfort (aws-eu-central-1, API
Neon). Chaque spec qui garde de nouvelles données ou ajoute un prestataire met ces pages à jour.
L'essai avec la vraie connexion GitHub attend l'application GitHub de la v3 (E9, auteur).

## D-014 — Agents reliés et coffre (spec 004)

Pono fait travailler l'agent de la personne avec **son abonnement**, jamais avec une clé d'API
facturée à l'usage : un jeton `sk-ant-api…` ou un fichier Codex qui porte `OPENAI_API_KEY` est
refusé avec un message clair. Ce qui est accepté : le jeton d'abonnement de `claude setup-token`
(`sk-ant-oat…`) et le fichier `~/.codex/auth.json` d'une connexion ChatGPT. La personne le
colle dans la page **Agents** de la console ; aucun outil MCP ne touche aux connexions (comme D-106
de la v2). La connexion en un clic, dans le sandbox même, viendra avec 006.

La valeur est scellée dès réception par le coffre de `platform` (AES-256-GCM, clé
`PONO_SECRETS_KEY` de 32 octets, format `v1:`), avec le compte et l'agent en données associées :
copiée sur un autre compte, elle ne s'ouvre pas. Elle n'est jamais renvoyée par l'API ni écrite au
journal. Seul `openConnection`, en portée système, l'ouvre : il est réservé au lanceur de travail
(006). Le quota (part utilisée par fenêtre, remise à zéro) est rangé par ce lanceur après chaque
travail (`recordQuota`) ; la console montre la dernière mesure ou « pas encore mesuré ».
« Déconnecter partout » efface la connexion **et** ses quotas. Sans `PONO_SECRETS_KEY`, le
serveur démarre mais refuse de relier (503 `vault_unconfigured`).

La page de confidentialité décrit ces données ; chaque page légale a désormais sa propre date
(confidentialité au 18 décembre), seule la date des conditions suit `TERMS_VERSION`.
Sur téléphone, la barre du bas de Nettio (`.bnav`) remplace la navigation latérale cachée et porte
la déconnexion, absente du téléphone depuis 003.

## D-015 — Créer un projet : dépôt de la personne, bases de Pono (spec 005)

**Le dépôt appartient à la personne** : il est créé dans son compte GitHub, privé, avec `README.md`,
`brief.md`, `.pono/plan.yaml` (feuille de route vide) et `.gitignore`, puis la branche `staging`.
Créer un dépôt dans un compte personnel exige un jeton **de la personne** (un jeton
d'installation ne le peut pas), et le chat devra créer un projet sans passer par le navigateur
(`start_project`, 011). Pono **garde donc l'autorisation GitHub** rendue à la connexion, chiffrée
dans le coffre et liée au compte, et la renouvelle quand elle expire (8 h, jeton de renouvellement
de 6 mois, renouvelé sous verrou de ligne). Cela remplace « le jeton GitHub n'est pas gardé » de
D-013. Elle ne sert qu'à créer les dépôts ; sans elle, `reconnect_required` et la console propose
de se reconnecter, puis ramène sur la page quittée (chemin interne seulement, porté par le cookie
d'état déjà déclaré). L'application GitHub doit avoir la permission « Administration » en écriture.
La protection de `main` et `staging` (PR obligatoire) est tentée ; un compte gratuit ne peut pas
protéger un dépôt privé : la fiche le dit, et Pono reste la seule porte (aucune clé GitHub dans le
sandbox, D-002).

**Les bases appartiennent à Pono** : deux projets Neon par projet (production, staging), dans
l'organisation Kete, Postgres 17, 0,25 CU, Francfort, avec une clé d'organisation dédiée. Leurs
adresses de connexion sont scellées (contexte projet et étape) et jamais affichées. Avant la
première mise en production d'une application (025), l'accord de traitement des données (DPA) est
publié : Pono hébergera alors les données des clients de nos clients.

**Création en étapes reprenables** : dépôt → fichiers → `staging` → protection → base de
production → base de staging. Chaque étape réussie est gardée ; « Reprendre » continue à
l'étape en échec sans rien refaire. Un nom déjà pris sur GitHub arrête tout avant la moindre
création : le projet est oublié et la personne choisit un autre nom. La création se fait dans la
requête (13 s mesurées) : aucune file ni interrogation de la base.

Hors de 005 : le **sandbox** est créé au premier travail (006), qui porte son cycle de vie ;
relier Pono à l'assistant en un clic est le connecteur (011) ; supprimer un projet vient avec la
reprise du projet (030). Les requêtes filtrent aussi par compte en plus de la RLS (défense en
profondeur : un rôle qui contournerait la RLS ne montrerait toujours rien d'autre).

## D-016 — Le sandbox du projet et le relais du modèle (2026-12-18, spec 006, preuve E3)

**Le jeton d'abonnement n'entre jamais dans le sandbox.** L'agent reçoit un **laissez-passer**
(`pono-pass-…`, un par sandbox et agent, gardé seulement haché) et l'adresse du **relais** de Pono
(`/relay/model`). Le relais n'accepte que les chemins d'appel au modèle, reconnaît le
laissez-passer, ouvre la connexion de la personne (D-014) et transmet en continu ; il n'écrit
jamais d'en-tête ni de corps. Laissez-passer révoqué, sandbox arrêté ou agent déconnecté : refus
immédiat (`agent_disconnected`). Preuve E3 : un agent entièrement compromis n'a rien trouvé à voler.
Ce relais **remplace l'utilisateur Unix séparé** de l'architecture : l'hébergeur ne donne pas root,
ni sur conteneur ni sur machine virtuelle ; l'utilisateur séparé reviendra si une image le permet.
Codex a rejoint le relais en 007 (D-017).

**Liste réseau** : le relais et le registre npm, rien d'autre. Ni GitHub (bundles, P4), ni
fournisseur du modèle (relais). Risque restant écrit (rapport E3) : le registre npm accepte aussi
des publications ; un registre en lecture seule viendra avant l'ouverture au public.

**Cycle de vie** : un sandbox par projet, créé au premier travail (ou par « Ouvrir » sur la fiche),
dans le compte de Pono chez l'hébergeur actuel, **région Europe** (machine virtuelle : l'Europe
n'offre que ce type), 2 vCPU, 4 Go, plafond mensuel (10 USD par défaut). Environnement construit à
la main : dossiers de travail et adaptateur ACP épinglé (installés en moins d'une minute, 12 s
mesurées). Pause automatique après 15 minutes sans activité, pause et reprise à la main, **arrêt =
suppression** (recréé au prochain travail, laissez-passer révoqués). Aperçu : lien signé d'une
heure vers le port 3000, refusé tant que rien n'écoute.

Remplace « en un clic dans le sandbox » de 004 : le jeton collé dans la console sert au relais,
il n'y a rien à relier dans le sandbox.

## D-017 — Les travaux de l'agent : pont, règle, reprise et quotas (2026-12-18, spec 007, preuves E1 et E2)

**Un travail** est une consigne donnée à un agent (Claude Code ou Codex) sur un projet ; un seul
travail vivant par projet. Pono ouvre le sandbox s'il dort, démarre un **pont** dans le sandbox, puis
pilote l'agent par ACP : `initialize`, `session/new`, `session/prompt`. États : démarre, en cours,
fini, arrêté, interrompu (avec sa raison), en attente du quota, échoué.

**Le pont** (`bridge.cjs`, épinglé avec `ws`) écoute sur un port publié du sandbox, protégé par une
clé (scellée par le coffre de Pono). Il lance l'agent avec le **seul environnement construit par
Pono** (laissez-passer, relais, `HOME`, `PATH`), numérote chaque ligne de l'agent dans un journal
et rend, à qui revient avec `?since=`, ce qu'il a manqué. Lui-même démarre avec un environnement vide :
les variables de l'hébergeur n'atteignent ni le pont ni l'agent. Pono garde le fil en base (ajout
seul) et le pousse à la console en flux serveur ; aucune interrogation de la base.

**Reprise** : liaison perdue, Pono reprend depuis la dernière ligne gardée (six essais) ; au
redémarrage de Pono, les travaux en cours sont rattachés ; agent disparu, sandbox muet ou arrêté :
« interrompu » avec la raison, « Relancer » refait le travail. Rejeu ignoré : une ligne déjà vue et
une demande déjà tranchée ne comptent qu'une fois.

**La règle écrite** répond aux demandes d'autorisation de l'agent : tout est permis sauf pousser du
code (Pono pousse lui-même), télécharger hors de la machine, supprimer hors du dossier du projet,
toucher la CI. Chaque décision est dans le fil. Claude Code travaille en `acceptEdits` ; Codex en
`on-request` avec des règles `prefix_rule` qui le font demander avant ces commandes (`untrusted`
n'existe plus dans Codex). Quand un agent termine son tour sur un refus (Codex le fait), Pono lui dit
ce qui a été refusé et le travail continue, trois fois au plus.

**Quotas et refus (E2)** : le relais lit à chaque réponse les fenêtres de l'abonnement (5 heures et
semaine ; en-têtes `anthropic-ratelimit-unified-*` et `x-codex-*`) et les garde pour la page Agents.
Quota épuisé : le travail s'arrête « en attente du quota » avec l'heure de remise à zéro. Jeton
refusé : « échoué », avec le lien pour le remplacer. **Pono ne renouvelle pas la connexion Codex** :
le renouvellement ferait tourner le jeton et casserait le Codex local de la personne ; à
l'expiration, refus et « relie de nouveau ».

**Codex (E1 et D-016)** : le relais transmet `/codex/responses` au service Codex de l'abonnement
ChatGPT avec le jeton d'accès et le compte tirés du fichier de connexion ; l'agent n'a qu'un fournisseur
« pono » pointé sur le relais avec le laissez-passer.

Risques restants : la clé du pont est lisible par l'agent (même utilisateur) ; registre npm en
lecture seule et plafond d'appels par travail avant l'ouverture au public.

## D-018 — Le code et la base de chaque branche (2026-12-18, spec 008, preuve E5)

**Le code** : Pono garde un **miroir** du dépôt sur son serveur et l'envoie au sandbox en paquet git ;
le sandbox n'a jamais d'accès au dépôt. Chaque travail a une **branche `NNN-slug`** (numéro suivant
ceux du dépôt, visible, jamais exigé) partie de `staging` ; « Continuer » repart de la même branche
et met à jour la même PR. À la fin du travail, Pono reprend les commits en paquet git dans une
référence d'attente et les **contrôle sur sa propre copie** : aucun fichier de CI (de tout hébergeur),
aucun secret dans les lignes ajoutées (jetons de modèle, laissez-passer, jetons de l'hébergeur de
code, clés privées, adresses de base avec mot de passe, clés d'accès connues, mot de passe de la base
de la branche), 50 Mo au plus. Puis il **pousse lui-même** avec un jeton d'installation de
l'application GitHub d'une heure, limité au seul dépôt (contenu et PR, rien sur les workflows),
révoqué aussitôt, et ouvre ou retrouve la **PR vers `staging`**. Le jeton ne passe que dans un en-tête.
Refus : rien n'est poussé, les raisons sont gardées et montrées ; la suite repart du dernier commit
poussé.

**La base** (E5) : une **branche Neon par branche git**, dans le projet de staging, 0,25 CU, avec son
**propre mot de passe** (une branche copie ceux de son parent). L'agent reçoit sa seule
`DATABASE_URL` ; la liste réseau reçoit le seul hôte de la branche ; accès par le pilote Neon en
**WebSocket** (le port 5432 est fermé chez l'hébergeur ; le pilote HTTP passe par un hôte partagé de
la région, qu'on n'ouvre pas). Dix branches au plus par projet. **PR fusionnée ou fermée** → webhook
signé de l'application → branche supprimée ; jamais d'interrogation.

À faire au déploiement de la v3 : abonner l'application GitHub aux événements « Pull request » et
pointer son webhook vers `/webhooks/code-host` ; le serveur a besoin de `git` et d'un dossier
pour les miroirs (`PONO_MIRRORS_DIR`).

## D-019 — La spec, les portes et la file (2026-12-18, spec 009)

**La spec** est l'unité du tuyau : une demande, une branche `NNN-slug`, une PR vers `staging`. Elle
suit un seul chemin : proposée → validée (dans la file) → en cours → à relire → sur staging, ou
abandonnée (« vérifiée » viendra avec le vérificateur, 018 ; la production avec 026). Une petite
demande devient une spec courte : « Lancer » dans la console la valide d'office (le clic de la
personne vaut sa parole) ; une spec proposée par l'assistant attend son « oui ».

**Les portes** : seule la personne fait passer une spec sur staging. Spec à relire : « oui » → Pono
fusionne la PR dans `staging` (si l'hébergeur refuse, la raison est montrée et la spec reste à relire) ;
« retour » + texte → l'agent reprend la même branche, même PR. Une spec dont le travail n'a rien
poussé attend aussi la personne (retour ou abandon). Chaque décision est gardée telle quelle (ajout
seul) avec sa source (console ou assistant), et **réclame la spec par son numéro de version** avant
toute étape longue : deux décisions simultanées ne passent jamais toutes les deux.

**La file** : une seule spec à la fois par projet, du départ jusqu'à staging ; la suivante part
quand la précédente est sur staging ou abandonnée (elle part ainsi d'un staging qui la contient).
Elle avance sur des événements (lancement, validation, décision, fin d'un travail, PR fusionnée ou
fermée sur l'hébergeur), jamais par interrogation. La personne peut mettre une spec en tête.

Les deux features restent séparées : `specs` décrit ce dont elle a besoin des travaux par un port,
branché sur `work` dans `main.ts`.

## D-020 — Les preuves de ce que l'agent a fait (2026-12-18, spec 010, preuve P10)

La personne ne croit pas l'agent sur parole : **à chaque commit** (vu par le pont dans le dépôt du
sandbox) et **à chaque étape que l'agent annonce** avec l'outil `share_progress`, Pono relance
l'application du dossier de travail sur le port 3000 (`npm start` si le projet en a un, sinon les
fichiers servis tels quels), la photographie avec un Chromium sans écran sur son serveur et ajoute
l'étape au fil, image comprise. L'étape est gardée aussitôt et la capture suit : l'agent n'attend
jamais. Une capture montre l'application au moment où elle est prise.

`share_progress` est un petit serveur MCP sur le relais, protégé par le laissez-passer, que Pono
propose à l'agent par ACP seulement si l'agent annonce savoir joindre un serveur MCP en HTTP. Les
étapes de Pono passent par le pont (une seule numérotation, rejeu compris) ; le pont masque les
en-têtes d'autorisation dans son journal.

**Faits vérifiés** : à la livraison, Pono écrit ce qu'il a constaté lui-même sur sa copie (commits,
fichiers, lignes ajoutées et retirées, contrôles passés, application qui répond dans le sandbox),
sur le travail, la spec et dans le corps de la PR. **CI** : l'état des contrôles de la PR est lu chez
l'hébergeur quand la personne regarde la spec (une minute de cache), jamais en boucle ; le jeton
d'une heure demande `checks` et `statuses` en lecture.

Au déploiement : le serveur a besoin d'un Chromium (`PONO_BROWSER_PATH`) ; sans lui, les étapes
n'ont pas d'image.

## D-021 — Pono dans l'assistant : le connecteur (2026-12-18, spec 011)

La personne fait tout depuis **son assistant** ; la console sert à relier son abonnement, à
consentir et à voir le détail. Pono expose un **serveur MCP** (`/mcp`, HTTP, JSON-RPC) avec des
instructions (cadrer avant de lancer, ne jamais dire « oui » à la place de la personne, montrer les
captures, numéro de spec visible mais jamais exigé) et neuf outils : `list_projects`,
`start_project`, `project_status`, `request_change` (la demande de la personne vaut sa parole :
la spec part), `propose_spec` (attend son « oui »), `list_specs`, `decide` (seulement sur sa
parole), `wait_progress` (attend une vraie étape, 50 s au plus, sur les événements du travail),
`show_preview`. Réponses en texte, captures en images : un assistant sans écran voit quand même.

**OAuth** : métadonnées publiées, inscription automatique du client, code avec PKCE S256, jeton
d'une heure et jeton de renouvellement tournant (30 jours), tout gardé haché. Le consentement se
donne dans la console (`/connect`) ; refuser renvoie `access_denied`. Les assistants reliés se
voient et se déconnectent sur la page Agents ; la déconnexion coupe aussitôt. Les décisions prises
par l'assistant sont gardées avec la source « assistant ».

La console relaie `/oauth`, `/mcp` et `/.well-known` : l'adresse du connecteur est celle de la
console. Les écrans dans le chat viennent avec 012.

## D-022 — Les écrans de Pono dans le chat (2026-12-18, spec 012)

Deux écrans MCP Apps, servis par le connecteur (`ui://pono/progress` et `ui://pono/preview`, type
`text/html;profile=mcp-app`) : le **fil du travail** (spec et état, étapes avec captures, résumé de
l'agent, PR, et la porte « Oui, sur staging » ou « Retour ») et l'**aperçu** (l'application en direct,
ses dernières captures). `project_status` et `wait_progress` y renvoient le premier, `show_preview`
le second ; leurs données arrivent par `structuredContent`, en plus du texte et des images qui
restent le repli des assistants sans écran.

Le clic de la personne dans l'écran vaut sa parole : l'écran appelle `decide` par l'assistant, et la
décision est gardée avec la source « assistant ». Les écrans ne chargent rien d'extérieur, ne portent
aucun jeton, suivent le thème et la langue que l'assistant leur donne ; leurs textes viennent des mêmes
messages que la console. Seul le domaine des aperçus est autorisé en cadre, donné par l'adaptateur de
l'hébergeur.

## D-023 — Le suivi de Pono : santé, erreurs, minutes et coûts (2026-12-18, spec 013)

**Erreurs** : chaque erreur inattendue du serveur (500) et chaque échec d’une étape (travail, sandbox,
livraison, capture, spec) est gardé dans `incidents`, une ligne par type et code, comptée, avec un
court exemple nettoyé (jetons, laissez-passer, mots de passe, paramètres d'adresse et longues chaînes
effacés). Les erreurs attendues (404, 409, refus) ne sont pas gardées. Pas d'outil extérieur.

**Santé** : la base de Pono et les trois hébergeurs (sandboxes, code, bases) sont vérifiés quand
l'administrateur ouvre la page, avec leur durée, jamais par une tâche répétée (la base dort).

**Coûts** : la dépense du mois est lue chez l'hébergeur des sandboxes et rattachée aux projets par
`sandbox_instances`, qui garde chaque instance après son arrêt ; ce qui n'a plus de projet (projet
effacé, autre usage du compte) est montré à part ; le total est comparé au plafond. La consommation
de chaque base de projet (calcul, stockage) est lue chez Neon. Les montants ne sortent que par
`/v1/admin/monitoring`, réservé au rôle administrateur.

**Minutes** : la personne voit sur l'accueil les minutes de travail de son agent ce mois-ci et le
nombre de travaux (`/v1/me/minutes`), jamais un montant.

## D-024 — Ce que les vrais assistants ont montré (2026-12-19, spec 013b, essai E8)

**Aperçu sans cadre** : l'hébergeur des sandboxes protège l'aperçu par un cookie `SameSite=Lax`,
qu'un navigateur n'envoie pas dans le cadre d'un autre site (ChatGPT) : page sans style ni images, puis
« lien expiré ». L'écran d'aperçu ne met donc plus le site en cadre : il montre la dernière capture en
grand et ouvre le site dans un nouvel onglet. Aucun domaine n'est plus autorisé en cadre (D-022
ajusté). Le lien vit tant que l'application tourne ; l'assistant le sait et en redemande un.

**Règle des téléchargements lue par commande** : seules les commandes `curl` / `wget` sont lues,
chacune seule (lignes, `;`, `&&`, `||`, `|`), sans le contenu écrit par un here-document ni le contenu
d'une modification de fichier. Une adresse locale sans schéma (`localhost:3107/x`) est reconnue, la valeur d'une option (`-o`, `-H`…) n'est pas lue comme une adresse. Un vrai téléchargement hors de la machine reste refusé.

**Une relance redonne la spec** : sur « change », l'agent reçoit le numéro, le titre, la demande de
départ et les critères, en plus de la phrase de la personne.

**Relance sans commit** : si la spec a déjà sa PR, elle revient « À relire » (« Oui » reste possible) ; « bloquée » est réservé à une spec sans PR. Les écrans montrent les captures du dernier travail qui en a montré.

**Un nouveau jeton efface les quotas** de l'agent : ils pouvaient venir d'un autre abonnement.

**Demande sans consigne** : l'assistant écrit seulement le changement ; sa première ligne devient le
titre.

**Reporté en 018** : le sandbox n'a ni navigateur ni accès au site de Playwright (vérifié le
2026-12-19) ; l'agent ne peut pas se capturer. La 018 lui donnera un navigateur et la consigne de se
relire en captures avant de rendre.

## D-025 — Pono pose la CI des projets qu'il crée (2026-12-20, spec 013d)

**Contexte** : le critère de fin de P0 demande une PR vers staging avec sa CI verte. Les projets
créés n'avaient aucune CI, et l'agent n'a pas le droit de changer `.github/workflows/` (règle
`workflows`, D-024) : il ne pouvait pas en poser une.

**Décision** : à la création, une étape `ci` (après les fichiers de départ, avant `staging`) écrit un
workflow générique `checks` avec le jeton de la personne : rien à contrôler sans `package.json` ;
sinon installation selon le verrou, puis `lint`, `typecheck`, `build` et `test` s'ils existent (le
`test` par défaut de `npm init` est ignoré). Le fichier vit dans l'adaptateur GitHub, pas dans le
domaine. Si GitHub refuse le fichier (l'application n'a pas le droit « Workflows »), l'étape finit
`unavailable` et la création continue, comme la protection.

**Ce qui ne change pas** : le jeton de l'agent n'a toujours aucun droit sur les workflows ; la
personne ne change sa CI qu'en passant par Pono. Les projets créés avant restent sans CI (la pose
sur un projet existant viendra avec 022 import-project).

**Action de l'auteur** : ajouter le droit « Workflows : lecture et écriture » à l'application GitHub
de Pono et l'accepter sur l'installation ; sans elle, C9 reste en attente.

## D-026 — Les fichiers du plan vivent dans le dépôt, Pono les lit et les vérifie (2026-12-20, spec 014)

**Contexte** : la méthode de l'auteur (feuille de route, décisions, leçons) doit suivre le projet,
lisible par tout assistant et tout agent, sans base de données de plus. Repris de la v2 (115) et de
la règle du 2026-12-10 : le plan vit dans le dépôt, chaque changement passe par une PR.

**Décision** :

1. Cinq fichiers à la racine : `brief.md`, `.pono/plan.yaml`, `DECISIONS.md`, `LEARNINGS.md`,
   `AGENTS.md` (le guide de tout agent), posés à la création.
2. `.pono/plan.yaml` version 1 a un schéma dans `@pono/contracts` : phases (id, titre, sortie) et
   specs (id, nom, état `todo`, `in_progress`, `waiting`, `done`, `abandoned`). C'est le format du
   plan de Pono lui-même.
3. Pono lit ces fichiers sur sa copie Git (`staging`, sinon `main`), quand on les demande : jamais
   sur minuterie, rien en base. Le chat les reçoit par `project_status` (phase n sur m, prochaines
   specs, trois dernières décisions) et par un nouvel outil `project_files`.
4. L'agent reçoit la méthode à chaque spec : lire les fichiers avant de coder ; dans sa PR, mettre la
   spec dans le plan, une décision par choix qui compte, une leçon par leçon utile.
5. **Un plan mal écrit ne bloque jamais** : la PR part, son texte dit « plan lisible, phase n sur m »
   ou chaque problème en une phrase (YAML illisible avec la ligne, champ manquant, état inconnu,
   identifiant deux fois).

**Pourquoi** : la personne change son plan en le demandant, comme tout le reste (une spec, une PR,
son « oui ») ; aucun outil d'écriture de plus, aucune règle qui bloque.

## D-027 — La méthode est une donnée, pas du code (2026-12-20, spec 015)

**Contexte** : le cadrage (cinq questions, phases du projet) aurait pu s'écrire en dur, type par
type. C'est l'erreur de la v2 : des règles empilées dans le code, que personne d'autre ne peut
changer. L'auteur veut aussi qu'un développeur apporte sa propre façon de travailler.

**Décision** (choisie par l'auteur le 2026-12-20, option B) :

1. Une **méthode** est un fichier YAML vérifié par un schéma (`MethodFile` version 1) : `id`,
   `label`, `when`, `questions` (cinq au plus), `phases` (le workflow), `requirements`. Les champs
   inconnus sont gardés : 017, 018 et 019 y ajouteront leurs sections.
2. Pono fournit six **méthodes de base** en fichiers (`features/methods/base/`). Aucune question ni
   phase n'est dans le code : un test le vérifie.
3. Chacun garde **ses méthodes** dans sa bibliothèque (`save_method` depuis le chat) : vérifiées
   avant d'être gardées, visibles de lui seul, un id de base refusé.
4. La méthode choisie est **copiée dans le dépôt** (`.pono/method.yaml`) avec la fiche (`brief.md`)
   et le premier plan en phases. L'agent suit ses exigences ; la changer pour un projet passe par
   une spec et une PR, contrôlée dans le texte de la PR sans bloquer.
5. **Le moteur reste du code de Pono, les scripts restent dans le projet** : Pono n'exécute jamais un
   script venu d'une méthode ; les contrôles tournent dans la CI du projet ou dans le sandbox.
6. Une méthode **ne fait qu'ajouter** : elle ne porte aucune garde de Pono (CI, secrets, « oui »
   avant staging), donc ne peut en retirer aucune.

**Pourquoi** : une donnée se vérifie avant usage, ne s'exécute pas, s'écrit depuis n'importe quel
assistant, et une seule mécanique servira au cadrage, aux specs, à la qualité et au bilan.

## D-028 — La feuille de route est une lecture du plan, jamais une seconde source (2026-12-20, spec 016)

**Contexte** : la maquette validée le 2026-12-12 (v2, 134) montre la feuille de route en quatre vues
plus le fichier. La v3 a déjà le plan dans le dépôt (D-026) et les specs dans Pono : il fallait les
montrer ensemble sans créer un second endroit où le plan vivrait.

**Décision** :

1. La feuille de route est **calculée** à chaque lecture : `.pono/plan.yaml` sur `staging` (sinon
   `main`), joint aux specs de Pono par numéro (« 016 », « 16 »). Rien n'est gardé en base.
2. Le **tableau** suit l'état vivant de Pono d'abord (une PR à relire est « À décider » même si le
   plan dit `todo`), puis ce que dit le plan. Une spec de Pono absente du plan est montrée « hors
   plan », jamais cachée.
3. Une phase est **finie** quand toutes ses specs sont faites ou abandonnées ; une phase sans spec ne
   l'est pas.
4. Trois **dates facultatives** : `milestone` (phase), `not_before` et `due` (spec), écrites
   `AAAA-MM-JJ`. Une date fausse est un problème en une phrase et n'efface pas le reste du plan.
5. L'**adresse d'agenda** (iCalendar) est créée sur demande, montrée une fois ; seul le condensé de
   son jeton est gardé. Une nouvelle adresse rend l'ancienne muette. L'agenda lit le plan quand il
   le demande : aucune tâche planifiée, aucun réveil de la base en dehors de ses demandes.
6. La console ne change pas le plan : il change par l'assistant, une spec et une PR (D-026).

**Pourquoi** : une seule source évite les écarts ; lire l'état vivant de Pono rend le tableau juste
entre deux PR ; une adresse dont seul le condensé est gardé ne fuit pas si la base fuit.

## D-029 — Une spec s'écrit avant le code, selon la méthode, et Pono ne fait que dire les écarts (2026-12-20, spec 017)

**Contexte** : le 17 décembre, la personne a demandé de voir la spec, ses critères et ses étapes
avant tout code (C1, C7). Les méthodes sont des données vérifiées (D-027) ; il fallait qu'elles disent
aussi comment écrire une spec, sans que Pono bloque (assistant d'abord).

**Décision** :

1. La méthode a une section `spec` facultative : nombre de critères et de tâches (min, max) et
   jusqu'à 12 règles d'écriture. Les six méthodes de base l'ont ; aucune règle n'est dans le code.
2. L'assistant montre la spec avec `propose_spec` (titre, critères, tâches) ; l'écran du chat porte
   « Oui » qui passe par `decide`. `request_change` lance directement seulement quand la personne a
   déjà accepté la spec dans le chat.
3. Pono compare la spec à la méthode du dépôt et dit chaque écart en une phrase ; il ne refuse
   jamais. Une méthode sans section `spec` prend celle de la méthode de base du même id, sinon rien.
4. L'agent écrit `specs/<branche>/spec.md` et `tasks.md` ; il ne coche une tâche que faite et
   vérifiée. Pono lit `tasks.md` à la livraison et dit « tâches cochées n sur m » dans la PR et dans
   la console, sans bloquer.
5. Quand la limite d'usage de l'agent arrête le travail, la spec le dit avec l'heure de reprise
   connue, au lieu de « rien poussé ».

**Pourquoi** : la personne valide ce qu'elle lit avant que du code existe ; la méthode reste une
donnée ; compter les cases cochées rend visible ce qui reste sans juger le travail à sa place.

## D-030 — La qualité vient de la méthode : skill de design, l'agent regarde, un vérificateur séparé juge, la CI rouge fait reprendre (2026-12-20, spec 018)

**Contexte** : la preuve P9 a montré qu'imposer la skill de design à l'agent fait passer la qualité
de 6,5 à 8,3 (jugé à l'aveugle) ; C3 et C5 du 17 décembre demandent une CI rouge qui fait reprendre
l'agent et un vérificateur séparé qui ne voit que les critères et les captures.

**Décision** :

1. La méthode a une section `quality` : skills à suivre, pages à regarder, vérificateur oui ou non,
   reprises de CI (0 à 3). Une section absente vient de la méthode de base du même id, puis de
   « other ». Aucune règle de qualité dans le code.
2. Les skills sont des données de `packages/skills`, avec leur licence et leur source ; à chaque
   travail elles sont écrites dans `~/.pono/skills` (lisibles par tout agent) et dans le dossier
   natif de l'agent ; la consigne dit de les lire et suivre avant tout changement visible.
3. L'agent a l'outil `look` : une page de son application, ordinateur ou téléphone, en image ; Pono
   retient les pages regardées.
4. Après une PR livrée, une **autre session** de l'agent de la personne, dans un dossier vide, sans
   outil de Pono, reçoit les critères et les captures (pages de la méthode et pages regardées) et
   rend un verdict par critère. C'est un avis : il ne bloque jamais le « oui ». Un autre modèle
   pourra venir plus tard.
5. Un webhook signé « contrôles en échec » sur la branche d'une spec à relire fait reprendre l'agent,
   au plus `ci_retries` fois, puis la spec dit « CI encore rouge ». Si le vérificateur tourne, la
   reprise attend sa fin (rappel à sa fin, aucune interrogation).

**Pourquoi** : la méthode porte la qualité, donc elle doit rester une donnée que chacun peut
régler ; un vérificateur qui ne voit pas le code juge ce que la personne verra ; un webhook évite de
réveiller quoi que ce soit pour surveiller la CI.

## D-031 — Les images du site viennent de Pono : tes photos, des photos libres, la génération ; chaque image a son crédit (2026-12-20, spec 018b)

**Contexte** : le sandbox n'a pas de réseau hors du relais et de npm, et l'agent ne génère pas
d'images : les sites d'essai n'avaient que des dessins SVG (013b, boulangerie). Validé le 19 décembre :
Pono va chercher les images à la place de l'agent, dans l'ordre tes photos, banques libres,
génération, avec un fichier de crédits dans le dépôt.

**Décision** :

1. L'agent a trois outils de Pono : `find_images` (tes photos ou la banque libre, avec des aperçus
   qu'il voit), `place_image` (l'image, réduite, écrite dans son dossier au chemin donné) et
   `generate_image`. Pono écrit une ligne dans `CREDITS.md` pour chaque image. Le sandbox ne
   télécharge toujours rien.
2. Banque libre : Openverse, sans clé ; seulement CC0, marque du domaine public et CC BY (pas de
   « partage à l'identique » ni de « pas d'usage commercial »). Pour CC BY, l'agent montre le crédit
   sur le site.
3. Génération : Cloudflare Workers AI (FLUX.1 schnell), clé centrale de Pono limitée à ce service ;
   20 images par projet et par jour ; refus en une phrase, jamais un blocage.
4. Tes photos : envoyées par la console (carte « Photos » du projet) ou par l'assistant
   (`add_photo`, adresse https publique ou fichier joint quand l'assistant le permet). Réduites à
   2000 px, métadonnées retirées (lieu compris), 24 par projet, gardées en base jusqu'à leur retrait.
   Une adresse privée ou locale est refusée, chaque redirection vérifiée.
5. La méthode choisit ses sources (`quality.images`, les trois par défaut).
6. Deux défauts trouvés par l'essai réel, corrigés : la sortie d'une commande du sandbox est coupée
   à 512 Kio (le paquet des commits revient donc en morceaux de 360 Ko, chacun vérifié) ; et un travail
   qui suivait une livraison échouée repartait de la copie de Pono et perdait les commits (ils sont
   maintenant gardés quand la branche du sandbox prolonge la copie).

**Pourquoi** : de vraies images sans que la personne cherche, des licences respectées et traçables
dans le dépôt, et un coût central borné. Les photos restent en base (petites et peu nombreuses) ;
un stockage d'objets viendra si le volume grandit.

## D-032 — Chaque spec passée sur staging a son bilan, qui propose la suivante sans jamais la valider (2026-12-20, spec 019)

**Contexte** : la boucle Plan est au cœur de la v3 (B1) : feuille de route → spec → PR → feuille de
route réajustée. Jusqu'ici, le réajustement dépendait de la personne. Une boucle ne fait que créer une
spec dans le même tuyau ; elle ne valide jamais (B3).

**Décision** :

1. Quand une spec passe sur `staging` (le « oui » de la personne, ou une PR fusionnée ailleurs), Pono
   lance un **bilan** : une session séparée de l'agent de la personne, dans un dossier vide, sans
   outil. Elle reçoit la spec, ses critères, l'avis du vérificateur et les fichiers du plan lus sur
   `staging` (brief, plan, méthode, décisions, leçons). Elle ne peut rien changer.
2. Le bilan répond aux points de la méthode (`review.points`) : ce qui a tenu, ce que le plan doit
   changer, la leçon, la spec suivante. Il est gardé avec la spec ; le journal n'en garde que des
   nombres. Illisible : c'est dit, rien n'est proposé.
3. Avec `review.next: propose` (défaut), la spec suivante est **proposée** (source « bilan ») : elle
   porte dans sa demande les changements du plan et les leçons à écrire, et attend le « oui ». Avec
   `signal`, le bilan seul. « Coder sans attendre » viendra avec les plages de travail (B5).
4. Le plan, les décisions et les leçons changent donc par la spec suivante, quand la personne dit oui :
   le dépôt ne change jamais sans PR.

**Pourquoi** : la personne garde la main sur chaque changement, mais n'a plus à penser seule à la
suite ; ce que le projet apprend s'écrit dans le dépôt, là où l'agent le relit.

## D-033 — La page du projet commence par « Maintenant » : la capture, l'avis, la décision, le fil (2026-12-20, spec 020)

**Contexte** : validé le 16 décembre : « page du projet : aperçu en direct, fil des étapes et
captures, bouton oui ». Jusqu'ici, il fallait la page du travail pour voir et la page de la spec pour
décider.

**Décision** :

1. Une carte « Maintenant » en tête de la page du projet, seulement quand une spec attend la
   personne ou se construit. Le reste de la page est gardé tel quel.
2. Ordre : la dernière capture en grand (vignettes des précédentes), l'avis du vérificateur, les
   décisions (« Oui, sur staging », « Valider », « Renvoyer à l'agent »), puis le fil compact en
   direct (mots et commandes de l'agent, quatre lignes).
3. L'aperçu s'ouvre dans un onglet, jamais en cadre (constat de 013b).
4. Le vérificateur capture aussi les pages HTML que la PR ajoute ou change.

**Pourquoi** : « où on en est, et qu'est-ce que je dois faire ? » trouve sa réponse en une page, sur
téléphone comme sur ordinateur, avec les mêmes décisions que dans le chat.

## D-034 — Les secrets de l'application : scellés, demandés, jamais relus (2026-12-20, spec 021)

**Contexte** : validé avant la v3 : un seul « secrets du projet » au lieu des clés et variables de
la v2 ; variables écrites entre guillemets et vérifiées (T3) ; aucune variable de production dans le
sandbox (P4.4). À l'essai de la 020, l'agent avait besoin d'une clé d'e-mails sans pouvoir la
demander.

**Décision** :

1. Un secret = un nom, une portée (développement ou production), un service facultatif et une
   valeur scellée (AES-256-GCM, contexte lié au projet, au nom et à la portée). Aucune route, aucun
   outil, aucun journal ne rend la valeur : on la remplace ou on la retire.
2. Les secrets de développement vont dans le sandbox (`~/pono/app.env`, guillemets simples,
   longueurs vérifiées sur place) et dans l'environnement de l'agent ; leurs services entrent dans
   la liste réseau. La production n'y entre jamais.
3. L'agent demande avec `request_secret`, l'assistant avec `project_secrets` (un seul outil :
   lister ou demander) ; la valeur se colle dans la console, jamais dans le chat.
4. Toute valeur du projet, des deux portées, bloque une poussée qui la contient.
5. L'aperçu : un démarrage à la fois, les anciens et le détenteur du port arrêtés (un orphelin
   cachait `npm start` depuis la 010).

**Pourquoi** : la personne donne une clé une fois, à un seul endroit sûr, et l'application s'en sert
tout de suite ; l'agent n'a pas à inventer un contournement, et rien ne fuit dans le dépôt.

## D-035 — Importer un dépôt existant : on ajoute, on ne réécrit rien (2026-12-20, spec 022)

**Contexte** : validé avant la v3 : « importer un dépôt existant, garder tes projets existants » (la
v2 avait `adopt_project`) ; D-025 : la CI d'un projet existant vient avec l'import. Jusqu'ici, Pono
ne savait que créer un dépôt neuf.

**Décision** :

1. On importe un dépôt dont la personne est administratrice et qui n'est pas déjà dans Pono ; la
   console et le chat listent ceux-là. Un dépôt introuvable, sans droit, vide ou déjà présent est
   refusé avant toute création, avec un message précis.
2. Rien n'est effacé ni réécrit : `main` est créée depuis la branche par défaut si elle manque (les
   autres branches ne bougent pas), `staging` depuis `main`, et seuls les fichiers de Pono qui
   manquent sont ajoutés, en un commit sur `staging` (jamais sur `main`, la production).
3. La CI du dépôt est gardée s'il a déjà un workflow ; sinon les contrôles de Pono sont posés sur
   `staging`.
4. Ce qui change (protection de `main` et `staging`, deux bases) est dit avant le bouton.
5. Le projet garde son origine (`imported`) : la 022b n'effacera jamais un dépôt importé sans que
   la personne le demande.
6. Dans le chat, pas de nouvel outil : `list_projects` (importable) et `start_project` (repository).

**Pourquoi** : la personne amène une application qui tourne déjà sans craindre pour son code, et
Pono y travaille ensuite comme sur un projet créé par lui.

## D-036 — Effacer un projet : sur le nom écrit, le dépôt seulement sur demande (2026-12-20, spec 022b)

**Contexte** : rien n'effaçait un projet ; le nettoyage des essais E8 s'est fait à la main chez
GitHub, Neon et l'hébergeur du sandbox. D-035 : un dépôt importé n'est jamais effacé sans demande.

**Décision** :

1. On efface depuis la console (carte en bas de la page du projet) ou le chat (`delete_project`),
   seulement quand la personne écrit le nom du projet.
2. Partent : les bases de production et de staging (avec celles des branches), toutes les instances
   du sandbox, le miroir, et les lignes du projet. Le dépôt reste, créé ou importé, sauf si la
   personne coche la case ou le demande dans le chat.
3. Un agent qui travaille bloque l'effacement (`work_running`) : la personne l'arrête d'abord.
4. Ordre sûr : sandbox et miroir, bases, dépôt, puis les lignes. Chaque hébergeur accepte « déjà
   parti » ; un échec laisse le projet en place et la même demande finit le travail.
5. Le journal garde `project.deleted` (origine, dépôt, effacé ou non). La dépense du mois d'un
   sandbox effacé reste dans le total, montrée à part (D-023).

**Pourquoi** : sortir de Pono ou nettoyer un essai se fait en une fois, sans rien oublier qui coûte,
et sans pouvoir perdre son code par erreur.

## D-037 — Le starter de Pono et les fonctionnalités prêtes (2026-12-20, spec 023)

**Contexte** : validé le 10/12 : une forme d'app, TanStack Start, fonctionnalités prêtes copiées dans
le projet. Jusqu'ici un projet partait d'un dépôt sans code et l'agent inventait sa pile, sans
anglais ni pages légales. Les starters de la v2 servent encore la v2.

**Décision** :

1. Le starter vit dans Pono (`packages/starters`) et la CI de Pono l'installe, le teste, le type et
   le construit avec toutes les fonctionnalités prêtes à chaque PR.
2. Un projet créé part de l'« Application Pono » par défaut, ou d'un dépôt vide sur demande ; un
   dépôt importé n'en reçoit jamais.
3. Français et anglais par un petit module typé (pas d'outil qui télécharge hors du registre npm,
   le sandbox ne le joint pas) ; choix visible en haut, gardé par cookie.
4. Les pages légales sont construites seulement à partir des faits de `src/site.ts` : une page sans
   ses faits n'existe pas, jamais de texte inventé.
5. Les fonctionnalités prêtes (`contact`, `emails`) sont des dossiers copiés par l'agent depuis
   `~/.pono/features/` ; leurs clés passent par les secrets (D-034) ; sans clé, rien n'est annoncé
   comme envoyé.
6. Connexion et paiement : spec 023b.

**Pourquoi** : chaque application commence au niveau exigé (langues, pages légales, formulaires
honnêtes) au lieu de le reconstruire, et ce départ est prouvé à chaque changement.

## D-038 — Comptes et paiement prêts dans le starter (2026-12-20, spec 023b)

**Contexte** : D-037 renvoyait la connexion et le paiement à la 023b. REGLES §5 exige pour tout
compte : mot de passe oublié, conditions acceptées et datées, mot de passe saisi deux fois, bouton
afficher / masquer. Les règles de paiement Moneroo de la v2 (revérifier, enregistrer une fois) sont
déjà validées. Seules des clés Moneroo de test existent pour un vrai essai.

**Décision** :

1. Trois fonctionnalités prêtes de plus : `database` (pool ouvert au premier besoin, migrations une
   fois, rien au démarrage ni en boucle), `accounts` (REGLES §5 en entier ; scrypt ; session = jeton
   dont seule l'empreinte est gardée ; inscription fermée tant que conditions et confidentialité ne
   sont pas publiées) et `payments` (Moneroo : la page de retour et le webhook signé passent par la
   même confirmation, revérifiée chez Moneroo, enregistrée une seule fois).
2. Pas de fournisseur de paiement non essayé : Stripe n'est pas proposé tant qu'aucune clé n'a servi
   à un essai réel.
3. `pg` fait partie du starter (son verrou aussi) : `npm ci` marche avec ou sans ces fonctionnalités.
4. La CI écrite pour chaque projet a un Postgres et `TEST_DATABASE_URL` : les tests qui touchent la
   base y tournent ; sans cette variable, ils sont sautés.
5. Un `domain.ts` ne charge aucun module Node (les écrans l'importent) ; le port de l'aperçu est lu
   par `vite.config.ts` (même `npm start` partout).
6. Le sandbox ferme le port Postgres : une adresse Neon passe par le pilote Neon sur WebSocket (443),
   toute autre par `pg`. Derrière le pooler de Neon, aucun `SET` de session : les tests posent leur
   schéma par `SET LOCAL` dans chaque transaction.

**Pourquoi** : une application qui a des comptes ou vend part du niveau exigé, prouvé sur une vraie
base avec de vraies clés, au lieu de le réécrire à chaque projet.

## D-039 — Banc de qualité des skills (2026-12-20, spec 024)

**Contexte** : les skills installées dans le sandbox (Impeccable, frontend-design) changent la
qualité de ce que l'agent construit. Sans mesure, une modification de skill peut dégrader les
applications sans que personne le voie.

**Décision** :

1. Trois applications de référence, en données YAML vérifiées (`features/bench/references`) :
   une vitrine, un site à comptes, un tableau de suivi. Chacune a sa demande, ses critères et ses
   pages.
2. Un passage = une spec par référence, lancée dans le projet de banc `bench-<id>` de
   l'administrateur (starter application), toujours avec le même agent (`PONO_BENCH_AGENT`,
   Codex par défaut).
3. Le vérificateur photographie les pages ; un juge séparé, sans outils, note design, clarté,
   fidélité et téléphone de 0 à 10, à côté du dernier passage jugé, sous des lettres A/B tirées au
   sort. Pono remet les lettres à leur place.
4. « En baisse » : la nouvelle version perd un point ou plus, ou le juge préfère l'ancienne. Seules
   les captures du dernier passage jugé sont gardées. La spec de banc est abandonnée après
   jugement : chaque passage repart du starter.
5. Empreinte SHA-256 des fichiers des skills. Avec `PONO_BENCH=auto`, un serveur qui démarre sur
   une empreinte jamais passée lance un passage, une fois ; jamais de minuterie. Sinon, le bouton
   « Lancer le banc » de l'Administration.

**Pourquoi** : une régression de qualité se voit en chiffres et en captures, à l'aveugle, avant
qu'un vrai projet la subisse.

## D-040 — L'agent se choisit aussi dans le chat (2026-12-21, spec 024b)

**Contexte** : la console laisse choisir l'agent d'une spec, pas le chat ; dans l'essai J2, une spec
voulue avec Codex est partie chez Claude, à sa limite d'usage.

**Décision** : `propose_spec` et `request_change` prennent `agent` quand la personne en nomme un ;
sinon le premier agent connecté. La ligne d'une spec dans le chat dit son agent.

**Pourquoi** : assistant d'abord : ce que la console permet, le chat le permet aussi.

## D-041 — Le vérificateur voit des parcours joués (2026-12-21, spec 024c)

**Contexte** : dans l'essai J2, presque tous les critères d'essai-j2 restaient « incertains » : le
vérificateur ne voyait que des pages immobiles, jamais une inscription faite ni un refus. Et le
bilan d'une spec fusionnée n'avait pas lieu quand le sandbox s'était endormi.

**Décision** :

1. Pour les critères qui demandent des actions, l'agent écrit `specs/<branche>/journeys.yaml` :
   quatre parcours au plus, étapes `goto`, `fill`/`with`, `click`, `check`, `see`, `shot`, les champs
   et boutons trouvés par les mots qu'une personne lit.
2. Pono les joue sur l'aperçu dans le vrai navigateur ; une capture après chaque clic, chaque `shot`
   et à la fin, douze au plus ; une étape qui échoue arrête son parcours avec une capture qui le dit.
3. Un fichier faux est noté au journal et ne bloque rien : les pages seules sont jugées.
4. Le vérificateur, le juge et le bilan réveillent le sandbox comme un travail, au lieu d'abandonner
   en silence.

**Pourquoi** : un avis sur « l'inscription marche » doit venir d'une inscription faite.

## D-042 — Pono libère lui-même la base d'une branche qu'il ferme (2026-12-21, spec 024d)

**Contexte** : dans l'essai J2, la dixième spec n'a pas démarré : les neuf specs fusionnées
gardaient leur base, parce que seule l'annonce de l'hébergeur de code la libérait, et cette annonce
n'était pas réglée. La spec est ensuite restée arrêtée sans que rien ne la relance.

**Décision** :

1. Quand Pono fusionne une PR ou abandonne une spec, il libère la base de la branche aussitôt,
   avant la spec suivante ; un échec de l'hébergeur de base ne défait pas la décision.
2. L'annonce de l'hébergeur de code reste le chemin des PR fermées hors de Pono.
3. Au démarrage, une file arrêtée par un départ manqué repart une fois ; jamais de minuteur.

**Pourquoi** : Pono ne doit pas dépendre d'un réglage externe pour ce qu'il sait déjà, et une
personne ne doit jamais rester bloquée sur une erreur qu'elle ne peut pas corriger.

## D-043 — Le vérificateur voit la page d'avant ; un parcours par critère (2026-12-21, spec 024e)

**Contexte** : l'essai J2 (rapport P1) : des critères restés « incertains » faute de parcours (4 au
plus), une régression d'espacement passée la CI, le vérificateur et le bilan, un bilan qui proposait
des pages « à renseigner ».

**Décision** :

1. Huit parcours au plus, un par critère qui demande des actions ; 24 captures de parcours.
2. Les captures de pages du vérificateur sont gardées par projet, page et appareil ; à la fusion
   elles deviennent la page « telle qu'elle est sur staging » (la plus ancienne part), à l'abandon
   elles partent. Le vérificateur suivant voit chaque page « avant cette spec » juste avant la
   nouvelle ; une page dégradée sans qu'un critère le demande fait échouer le critère le plus proche
   (« Regression: … »). Un avis, jamais un blocage : la personne décide.
3. Le bilan n'écrit que des faits : aucun « à compléter », « à renseigner », « TBD ».
4. Sans agent nommé, un agent en attente de limite passe en dernier.

**Pourquoi** : la qualité « tenue de la première à la dernière spec » ne se juge qu'en comparant.

## D-044 — « À décider » : un écran, un e-mail par attente (2026-12-21, spec 027)

**Contexte** : pendant l'essai J2, les attentes (spec à valider, PR à relire, agent arrêté, clé
demandée) n'étaient visibles qu'en ouvrant chaque projet ou en demandant à l'assistant.

**Décision** :

1. L'accueil de la console devient « À décider » : tout ce qui attend la parole de la personne,
   tous projets confondus, la plus ancienne attente d'abord ; chaque ligne mène à l'endroit où
   décider. La liste est calculée depuis les specs et les demandes de clé ; rien n'est copié.
2. Un e-mail par attente que Pono crée (spec proposée par le bilan, livraison après le verdict,
   travail arrêté sans livraison, clé demandée par l'agent), une seule fois, en français puis en
   anglais. Rien pour ce que la personne vient de demander elle-même.
3. Activé par défaut, coupé d'un clic sur l'accueil ; sans adresse e-mail ou sans service d'envoi,
   rien ne part et rien ne casse.
4. Une vérification en cours n'est pas une attente. (Corrigé par 027b, D-047 : la limite d'un agent
   en est une, car rien ne le relance avant 037.)

**Pourquoi** : l'assistant d'abord, mais la personne ne doit pas avoir à demander pour savoir
qu'on l'attend ; un e-mail par attente, jamais de rappel répété.

## D-045 — Les droits exercés soi-même ; journal de 12 mois (2026-12-21, spec 031)

**Contexte** : la confidentialité promettait la copie et la suppression du compte par e-mail ; rien
ne le permettait dans le produit. Le journal n'avait aucune durée.

**Décision** :

1. Page « Compte » et outils du chat `my_data` et `delete_account`. La copie est un JSON des
   tables listées comme une donnée ; une table avec `account_id` est copiée ou écartée avec sa
   raison, un test lit le vrai schéma. Jamais une colonne scellée ni une image (sa taille seule).
2. Le lien du chat s'ouvre une fois, dans les 10 minutes ; seule son empreinte est gardée.
3. Supprimer le compte : sur l'identifiant écrit, refusé si un agent travaille ; chaque projet
   effacé comme en 022b (dépôts gardés sauf demande), puis le compte, ses lignes et son journal.
4. Le journal reste en ajout seul (D-011 précisée) : jamais modifié ; seul Pono, en portée système,
   efface les lignes de plus de 12 mois ou celles d'un compte supprimé, et la base le vérifie. La
   purge suit une requête de l'API, au plus une fois par jour : jamais de minuterie.
5. Sauvegardes : on dit le vrai (6 heures d'historique des bases de projet chez l'hébergeur, offre
   actuelle). La restauration relève de 026, la copie d'une base de 030.

**Pourquoi** : un droit qu'on ne peut exercer qu'en écrivant n'est pas tenu ; un journal sans fin
garde des données sans raison.

## D-046 — Migration de la v2 : un plan lu, un import par la route (2026-12-21, spec 033)

**Contexte** : la v2 de production compte une personne (l'auteur) et huit projets, dont la moitié
d'essais ; agents, clés et variables y sont scellés avec la clé de la v2.

**Décision** :

1. `migrate-v2` lit la v2 dans une transaction en lecture seule et écrit le plan : compte présent
   ou à créer par une première connexion ; projet déjà dans la v3, à importer, ou en attente du
   compte ; hébergement de la v2 à reprendre après 025.
2. `--apply --only=` importe les dépôts choisis par la route d'import de la v3 (022), avec une
   session de 10 minutes effacée après. Lancé seulement à la bascule (034), sur l'OK de l'auteur.
3. Rien de scellé ne passe d'une version à l'autre : la personne redonne ses agents et ses clés.
   Le journal et les mesures de la v2 restent avec elle.

**Pourquoi** : avec si peu de données, un gros script coûterait plus qu'il n'apporte ; l'import
existant fait l'essentiel, et la v3 ne doit jamais lire la clé de la v2.

## D-047 — Un agent à sa limite attend la personne (2026-12-22, spec 027b)

**Contexte** : D-044 disait que Pono reprend seul après une limite. C'est faux : la reprise est la
spec 037. Une spec d'essai-j2 est restée arrêtée vingt heures sans apparaître dans « À décider ».

**Décision** : une spec en cours dont le dernier travail attend la limite est listée « Limite
atteinte », avec la date à partir de laquelle la relancer, et envoie un e-mail à l'arrêt. Pas de
rappel à la levée : pas de minuterie. 037 reverra ce point quand Pono relancera lui-même.

**Pourquoi** : une attente cachée est pire qu'un e-mail de trop.

## D-048 — À la limite d'un agent : bascule, sinon reprise à l'heure pile (2026-12-22, spec 037)

**Contexte** : D-004 et B6 demandaient « file d'attente puis bascule d'assistant ». Rien ne le
faisait (D-047). En plus, le travail non enregistré était perdu à la relance, et un travail coupé
mais déjà poussé passait « à relire ».

**Décision** :

1. Un autre agent relié et libre continue aussitôt, sur la même branche, avec la spec entière.
2. Sinon la spec garde son heure de reprise : l'heure pile qui suit la première limite levée.
3. Une seule minuterie en mémoire, réglée sur la plus proche, relue une fois au démarrage. Aucune
   interrogation répétée : sans spec limitée, la base dort.
4. Cinq reprises automatiques au plus entre deux paroles de la personne ou deux livraisons ; ensuite,
   ou sans date connue, la spec revient dans « À décider ».
5. Les fichiers non enregistrés sont gardés dans un commit de Pono, retiré s'il est refusé.
6. Un travail coupé n'est jamais « à relire ».
7. Le bilan reçoit les commentaires de décision de la personne et ne propose jamais de les défaire.

**Pourquoi** : relier deux agents, c'est accepter que Pono se serve des deux ; la bascule est écrite
sur la page Agents et dans la confidentialité. L'heure pile coûte au plus une heure d'attente et
regroupe les réveils de la base (REGLES §2). Remplace D-047 pour les limites dont la date est connue.

## D-049 — L'autonomie se règle par projet, dans Pono (2026-12-22, spec 035)

**Contexte** : D-004, B4 à B6 et le schéma 7 demandaient un niveau par boucle, des plages de travail
autonome, un budget, et l'accord de la personne avant de passer à son autre agent. 037 basculait sans
demander.

**Décision** :

1. Réglages par projet, gardés dans Pono et changés par la personne seule (console ou chat). L'agent
   de code n'a pas cet outil et rien dans le dépôt ne peut élargir l'autonomie ; `review.next: signal`
   dans la méthode peut la resserrer.
2. Boucle Plan : faire le bilan, proposer la spec suivante (par défaut), ou la construire. Aucun
   niveau ne fusionne : la spec construite attend toujours le « oui ».
3. « Construire » demande une plage : jours, début et fin à l'heure pile, dans le fuseau de la
   personne. Aucune plage n'est proposée ni nommée. Sans plage, rien ne part seul et l'écran le dit.
4. Le budget compte les minutes de travail lancées par Pono sur sept jours glissants, jusqu'à la
   première parole de la personne sur la spec. Atteint : la spec attend, avec la raison.
5. Ce que la personne lance part aussitôt, hors plage et hors budget.
6. Un travail commencé dans une plage va jusqu'au bout : le couper perdrait plus qu'il n'épargne.
7. L'autre agent à la limite est autorisé par défaut (comme 037) et se refuse par projet. Précise
   D-048, point 1.
8. Les boucles qui n'existent pas encore (Production, routines) n'ont pas de réglage à l'écran.

**Pourquoi** : l'autonomie est un choix de la personne, visible et réversible. La minuterie de 037
suffit : aucune interrogation répétée.

## D-050 — La routine est à l'assistant, le résumé à Pono (2026-12-22, spec 036)

**Contexte** : B5 et le schéma 0 demandent que le plan avance dans les plages, « déclenché par les
routines de son assistant », et un résumé au moment choisi avec les captures. Quand un bilan ne
proposait rien, personne ne choisissait la spec suivante.

**Décision** :

1. La routine est une tâche programmée de l'assistant de la personne. Pono donne le texte à coller
   et, à chaque passage, ce qui est possible projet par projet (outil `routine`). Il ne conseille
   aucune heure et ne crée pas la tâche à sa place.
2. Elle prépare une seule spec à la fois : la première à faire du plan, après son jour `not_before`.
   Pono refuse une deuxième tant qu'une spec attend ou se construit.
3. Cette spec suit les règles de D-049. Elle est notée « préparée par la routine », jamais comme une
   parole de la personne.
4. Pono ne peut pas reconnaître une tâche programmée d'un chat : les deux ont le même accès.
   L'interdiction de dire « oui » pendant une routine est une consigne, pas un verrou. Ce qui limite
   vraiment : une spec à la fois, le niveau, les plages et le budget.
5. Le résumé est par compte, éteint tant que la personne n'a pas choisi ses jours et son heure pile.
   Un e-mail au plus par moment ; rien de nouveau, rien d'envoyé. Le chat le donne à la demande.
6. Une seule minuterie pour les limites, les plages et les résumés.

**Pourquoi** : écrire une bonne spec demande un assistant qui lit le projet ; la personne en a déjà
un, avec son abonnement. Le résumé, lui, doit arriver même quand aucun chat n'est ouvert.

## D-051 — Plusieurs specs ouvertes, un seul agent à la fois (2026-12-22, spec 038)

**Contexte** : C8 gardait pour P3 « un dossier de travail ou un sandbox par spec ». La file s'arrêtait
dès qu'une spec était à relire : une plage de travail autonome n'en livrait qu'une, alors que J4 en
demande plusieurs.

**Décision** :

1. Une spec indépendante se construit pendant que d'autres attendent d'être relues. L'agent les prend
   l'une après l'autre ; deux agents au même instant ne sont pas faits.
2. L'indépendance se déclare (assistant, routine ou personne). Sans rien, une spec attend les autres.
3. Quand l'agent se libère : demandes de la personne, CI rouge, vérification, bilan, puis prochaine
   spec. Aucune parole de la personne n'est refusée parce que l'agent est occupé.
4. Un conflit au « oui » est donné à l'agent, qui intègre staging dans la branche. Le code change, donc
   la personne relit et dit « oui » de nouveau.
5. Pono et la routine s'arrêtent à trois specs à relire ; la personne n'a pas de limite.
6. L'aperçu et la vérification remettent la branche de la spec demandée dans le dossier de travail.
7. Dans un projet, un seul départ à la fois (travail, vérification, bilan, aperçu).

**Pourquoi** : ce qui bloquait était l'attente de la relecture, pas la vitesse de l'agent. Deux agents
useraient le même abonnement deux fois plus vite et demanderaient un second sandbox, un second pont et
un second port par projet. À reprendre si un vrai usage montre que l'agent est devenu la limite. Précise
D-009 (point 8) et D-050 (point 2).

## D-052 — Un parcours guidé : une décision à la fois, tout sur la largeur (2026-12-22, spec 038b)

**Contexte** : chaque page était une colonne de 620 px qui empilait ses cartes, jusqu'à 7983 px de haut.
La personne cherchait quoi faire. Maquette validée le 22 décembre 2026.

**Décision** :

1. Toute page tient dans la largeur, avec ses onglets sous le titre. L'onglet et sa vue sont dans
   l'adresse. Les anciennes adresses mènent au bon onglet.
2. Une décision se prend sur la page de sa spec, à côté de l'application. Après une réponse prise,
   Pono propose la suivante : le même projet, puis ce qui bloque, puis la plus ancienne.
3. Un critère en échec met « Changer… » devant. « Oui » reste possible : Pono conseille.
4. « Changer » sur une spec proposée vaut accord avec une remarque : la remarque rejoint la demande.
5. La personne lit « En test ». Les branches, les PR et la CI sont dans « Détails ».

**Conséquences** : un nouvel écran arrive comme un onglet, jamais comme une carte de plus. Un onglet
n'apparaît que le jour où il sert.

## D-053 — Un avis du vérificateur vient avec ses images (2026-12-22, spec 038c)

**Contexte** : le vérificateur juge sur des images que Pono jetait ensuite. La personne lisait
« Échoué » sans voir où.

**Décision** :

1. Le vérificateur cite, par leur numéro, les images qui montrent chaque verdict, quatre au plus.
2. Pono garde seulement ces images, pour la dernière vérification de la spec, dans leur propre table.
   Elles ne deviennent ni l'image du projet, ni une capture de l'agent.
3. Un critère échoué ouvre son image. Un critère sans image le dit : la personne regarde elle-même.
4. Ce que montre une image est une donnée (page, appareil, avant, parcours, étape), écrite dans la
   langue de la personne.
5. Le chat reçoit l'image de ce qui échoue, dans tous les assistants.

**Conséquences** : le poids reste borné (quelques images par spec). Précise D-041 et D-043.

## D-054 — Chacun relie ses outils et choisit par projet (2026-12-22, spec 038d)

**Contexte** : l'un met en ligne chez Netlify, l'autre sur son propre Coolify. Écrire un hébergeur dans
Pono exclurait l'autre.

**Décision** :

1. Pono connaît des catégories (hébergement, base de données, e-mails). Un outil est un adaptateur.
2. Une clé est essayée chez l'outil avant d'être gardée, puis scellée. Aucune réponse ne la rend.
3. L'adresse d'un outil auto-hébergé est en `https` et publique, contrôlée à la connexion même. Aucune
   redirection n'est suivie : la clé partirait avec.
4. La base se choisit à la création du projet et ne change plus.
5. Pour les e-mails, l'application reçoit une clé qui ne sait qu'envoyer, propre au projet. La clé du
   compte reste chez Pono.
6. Un compte utilisé par un projet ne se retire pas ; sa clé se remplace si elle atteint les mêmes lieux.

**Conséquences** : 025 publie sur le compte choisi. Le MCP d'un outil pour l'agent est la spec 038f. Précise
D-015 et D-034.

## D-055 — Les skills sont des données que la personne choisit par projet (2026-12-22, spec 038e)

**Contexte** : Pono n'avait que deux skills, choisies par la méthode dans un fichier que la personne ne
voyait pas. Elle ne pouvait pas en apporter une.

**Décision** :

1. Une skill est un dossier de texte avec `SKILL.md`. Celles de Pono portent leur nom et leur phrase en
   deux langues et leur famille.
2. La méthode propose, la personne active ou coupe. Pono ne garde que sa parole, pas une copie de la
   liste : une méthode qui change continue de proposer.
3. « Pas de secrets » et « Migrations sûres » sont toujours actives. Une skill ajoutée ne prend pas le nom
   d'une skill de Pono et ne lève aucune règle : secrets, branches et permissions sont tenus hors du texte.
4. Lire puis ajouter, en deux gestes. Rien n'est gardé avant le second. 60 fichiers texte et 600 Ko au plus.
5. Avant chaque travail, les skills du travail précédent sont retirées du sandbox, puis les actives écrites.
6. Un projet existant garde la liste de sa propre méthode : les skills nouvelles s'y activent à la main.

**Conséquences** : complète la spec 018. Le partage entre comptes et la mise à jour depuis la source ne
sont pas faits.

## D-056 — L'agent lit les outils reliés par une liste choisie, jamais par le MCP entier (2026-12-22, spec 038f)

**Contexte** : Neon, Netlify, Resend et Coolify ont un MCP officiel qui accepte la clé reliée. Cette clé
ouvre tout le compte, et des gestes « en lecture » rendent des mots de passe ou les e-mails d'autres projets.

**Décision** :

1. Chaque adaptateur nomme les gestes offerts à l'agent, avec les mots de Pono. Le reste n'existe pas pour lui.
2. Le projet et ses lieux sont imposés par Pono. L'agent ne peut pas les nommer.
3. Lecture seulement. Écrire passe par les migrations du dépôt, publier par 025.
4. L'appel part de Pono, sans redirection. La clé n'entre pas dans le sandbox et est retirée des réponses.
5. Ouvert par défaut, dit à l'écran, coupable par projet et par outil, avec effet à l'appel suivant.
6. Un geste qui échoue sur un compte normal n'est pas offert.

**Conséquences** : 025 ajoute les déploiements et les journaux du site du projet, Coolify compris. Complète
D-054.

## D-057 — La version de test vit chez l'hébergeur de la personne et suit chaque spec acceptée (2026-12-23, spec 025)

**Contexte** : la personne accepte une spec sur un aperçu qui s'éteint. Elle n'a nulle part où essayer
l'application entière, ni la montrer avant l'ouverture.

**Décision** :

1. Le premier « Publier » est un geste. Ensuite, chaque spec acceptée met la version de test à jour.
2. L'hébergeur construit depuis le dépôt, avec une clé qui ne lit que ce dépôt. Pono n'exécute pas ce code.
3. La base de staging et les secrets de développement y vont. Ceux de production, jamais.
4. « En ligne » veut dire que Pono a ouvert la page et qu'elle répond. L'hébergeur seul ne suffit pas.
5. Un webhook ne dit rien par lui-même : il fait relire l'état. Regarder l'écran le fait relire aussi.
   Aucune requête à la base pendant l'attente.
6. Un échec garde l'ancienne version servie et propose une spec de correction, une seule fois.
7. Une spec dont l'agent n'est plus relié passe à un agent relié, au départ comme à la reprise.

**Conséquences** : 026 ajoute la production sur le même port `SiteHost`. Un nouvel hébergeur est un
adaptateur. Complète D-034 et D-054.

## D-058 — On met en ligne sur un « oui », et l'on revient en deux gestes séparés (2026-12-23, spec 026)

**Contexte** : la version de test montre ce qui est accepté. Les clients doivent le voir, et la personne doit
pouvoir revenir en arrière sans perdre de données par surprise.

**Décision** :

1. Seule la personne met en ligne, dans la console ou le chat. Ni l'autonomie, ni un bilan, ni l'agent.
2. Quatre contrôles, les mêmes pour toute méthode. La version de test et les contrôles du code bloquent ; les
   clés manquantes et les migrations destructrices préviennent, et la personne peut passer outre.
3. Pono copie la base, puis fusionne le commit exact qu'elle a vu, puis construit. Sans copie, rien ne part.
4. Revenir ressert la construction d'avant et ne touche pas aux données.
5. Remettre la base est un second geste, dans la console seulement, sur le nom du projet écrit. Il efface ce
   qui a été écrit depuis la copie.
6. Tout se compare à ce que les visiteurs voient, pas à `main` : après un retour, les deux diffèrent.
7. L'accord de traitement des données est public et montré avant de mettre en ligne.

**Conséquence** : on revient à une seule version, celle d'avant ; l'offre actuelle de la base garde un seul
instantané.

## D-059 — L'application dit elle-même ce qui casse, et Pono propose la correction (2026-12-23, spec 028)

**Contexte** : D-004 prévoit une boucle Production. Relier un outil d'erreurs aurait demandé un compte de plus à
chaque personne avant d'avoir la moindre nouvelle.

**Décision** :

1. L'application de départ porte la fonction prête « errors ». Un projet plus ancien la reçoit par une spec.
2. Trois signaux : une erreur, un site qui ne répond pas, des contrôles rouges sur `staging` ou `main`.
3. Même message et même page = un seul signal. Une spec de correction par signal, trois ouvertes au plus.
4. Un niveau à part dans Réglages : prévenir, proposer (défaut), construire dans une plage. Un site qui ne répond
   pas prévient toujours et n'écrit rien seul : la cause est souvent chez l'hébergeur.
5. Refuser une correction, c'est ignorer le problème. La personne peut changer d'avis.
6. Réparé veut dire « en ligne », pas « accepté ». Un retour en arrière rouvre la correction.
7. Le jeton est une valeur scellée, vérifiée sans lire la base. Les répétitions sont comptées en mémoire.
8. Le texte d'une erreur est une donnée citée, jamais une consigne.

**Conséquence** : Sentry et GlitchTip (028b) sont un second regard, pas une condition.

## D-060 — L'application envoie elle-même ses erreurs à l'outil de la personne (2026-12-23, spec 028b)

**Contexte** : certaines personnes suivent déjà leurs erreurs dans Sentry ou GlitchTip. Pono pouvait relayer ce
qu'il reçoit, ou donner à l'application de quoi écrire directement à l'outil.

**Décision** :

1. « Suivi des erreurs » est une catégorie d'outil, facultative. GlitchTip et Sentry partagent un adaptateur.
2. L'application écrit directement à l'outil : il reste utile si Pono ne répond pas, ou si la personne quitte Pono.
3. Pono crée le projet chez l'outil, ou reprend celui du même nom, et donne `ERRORS_DSN` à la production seulement.
4. Arrêter n'efface rien chez l'outil : l'historique est à la personne. Le droit de supprimer n'est pas demandé.
5. L'agent ne lit pas l'outil : la spec de correction contient déjà l'erreur.
6. Une clé de production donnée, changée ou retirée compte comme une nouveauté à mettre en ligne.

**Conséquence** : un choix d'outil prend effet à la mise en ligne suivante, toujours possible même sans autre
changement.

## D-061 — Le domaine est mis en service par Pono, une fois le DNS juste (2026-12-23, spec 029)

**Contexte** : relier un domaine demande d'habitude de comprendre le DNS, de revenir vérifier, et de toucher au site
au bon moment. L'hébergeur essayé n'accepte que trois changements de domaine par heure pour tout le compte.

**Décision** :

1. La personne écrit son adresse et recopie un ou deux enregistrements. Pono fait le reste.
2. Pono lit le DNS chez les serveurs du domaine, et ne touche à l'hébergeur que lorsque tout est juste.
3. Il regarde au clic, puis à l'heure pile pendant sept jours, seulement pour les domaines qui attendent.
4. Un certificat demandé n'est pas un certificat délivré : Pono redemande jusqu'à le voir, puis remet la même
   version en ligne avec sa nouvelle adresse. Ni le code ni la base ne bougent ; ce n'est pas une version où revenir.
5. Le domaine entier et son « www » vont ensemble. L'adresse de l'hébergeur répond toujours.
6. Pono ne demande ni l'accès à celui qui gère le domaine, ni de changer les serveurs de noms : les e-mails restent.
7. Retirer le domaine rappelle quels enregistrements enlever, pour que personne d'autre ne s'en serve.

**Conséquence** : un domaine par projet, sur la version en ligne. Après un retour en arrière, il attend la mise en
ligne suivante.

## D-062 — Quitter Pono ne supprime rien (2026-12-24, spec 030)

**Contexte** : le code, le site et le domaine étaient déjà à la personne. Ses bases étaient sur le compte de Pono, et la
seule façon de partir était d'effacer le projet, donc ses bases et son site.

**Décision** :

1. Pono dit à qui est chaque chose, dans les réglages du projet et dans le chat.
2. Reprendre les bases est un changement de propriétaire chez l'hôte, pas une copie : même adresse, site jamais coupé.
   La base de staging passe d'abord : si le compte refuse, celle des clients n'a pas bougé.
3. Entre les deux, chaque base est jointe par la clé du compte où elle est ; recommencer finit le travail.
4. Quitter et effacer sont deux gestes. Quitter est refusé tant qu'une base est chez Pono.
5. Une copie SQL va droit à la personne, par un lien qui sert une fois. Pono ne l'écrit nulle part.
6. La fiche de passation ne contient que des faits du projet et des noms de clés, jamais une valeur.

**Conséquence** : une base se choisit toujours à la création, et ne va ensuite que de Pono vers la personne. `pg_dump` 17
devient nécessaire sur le serveur (034).

## D-063 — Un projet, un propriétaire, des personnes autour (2026-12-24, spec 039)

**Contexte** : un projet n'avait qu'une personne. Un client ou un associé ne pouvait ni suivre ni demander, sauf à
partager le compte, donc les clés.

**Décision** :

1. Le propriétaire reste seul : ses comptes, son agent, ses clés, sa parole. Les autres lisent, ou lisent et proposent.
2. Une proposition de membre attend toujours le « oui », même quand le projet construit seul : elle dépense
   l'abonnement du propriétaire. Cinq au plus attendent par personne.
3. Un membre a ses propres adresses, qui choisissent champ par champ ce qu'elles montrent. Les routes du propriétaire ne
   connaissent pas les membres : un oubli refuse au lieu de montrer.
4. L'accès est relu à chaque requête : retirer quelqu'un ferme tout de suite.
5. L'invitation est un lien qui sert une fois, sept jours, et dont Pono ne garde que l'empreinte. Le propriétaire
   l'envoie lui-même.
6. Une proposition reste après le départ de son auteur ; s'il supprime son compte, elle reste sans son nom.

## D-064 — L'aide s'ouvre par la personne, pour un temps (2026-12-24, spec 040)

**Contexte** : pour aider quelqu'un, l'administration aurait dû lire la base à la main, sans accord ni trace.

**Décision** :

1. L'administration ne voit le contenu d'un projet dans la console que si son propriétaire demande de l'aide : ce
   projet seul, un, trois ou sept jours, fermable à tout moment.
2. Elle lit ce que lit un membre (D-063), et le fil des travaux, nettoyé. Elle ne change rien ; elle écrit une réponse.
3. Chaque page ouverte est écrite dans le journal, que personne ne peut modifier, et montrée au propriétaire.
4. Un seul contrôle d'accès pour les membres et pour l'aide, relu à chaque requête.

## D-065 — Une mesure est une donnée, lue quand on regarde (2026-12-24, spec 041)

**Contexte** : Pono savait si un site répond et ce qui casse, pas si quelqu'un vient. Les boucles (042) et les objectifs
(043) auront besoin de chiffres réels, venus de sources qu'on ne connaît pas toutes.

**Décision** :

1. Une mesure se déclare là où elle naît (clé, nom fr et en, unité, sens du mieux). L'écran, le chat et la feature
   `measures` n'en nomment aucune.
2. Nouvelle catégorie d'outil, l'audience : Umami, sur son serveur ou en ligne, et PostHog. Un site par projet.
3. Seul le site en ligne envoie des visites, sans cookie, sans bibliothèque. Un navigateur piloté (les captures de Pono,
   les robots) ou qui refuse d'être suivi n'est pas compté.
4. L'outil est lu quand quelqu'un regarde, une fois par heure au plus. Aucune tâche de fond.
5. Toujours deux périodes. Une source muette donne « inconnu », jamais zéro.
6. L'application écrit elle-même dans sa page de confidentialité qui compte ses visites.

**Conséquence** : l'application pourra déclarer ses propres mesures (041b) sans toucher à l'écran.

## D-066 — L'application dit ses chiffres, Pono ne lit pas sa base (2026-12-24, spec 041b)

**Contexte** : les chiffres qui comptent (inscriptions, commandes, argent encaissé) sont dans la base de l'application.
La lire directement donnerait à Pono les clients de la personne, et demanderait de comprendre chaque base.

**Décision** :

1. L'application répond à une adresse, `/api/figures`, par des totaux nommés. Une entrée dans `src/figures.ts` suffit.
2. Pono refuse en entier une réponse qui contient autre chose : c'est le contrat qui protège, pas la consigne à l'agent.
3. Un laissez-passer par projet, recalculé à chaque fois à partir de la clé maître, donné au seul site en ligne. Rien à
   garder, rien à perdre.
4. Même rythme que la 041 : quand on regarde, une fois par heure au plus. Une nouvelle mise en ligne se lit tout de suite.
5. La personne dit avec ses mots ce qu'elle veut compter, et une spec démarre. « Comptes » et « paiements » apportent
   déjà leurs chiffres.
6. L'argent a sa devise ; deux devises ne s'additionnent jamais.

**Conséquence** : les boucles (042) et les objectifs (043) peuvent porter sur ce qui compte pour la personne, sans que
Pono connaisse son métier.

## D-067 — Une boucle est une phrase gardée comme donnée, lue une fois par jour (2026-12-24, spec 042)

**Contexte** : la personne voit ses chiffres (041, 041b), mais doit penser à les regarder. Pono n'agissait seul que sur ce
qui casse (028).

**Décision** :

1. Une boucle a quatre parts : un chiffre et son test, ce que la personne veut, jusqu'où Pono va, sur quels projets. Elle ne
   nomme aucune mesure dans le code : tout ce qu'un projet mesure peut se surveiller.
2. Avant de garder, Pono répond : oui ; il manque un outil, lequel ; non, et les chiffres les plus proches.
3. Une lecture par jour, à une heure pile, tous les projets ensemble. C'est la seule lecture sans personne devant l'écran, et
   elle précise D-065 (point 4). Sans boucle active, aucun réveil.
4. Elle parle une fois. Elle reparle quand le chiffre est revenu, ou une période entière après la fin de sa spec ou après
   « J'ai vu ». Jamais tant que sa spec est ouverte.
5. Un chiffre inconnu, moins de 10 avant pour un pourcentage, ou mesuré depuis trop peu de jours : elle se tait et le dit.
6. Elle signale ou crée une spec, rien d'autre. Son niveau lui est propre ; « construire » passe par les plages et le budget
   (D-049). Si la spec ne peut pas être proposée, elle signale.
7. La phrase s'écrit à un seul endroit (`packages/contracts/loops.ts`) : console, chat et e-mail disent la même chose.

**Conséquence** : les objectifs (043) réutilisent la même lecture et les mêmes mesures.

## D-068 — Un objectif avance un essai à la fois, et sait s'arrêter (2026-12-24, spec 043)

**Contexte** : une boucle (D-067) réagit quand un chiffre bouge. Rien ne tenait « 50 inscriptions par semaine » : essayer,
regarder l'effet, recommencer, s'arrêter.

**Décision** :

1. Un objectif : un chiffre du projet, une cible, 7 ou 30 jours. Le sens (monter ou descendre) vient de la mesure.
2. Deux arrêts obligatoires, choisis avant de commencer : un nombre d'essais et un dernier jour.
3. Un seul en cours par projet : à deux, aucun effet ne se lit.
4. Un essai est une spec. Le suivant attend qu'elle soit en ligne, puis une période entière. Il reçoit les essais
   précédents et leur effet. Une spec abandonnée compte comme un essai sans effet mesuré.
5. Avant et après, jamais « grâce à » : un chiffre qui bouge après un essai n'en prouve pas la cause.
6. Même lecture que les boucles, mêmes silences, mêmes trois niveaux. Pono ne dit jamais « oui » et ne met rien en ligne.
7. La personne est prévenue une fois, à la fin. Une fin ne relance rien.

**Conséquence** : un objectif prend des semaines. L'écran dit donc toujours ce qu'il attend, et de qui.

## D-069 — Le schéma d'un projet se déduit de ce qu'il utilise (2026-12-24, spec 044)

**Contexte** : la v2 dessinait six étapes fixes. Le 12 décembre, l'auteur a tranché : les blocs viennent des outils et des
usages réels du projet, boucles comprises.

**Décision** :

1. Quatre lieux, dans le sens du travail : Construire, Version de test, En ligne, Surveiller. Les flèches portent les deux
   portes de Pono, qui restent fixes.
2. Un bloc n'existe que si un fait le dit : un agent a travaillé, un site répond, une clé nomme un service, une boucle lit
   un chiffre. Aucune liste d'outils dans le code ; une catégorie inconnue sert l'application en ligne.
3. « Choisi » n'est pas « en service » : ce qui a été choisi ou donné après la version en ligne prend effet à la suivante.
4. Un problème se montre sur son bloc. Rien ne réclame un outil absent.
5. Lecture de ce que Pono a noté : aucun appel, aucun réveil, aucune donnée nouvelle.
6. Il s'appelle « Schéma » : « Plan » est la feuille de route.

**Conséquence** : une nouvelle catégorie d'outils, ou un nouvel agent, apparaît sans toucher au schéma.

## D-070 — Un outil dit les rôles qu'il remplit (2026-12-24, spec 045)

**Contexte** : un compte relié ne servait qu'à un usage, chaque usage avait son bloc de code, et la base de données tenait la
liste des usages.

**Décision** :

1. L'adaptateur déclare ses catégories. Le compte ne les note pas : un outil qui apprend un rôle l'offre à tous ses comptes.
2. Un seul déroulement pour choisir : le lieu, ce que l'outil ouvre, ses valeurs données à l'application, puis le choix. Une
   table dit les noms et les environnements.
3. Tout ou rien : une valeur manquante arrête avant d'écrire, et ce qui a été ouvert est refermé.
4. Un nom de compte est unique par personne, pour être dit dans le chat.
5. `choose_tool` choisit parmi les comptes déjà reliés, sur la parole de la personne. Relier un compte reste dans la console.
6. Deux exceptions gardées : la base (fixée à la création, reprise par « handover ») et l'hébergement tant qu'un site y vit.

**Conséquence** : une nouvelle catégorie demande une ligne de catalogue, ses mots et un adaptateur, sans migration.

## D-071 — Le paiement d'une application est un outil comme un autre (2026-12-24, spec 047)

**Contexte** : la fonctionnalité prête ne connaissait que Moneroo, et ses clés se collaient à la main dans chaque projet.

**Décision** :

1. Une catégorie « Paiements » ; Moneroo et Stripe d'abord. L'argent va sur le compte de la personne, jamais par Pono.
2. Un compte porte une clé de test et une clé réelle. La version de test ne reçoit que la première, le site en ligne que la seconde.
3. L'application ne connaît qu'un contrat ; un seul de ses fichiers sait quel prestataire répond.
4. L'avis de paiement est une sonnette : seul le numéro est lu, pour un paiement ouvert ici, et le prestataire est interrogé. Il
   n'y a donc pas de secret de signature à garder.
5. Pono pose cette sonnette quand l'outil le permet, et sinon donne l'adresse exacte. Un refus n'arrête jamais une mise en ligne.
6. Remplacer la clé d'un compte la remplace dans les projets : c'est la seule clé qu'une application partage avec son compte.

**Conséquence** : un prestataire de plus demande un adaptateur et une entrée dans la fonctionnalité prête. Remboursements et
abonnements restent à faire quand une application en aura besoin.

## D-072 — N'importe quel serveur MCP, sous les règles de la personne (2026-12-24, spec 048)

**Contexte** : l'agent ne lisait que quatre outils, chacun écrit dans un adaptateur, et ne pouvait rien y changer.

**Décision** :

1. Un serveur MCP est un compte relié comme un autre, sans catégorie : un projet en ouvre plusieurs.
2. Lire est libre, écrire demande l'accord, supprimer est interdit, jusqu'à ce que la personne en décide autrement, par
   sorte d'action ou une par une. Les indices du serveur peuvent durcir ce rangement, jamais l'adoucir seuls.
3. La liste des actions est celle du dernier essai. Un serveur qui change ses textes ne parle pas à l'agent avant « Vérifier ».
4. L'agent a deux outils, quel que soit le nombre de serveurs : chercher une action, en faire une. Les schémas d'un serveur
   inconnu n'entrent donc jamais dans la définition des outils du modèle.
5. L'accord porte sur des valeurs exactes. Pono fait l'appel lui-même, une fois, et ne recommence jamais : sans réponse, il dit
   « peut-être fait ».
6. L'agent n'attend pas : il continue, et lit la réponse plus tard.

**Conséquence** : un outil qui a un serveur MCP n'a plus besoin d'adaptateur pour servir à l'agent. Les adaptateurs restent pour
ce que l'application reçoit (clés, adresses). La connexion par page de consentement vient avec la 048b.

## D-073 — Un tableau calculé, jamais rangé à la main (2026-12-24, spec 053)

**Contexte** : l'Accueil disait ce qui attendait la personne, pas ce qui se construisait ni ce qui était livré ; le Plan et les Specs
montraient le même travail de deux façons.

**Décision** :

1. La colonne d'une carte se calcule à la lecture, depuis l'état réel. Personne ne déplace une carte à la main : il n'y a donc
   jamais deux vérités.
2. Cinq colonnes : Prévu, En cours, À toi, Livré, Effet. « À toi » est exactement « À décider ».
3. L'Accueil s'ouvre sur ce tableau ; un projet n'a qu'un tableau, dans Specs, et celui du Plan le rejoint.
4. Une seule date se choisit : celle du départ d'une spec prévue, à l'heure pile. Pono n'affiche aucune date de fin.
5. Un mot écrit pendant que l'agent travaille est gardé et part à la fin de son tour, avant toute relecture.
6. « Effet » ne montre qu'un essai dont le chiffre a été relu, et dit que la spec n'est pas forcément la seule cause.

**Conséquence** : une nouvelle sorte d'attente entre dans « À décider » et apparaît d'elle-même dans le tableau.

## D-074 — « Améliorer » est un moment à part (2026-12-24, spec 054)

**Contexte** : Publier portait aussi les chiffres, le but et les boucles, donc deux moments différents dans une seule page.

**Décision** :

1. Un projet se lit dans l'ordre où on le vit : Plan, Specs, Publier, Améliorer.
2. Le mot est « but », partout.
3. Un but se raconte : fixé, essayé, atteint ou arrêté, avec les dates réelles.
4. Ce qu'on change rarement est plié, jamais retiré.
5. Une lecture ne tient jamais une connexion à la base pendant qu'elle en demande une autre.

**Conséquence** : les anciennes adresses mènent au nouvel endroit ; elles restent dans des e-mails et des conversations.

## D-075 — Une skill est un dossier, images comprises (2026-12-24, spec 055)

**Contexte** : une skill a souvent plusieurs fichiers et des images ; Pono les montrait bout à bout, ne modifiait que `SKILL.md` et
écartait les images.

**Décision** :

1. Les fichiers d'une skill se lisent, se modifient, s'ajoutent, se renomment et se suppriment. `SKILL.md` reste.
2. Rien n'est gardé avant « Enregistrer », et tout l'est ensemble.
3. Images acceptées : PNG, JPEG, WebP, reconnues par leur contenu ; 1 Mo chacune, 4 Mo par skill. Le reste est écarté et nommé.
4. Un texte écrit par un tiers est affiché élément par élément : son HTML n'est jamais exécuté, une image d'ailleurs jamais chargée.
5. Une liste de skills ne lit pas leurs fichiers.

**Conséquence** : l'agent reçoit une image comme un vrai fichier ; tout ce qui transporte un fichier de skill garde son `encoding`.

## D-076 — Une pile par personne, reprise à la création (2026-12-24, spec 046)

**Contexte** : chaque projet choisissait ses outils un par un ; créé depuis le chat, il naissait sans hébergement.

**Décision** :

1. La pile garde un outil par besoin, même avant que son compte soit relié ; Pono ne demande que ce qui n'est pas évident.
2. Un projet créé la prend par le même déroulement qu'un choix à la main. Rien de neuf à apprendre à un adaptateur.
3. Un outil qui refuse n'arrête pas la création : le manque est gardé avec sa raison et se reprend d'un clic.
4. La base fait exception, car son lieu est définitif : si la pile ne peut pas être suivie, rien n'est créé.
5. Changer la pile ne touche aucun projet existant ; un dépôt importé garde ses outils.

**Conséquence** : `database` absent veut dire « ce que dit la pile », et `null` « chez Pono ».

## D-077 — Ce qui réveille Pono, et un seul tri (2026-12-25, spec 049)

**Contexte** : une issue, une remarque sur une PR ou le message d'un autre outil n'arrivaient pas à Pono ; la personne recopiait.

**Décision** :

1. Un événement réveille Pono, jamais l'agent. Un seul tri, écrit en règles pures, décide : rien, noter, prévenir, carte, attendre.
2. Seule compte la parole d'une personne qui peut écrire dans le dépôt. Un inconnu est noté ; l'étiquette « pono » en fait une carte.
3. Une relecture qui demande des changements, ou un commentaire « /pono », va à l'agent sur la même branche. Une approbation ne vaut
   pas un « oui ».
4. Une sonnette est générique : un nom, une phrase, un niveau, une adresse. Aucun adaptateur par outil. Le message est une donnée
   citée, jamais une consigne.
5. L'adresse contient sa preuve, calculée et non gardée : une fausse adresse est refusée sans réveiller la base. Les répétitions se
   comptent en mémoire et s'écrivent à l'heure pile.
6. Trois cartes ouvertes au plus viennent de l'extérieur ; le reste attend une place.
7. La dernière réponse de la personne à une demande de l'agent le réveille, si au moins un geste a été accepté.

**Conséquence** : l'application GitHub demande le droit « Issues : lecture et écriture » et les événements Issues, Issue comment et
Pull request review. Sans eux, les sonnettes marchent, et Pono ne reçoit ni issue ni remarque.

## D-078 — Les contrôles sont des étapes en données, à trois niveaux (2026-12-25, spec 050)

**Contexte** : chaque projet passait par les mêmes contrôles. Un essai rapide attendait pour rien, une application avec des comptes
n'avait aucune relecture de sécurité, et un critère en échec restait un avis.

**Décision** :

1. Une étape est un fichier du catalogue (`features/steps/catalog`), un modèle est une ligne de `models.yaml`. En ajouter une ne
   demande pas de code quand elle tourne dans une session.
2. Trois niveaux : coupée, avertit, bloque. « Bloque » renvoie l'agent, jamais la personne : son « oui » reste toujours possible.
3. Le réglage vit dans Pono, pas dans le dépôt : l'agent ne peut pas baisser ce qui le contrôle.
4. Les tests suivent leur niveau dans le fichier que Pono écrit ; le code doit se construire dans tous les cas. Une CI importée n'est
   jamais réécrite.
5. Tous les échecs partent en un seul message, autant de fois que la méthode le permet. Un critère « incertain » n'est pas un échec.
6. La sécurité a deux sources : le gestionnaire de paquets dit les dépendances dangereuses, une session à part lit le changement. Ce
   qu'elle lit est une donnée, jamais une consigne. Une étape qui n'a pas tourné est dite, jamais comptée comme réussie.
7. Un contrôle que l'hébergeur du code a refusé de lancer ne dit rien du code : il ne réveille personne.
8. Les projets existants ne changent pas. Un nouveau projet prend le modèle de sa méthode. Ce que la sécurité a trouvé n'est montré
   qu'au propriétaire, pas aux personnes invitées.

## D-079 — La charge s'essaie sur la version de test, jamais en ligne (2026-12-25, spec 051)

**Contexte** : rien ne disait si une application tient plus d'un visiteur. La personne le découvrait avec ses clients.

**Décision** :

1. Pono simule lui-même les visiteurs : 5, 10, 25, 50, puis 100 en même temps, quelques secondes chacun. Pas de service ajouté.
2. « Tenir » veut dire 1 % d'erreurs au plus et 95 pages sur 100 en moins de deux secondes. L'essai s'arrête au premier nombre non tenu.
3. Seulement l'adresse de la version de test que Pono a faite, seulement des lectures. La fonctionnalité ne connaît pas l'adresse en
   ligne : elle ne peut pas la charger par erreur.
4. Le niveau dit quand l'essai part seul. « Bloque » propose la correction comme une spec : elle suit l'autonomie du projet.
5. Avant la mise en ligne, un nombre non tenu avertit. Il ne bloque jamais.
6. Un hébergeur qui refuse (429) est une limite de son offre : c'est dit, et aucun agent n'est envoyé corriger le code.
7. La fin d'un essai est dite depuis la mémoire. Un redémarrage ferme ce qui était en cours.

## D-080 — Une autre session relit le code, avec le projet autour (2026-12-25, spec 052)

**Contexte** : l'agent qui écrit se relit lui-même. Une demande oubliée qui ne se voit pas à l'écran, ou une copie de ce qui existe,
passait jusqu'à la personne.

**Décision** :

1. Le relecteur est une étape du catalogue de plus (D-078), sans code à lui : ses consignes sont dans un fichier.
2. Il lit les lignes changées, les fichiers touchés en entier, le nom des fichiers du projet et `AGENTS.md`. Sans le reste du projet,
   il ne peut pas dire qu'une chose existe déjà. Les fichiers de clés sont écartés même s'ils sont dans le dépôt.
3. Il cherche quatre choses : demande oubliée, erreur à venir, copie, règle du projet non suivie. Jamais un goût ni un conseil.
4. « Grave » veut dire que le code fera faux ou ne fait pas ce qui est demandé. Une copie est « à savoir » : elle ne renvoie pas l'agent.
5. Le modèle « Application critique » met tout à « bloque ». Le modèle d'un nouveau projet est marqué dans le fichier (`usual`), il ne
   dépend plus de l'ordre des lignes.

## D-081 — Pono peut mettre en test sans demander, si tout est bon (2026-12-25, spec 057)

**Contexte** : la maquette validée de l'usine propose trois niveaux, le dernier étant « Met en test sans demander ». Jusqu'ici, rien
n'entrait dans la version de test sans le « oui » de la personne (D-049).

**Décision** :

1. Un quatrième niveau d'autonomie, `test`, choisi par la personne, projet par projet. Les trois autres ne changent pas.
2. Tout doit être bon : critères tous réussis, aucun problème grave, chaque contrôle allumé a vraiment répondu, contrôles du code
   verts. Un contrôle absent ou illisible n'est pas une réussite : la personne décide.
3. Pendant que GitHub finit, Pono attend son message et relit une fois à l'heure pile suivante. Aucun sondage (D-023).
4. Une issue, une sonnette, un membre et une réparation attendent toujours son « oui » : du texte écrit par quelqu'un d'autre ne doit
   pas devenir du code en test sans elle. Une boucle et un but gardent leur propre niveau.
5. L'historique porte `pono` comme source : ce n'est jamais écrit comme un « oui » de la personne.
6. La mise en ligne ne change pas : elle attend toujours son « oui ».

## D-082 — L'usine montre et règle, sans réglage à elle (2026-12-25, spec 056)

**Contexte** : les moteurs de l'usine (035, 049 à 052, 057) se réglaient à trois endroits, et personne ne voyait le chemin d'une
demande. La maquette validée les dessine sur un seul écran.

**Décision** :

1. L'écran lit et écrit les réglages existants (autonomie, contrôles, réveils). Rien n'est copié : le chat et la console montrent la
   même chose.
2. Trois réglages sont ajoutés à l'autonomie, parce qu'un interrupteur dessiné doit agir : les dates du plan, les chiffres (buts et
   boucles) et l'agent qui commence.
3. Couper n'efface rien. Une spec datée reste prévue, un but et une boucle lisent toujours leur chiffre. Rallumé, tout reprend.
4. « Coupé » pour une panne veut dire : prévenir seulement. Aucune panne en ligne ne passe sous silence.
5. La carte « Contrôles » quitte Réglages, avec l'essai de charge ; `#checks` mène à l'usine. L'autonomie complète reste dans Réglages.
6. Le dessin est en SVG, fait de boutons : même route pour l'œil, le clavier et le lecteur d'écran.

## D-083 — Trois cartes dans le chat, avec les données de la console (2026-12-25, spec 058)

1. `board` et `agent_requests` sont deux outils neufs, `goals` reçoit une carte. Un outil a toujours la même carte : une réponse sans
   données la referme.
2. Les comptes et l'ordre viennent du tableau de l'accueil : rien n'est recalculé pour le chat.
3. Une demande de l'agent montre toutes ses valeurs. Au-delà de 3 000 caractères, la carte n'a pas de « oui » : il se dit dans la console.
4. Un bouton qui demande autre chose écrit la phrase dans le chat à la place de la personne. Si l'assistant ne le permet pas, la carte
   donne la phrase.

## D-084 — Un serveur sans clé : on se connecte chez lui (2026-12-25, spec 048b)

1. La personne colle l'adresse. Pono découvre la page de connexion du serveur, s'y inscrit seul et la nomme avant le bouton.
2. Exigé : `https`, inscription automatique, PKCE S256, et une description qui parle bien de ce serveur. Sinon, une clé.
3. Une connexion commencée sert une fois, dix minutes, dans la session qui l'a ouverte.
4. Le jeton est scellé à la place de la clé. Il est renouvelé sous verrou, une minute avant sa fin ou après un refus. L'agent ne le voit
   jamais.
5. Une connexion finie se dit « à refaire » et garde les réglages des projets. Retirer le compte rend l'accès au serveur.

## D-085 — Une version de test en ligne, fermée aux inconnus (2026-12-26, spec 059)

1. Une seule image : la console est la seule porte publique, l'API reste à l'intérieur. Si l'une tombe, l'image s'arrête et repart.
2. Les migrations passent avant le démarrage, avec le compte propriétaire. Le serveur n'a jamais cette adresse : son compte lit et
   écrit, ne possède aucune table et obéit à l'isolation des comptes.
3. `PONO_SIGN_IN_LOGINS` nomme les comptes admis. Un compte refusé ne crée rien. Vide : tout le monde.
4. La base de test est à part. Rien ne vient de la v2, et la production n'est pas touchée : la bascule reste la 034.
5. La CI construit l'image et la démarre sur une base vide à chaque changement.

## D-086 — Le vérificateur clique et lit comme la personne (2026-12-27, spec 060)

1. Un clic cherche le nom exact, puis le mot entier, puis une partie du nom. Un texte de un ou deux caractères n'est jamais cherché dans un
   autre mot.
2. Le site est ouvert dans la langue de la demande ; `lang` dans le fichier des parcours l'emporte.
3. Une carte qui reçoit un échec relit la spec avant de parler. Elle ne montre jamais une raison vide.
4. Un « oui » répond en huit secondes au plus ; le démarrage continue derrière.
5. Un outil refusé laisse dans le journal son nom et le code, jamais une valeur.

## D-087 — D'abord : à quoi sert la version 1 (2026-12-27, spec 061)

1. Trois niveaux : essai, lancement (conseillé par défaut), produit complet. Ils changent l'étendue du plan, jamais le soin.
2. Les niveaux sont des données de la méthode. Une méthode qui n'en dit rien garde ses phases.
3. Pono conseille et ne retient rien : une spec sans plan est acceptée, l'assistant propose une fois de cadrer.
4. Un projet existant se cadre ou va plus loin avec `plan_project`. Les phases manquantes s'ajoutent à la fin ; un plan illisible n'est
   jamais écrasé.
5. La console garde le niveau dans le brief. Les phases s'écrivent avec l'assistant, dans la langue de la personne.

## D-088 — Ce qui n'a pas de critère reçoit ceux de l'agent (2026-12-27, spec 062)

1. Une demande sans critère prend, à la livraison, ceux que l'agent a écrits dans `spec.md`. Ceux de la personne ne sont jamais remplacés.
2. La règle des parcours est toujours donnée à l'agent : un critère écrit en route se prouve aussi.
3. L'aperçu de Pono démarre même si l'agent a laissé un serveur ouvert. Quand il échoue, l'agent lit pourquoi.
4. Des contrôles que l'hébergeur de code refuse de lancer ne sont ni verts ni rouges : c'est dit là où la personne décide.

## D-089 — La personne se connecte à son agent dans le sandbox (2026-12-27, spec 063)

1. Un projet, un sandbox, une connexion. La personne la fait sur la page du fournisseur, avec le programme officiel non modifié ; rien à
   installer.
2. La connexion naît et reste dans le sandbox. Pono transmet le code à usage unique et ne garde que deux dates.
3. Avec cette connexion, l'agent joint son fournisseur directement ; le relais du modèle (D-016) ne sert plus qu'aux jetons collés avant.
4. Contrepartie acceptée : l'agent peut lire la connexion. Le réseau reste fermé, sauf deux adresses du fournisseur.
5. Le jeton collé (D-014) disparaît quand un vrai agent aura travaillé avec la nouvelle connexion.
6. Avant l'ouverture au public : demander au fournisseur si le pilotage par un adaptateur ACP et la saisie du code dans Pono sont permis.

## D-090 — Un parcours illisible est écarté seul (2026-12-28, spec 065)

1. Chaque parcours est lu à part : une erreur dans l'un n'empêche plus de jouer les autres. La raison est dite dans la PR et le journal.
2. Un texte saisi va jusqu'à 2 000 caractères, un texte cherché jusqu'à 500. Ces limites sont données à l'agent avant qu'il écrive.
3. `press` et `type` montrent un usage au clavier seul, avec une capture après chaque touche.

## D-091 — Un agent inclus, dans la limite d'un essai par personne (2026-12-28, spec 064)

1. OpenCode avec le modèle inclus du sandbox permet de commencer sans abonnement. Il ne passe jamais devant l'agent de la personne, ni en
   relève quand celui-ci atteint sa limite.
2. La limite est donnée une fois par personne, tous projets confondus. Le serveur la règle ; sans réglage, l'agent inclus n'existe pas.
3. L'hôte du sandbox l'applique : budget à zéro, ouvert pour un travail, refermé après. Un seul sandbox à la fois tient l'essai.
4. La clé du modèle reste dans le sandbox. L'agent peut la lire ; hors d'un travail, elle n'ouvre rien.
5. La personne voit un pourcentage, jamais un montant, et lit que son code part au modèle inclus.
6. Avant l'ouverture au public : une limite pour tout le serveur, et une protection contre les comptes créés pour recommencer l'essai.

## D-092 — La parole de la personne passe avant ce que trouvent les contrôles (2026-12-28, spec 064)

1. Les contrôles faits dans une session à part et la correction automatique lisent ce que la personne a dit sur la spec.
2. Ce qu'elle a accepté, refusé ou demandé n'est jamais un problème grave et ne renvoie pas la spec à l'agent. S'il reste un risque, il
   est dit une fois, en remarque.
3. Un agent muet pendant dix minutes est interrompu et reprend, pour tous les agents. Un travail arrêté avant la fin garde ses commits,
   n'est ni contrôlé ni accepté tout seul, et la spec dit qu'elle n'est pas finie.

## D-093 — La page publique et l'entrée limitée (2026-12-29, spec 066)

1. `/` montre la page publique à un visiteur et la console à une personne connectée. Sa preuve est un contrôle réel d'un projet d'essai
   de l'équipe, et elle le dit. Ni témoignage, ni chiffre de clients, ni tarif tant que le paiement n'existe pas.
2. Le bouton de la page suit la porte du serveur (`PONO_SIGN_IN_LOGINS`) : fermée, on demande un accès ; ouverte, on commence.
3. La production commence avec la porte fermée : les protections demandées par D-091 §6 viennent avant l'ouverture au public.
4. Les conditions disent cet accès limité ; leur version change et chacun les accepte de nouveau.

## D-094 — La v3 en production (2026-12-30, spec 034)

1. `pono.kete.digital` sert la v3, depuis `main`, avec sa base, sa clé de chiffrement et son application GitHub. La version de test garde
   les siennes.
2. La v2 est arrêtée, pas supprimée. `specs/034-switchover/rollback.md` dit comment y revenir.
3. Rien n'a été copié : ni les projets de la v2, ni ceux de la version de test. Un projet n'est suivi que par un seul Pono.

## D-095 — Un agent est une fiche, pas du code (2026-12-31, spec 069)

1. `packages/contracts/agents.ts` porte une fiche par agent : son nom, comment la personne le relie, s'il est inclus. Le moteur, le
   connecteur et la console la lisent. Ajouter un agent demande sa fiche et son adaptateur, dans `packages/adapters/`.
2. Le protocole reste le même pour tous : ACP, dans le sandbox du projet.
3. La base vérifie la forme du nom, plus la liste. La CI refuse un nom d'agent écrit dans le moteur.

## D-096 — La boucle de qualité continue tant qu'elle progresse (2026-12-31, spec 070)

1. Ce qui reste ouvert après un passage repart à l'agent sans clic : critère échoué, critère incertain, défaut grave, contrôle rouge.
2. Cinq corrections au plus, ou le nombre écrit dans la méthode (`passes`). Deux passages de suite sans progrès l'arrêtent plus tôt. Un
   échec pèse deux, un doute pèse un : passer d'un échec à un doute est un progrès.
3. Un doute n'est plus laissé à la personne du premier coup : l'agent doit d'abord le rendre visible par un parcours.
4. Les critères appartiennent à la personne. Pono juge ceux qu'il garde, jamais ceux du dépôt ; l'agent ne peut ni les retirer ni les
   affaiblir.
5. Un mot de la personne ouvre un nouveau tour de passages. À l'arrêt, Pono dit pourquoi, et ce qui bloque.

## D-097 — Cinq onglets, le but d'abord (2026-12-31, spec 071)

1. Un projet a cinq onglets : Objectif, Travail, Application, Outils, Réglages. L'usine se règle dans Réglages, vue « Ton usine ». Rien
   n'est retiré, et une ancienne adresse mène à la nouvelle place.
2. Le tableau a quatre colonnes, lues par la personne : à décider, en cours, à valider, on mesure. Un arrêt est un choix, pas une
   validation.
3. Noir et blanc, police Geist. Une couleur désigne un projet ou un état, et un état a toujours un mot. Cela remplace l'accent indigo et
   les rayons de D-010.
4. Simple et Technique montrent les mêmes données. Technique ajoute les numéros, les branches et le code.

## D-098 — L'objectif est une fiche, et la maquette vient d'abord (2026-12-31, spec 072)

1. Une personne raconte ce qu'elle veut ; une fiche en déduit le but, les garde-fous, ce qu'il faut compter et les outils. Une fiche est un
   fichier de données : en ajouter une ne touche pas au moteur.
2. Pono reconnaît la fiche par les mots de la phrase, sans appeler de modèle. Il montre ce qu'il a compris, tout se corrige, et une phrase
   non reconnue est dite.
3. Trois questions au plus, chacune avec un conseil et « choisis pour moi ». Aucun outil n'est demandé avant d'être utile.
4. La première spec d'un projet raconté est une maquette cliquable. Le logo, les couleurs et les photos se donnent juste avant, et restent
   facultatifs.
5. L'objectif vit dans le projet et dans son dépôt (`.pono/objective.yaml`). Un ancien projet, sans objectif, ne change pas.
6. Un travail arrêté dit pourquoi (abonnement refusé, sandbox injoignable), au lieu de « rien n'a été poussé ».

## D-099 — Une consigne est une phrase, et rien n'est suivi avant le « oui » (2026-12-31, spec 073)

1. À tout moment, la personne écrit une phrase : suivre, faire avec un outil, ou toujours. Pono montre quand, quoi, avec quoi et jusqu'où,
   puis attend qu'elle garde. Dans une conversation avec son assistant, sa parole vaut accord.
2. Une phrase claire est lue sans modèle. Les autres le sont par une courte session de l'agent de la personne, dans un dossier vide.
3. Un outil suivi est seulement lu, une fois par jour au plus, et la personne choisit ce que Pono peut y lire. Ce qui s'y trouve est une
   donnée, jamais un ordre.
4. Une consigne sur un chiffre est une boucle ordinaire. Le réglage détaillé des boucles reste.
5. Une phrase que Pono ne peut pas lire maintenant est gardée, avec sa raison ; elle n'est jamais perdue.

## D-100 — La boucle de résultat change une chose à la fois, et la personne garde ou retire (2026-12-31, spec 074)

1. Le but raconté démarre seul à la première mise en ligne, une seule fois. Un but écrit ou arrêté par la personne n'est jamais remplacé.
2. Un changement est mesuré sur une période entière. Sous le volume minimum, Pono ne conclut pas : il passe à 30 jours, puis attend. Sous
   10 % d'écart, il dit « pareil ».
3. Un but a deux ou trois garde-fous. S'il baisse, ou si un garde-fou se dégrade, Pono demande : garder ou retirer. Il ne dit jamais que
   le changement en est la cause. Un garde-fou déjà dégradé avant n'accuse pas le changement.
4. Retirer remet la version d'avant quand elle seule sépare les deux mises en ligne et que la base le permet, puis une spec enlève le code.
5. Une panne en ligne passe avant le but.
6. Une application compte ses visites (`visits`) et reçoit des avis (`feedback`) sans cookie et sans savoir qui. Chaque avis arrive dans
   « À décider » par une sonnette du projet ; si la personne la supprime, elle n'est pas recréée.

## D-101 — Une faille grave est une panne, le reste attend le lot du mois (2026-12-31, spec 075)

1. Une fois par jour, Pono compare les paquets d'une application en ligne aux alertes publiques. Seuls les noms et versions des paquets
   publics sortent ; un paquet privé n'est jamais nommé dehors.
2. Une faille haute ou critique dans ce qu'un visiteur atteint suit le chemin d'une panne : une correction proposée, avant le but. Une
   alerte dite une fois ne l'est plus, sauf si elle revient après une correction.
3. Les failles légères, celles des outils de construction, les versions anciennes et les paquets abandonnés vont dans un seul lot, une fois
   par mois au plus.
4. Ce que Pono n'a pas pu lire n'est jamais dit « à jour ».
5. Une spec du plan peut dire ce qu'elle attend (`after`) et l'outil à relier (`tool`). L'entretien est une phase toujours présente, montrée
   par Pono et jamais écrite dans le plan.

## D-102 — Un critère demandé par Pono doit pouvoir être montré (2026-12-31, spec 076)

Trouvé en construisant une vraie application : la boucle de qualité s'épuisait sur des doutes que personne ne pouvait lever.

1. Un parcours se joue aussi au format téléphone (`device: phone`). Avant, « sur téléphone » ne pouvait jamais être prouvé.
2. Le vérificateur lit la demande de la personne, comme une donnée, pour comparer le style et les chiffres à ce qui a été demandé.
3. Un critère parle de ce qui se voit. L'organisation du code reste dans la demande et dans la relecture du code, jamais dans un critère.
4. Une spec que Pono renvoie à l'agent n'attend personne, et sa page suit le travail sans être rechargée.

## D-103 — Un travail ne s'arrête ni sur un refus, ni sur une coupure (2026-12-31, spec 076)

Trouvé en construisant la même application.

1. Une commande est lue comme un shell la lit : guillemets, sous-commandes, description ignorée. Au moindre doute, la règle refuse encore.
2. Un agent qui termine son tour juste après un refus est relancé sans la commande, trois fois au plus. S'il a continué à travailler après le refus, son « fini » est un vrai « fini ».
3. La dernière parole de la personne l'emporte sur un critère plus ancien ; le vérificateur le dit dans sa raison.
4. La console répond même quand l'API se tait : une erreur 502 lisible, jamais un arrêt.
5. Une capture absente est redemandée une seule fois.
6. Quand un parcours casse, l'agent renvoyé reçoit l'étape et l'erreur dite par le navigateur : une page peut répondre 200 et casser dès que ses scripts s'exécutent.
7. Quand l'essai offert se termine en plein travail, l'agent que la personne a relié continue, sans demander : passer de l'essai à son propre agent n'est pas un remplacement.
8. La date de fin d'une connexion collée est lue dans le fichier lui-même. Une connexion expirée n'est plus dite « reliée », ni proposée pour un travail, et un fichier déjà expiré est refusé. Une connexion plus ancienne apprend sa date avant que Pono choisisse l'agent : une connexion finie n'use jamais un travail. Pono ne renouvelle toujours pas la connexion (D-017).
9. Le vérificateur voit tous les parcours : les images sont partagées entre eux au lieu d'aller aux premiers, et les textes trouvés par le navigateur lui sont dits comme des faits.
10. Ce qu'aucune image ne montre (langue, titre d'onglet, description, consigne aux moteurs, versions dans d'autres langues) est lu par le navigateur et donné au vérificateur comme des données, sans la clé qui ouvre l'aperçu.
11. Un chiffre ou un test ne se voit pas non plus : Pono demande lui-même à l'aperçu les totaux qu'il dit, après les parcours et avec une clé neuve à chaque lancement, et lit le résultat des contrôles du dépôt quand un critère parle d'un test. Ce sont des faits, jamais la parole de l'agent.
12. Le vérificateur reçoit aussi la liste des fichiers changés, ceux qui comptent un chiffre, et ce que les documents du projet disent de nouveau : un critère écrit par Pono doit toujours pouvoir être jugé.
13. Publier est un bouton de Pono, jamais une spec ; le bilan ne repropose ni cela, ni ce que la personne a abandonné.
14. Après un essai pour un but, le bilan n'écrit que les leçons : le but mesure d'abord, puis propose lui-même l'essai suivant.

## D-104 — Un but dont personne ne compte le chiffre le dit, et propose de le compter (2027-01-01, spec 076)

Trouvé à la première mise en ligne de la même application : le but avait démarré seul, mais son chiffre restait « inconnu », sans rien à faire.

1. Pono compare ce dont le but a besoin (son chiffre, ses garde-fous, son minimum de visites) à ce que l'application dit d'elle-même. Ce qui manque est nommé dans la carte du but et dans le chat.
2. Un mot de la personne (« Les faire compter », ou `count` dans le chat) lance une seule spec qui ajoute tout ce qui manque. Redemandée, elle n'est pas lancée deux fois ; abandonnée, elle peut l'être à nouveau.
3. La façon de compter vient de la fiche d'objectif (D-098) : une donnée, jamais un cas écrit dans le code.
4. Tant que Pono n'a jamais lu l'application, il ne dit pas qu'elle ne compte pas : un silence n'est pas une réponse.
5. Cette spec n'est pas un essai du but : elle ne compte pas dans sa limite, et la mise en ligne reste à la personne.
