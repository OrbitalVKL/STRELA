# Strela — règles du projet

Appli Android de fléchettes (X01, Cricket depuis la 0.10.0, entraînement solo depuis la 0.12.0, niveau intermédiaire depuis la 0.13.0, X01 et Cricket en solo à l'entraînement depuis la 0.14.0, saisie à la voix depuis la 0.18.0, partie en ligne depuis la 0.19.0, compte en ligne et amis depuis la 0.21.0, deux espaces Parties / Entraînement depuis la 0.26.0, armurerie pièce par pièce depuis la 0.30.0, Killer et jeux de cible à plusieurs depuis la 0.34.0, bilan de soirée tous jeux, verres de la soirée et ordre de passage selon le classement depuis la 0.35.0, palmarès des loosers et forme selon les verres depuis la 0.36.0, comptage automatique Autodarts depuis la 0.37.0, Killer en tableau à la craie depuis la 0.38.0) pour Guillaume. Dépôt `OrbitalVKL/STRELA` (public, branche `main`).
Cahier des charges : [docs/cahier-des-charges.md](docs/cahier-des-charges.md).

## Méthode de travail

- **Guillaume ne lit pas le code.** Messages haut niveau : ce qui est fait, ce qu'il doit faire (quoi
  installer, quoi ouvrir, quoi tester), rien d'autre.
- **Chaque lot se fait dans une session neuve.** Tout ce qu'une session suivante doit savoir va dans ce
  fichier et dans `docs/`. Mettre à jour « État » ci-dessous à la fin de chaque lot.
- Travailler sur la branche de session, ouvrir une demande de fusion vers `main`, la fusionner dès que tout est vert
  (CI `ci / tests` et les 4 `ci / grille`) — voir « Aller vite » pour l'accord de Guillaume.
- **Sous-agents (économie de tokens)** : lectures et recherches sur plus de 3 fichiers → `eclaireur` (Haiku) ; code →
  `codeur` (Sonnet), une tâche à la fois avec spécification écrite ; avant chaque fusion → `relecteur` (Opus, contexte
  neuf, sans l'historique). La session principale orchestre, décide et ne relit pas de gros fichiers elle-même. Ne
  définis pas la variable `CLAUDE_CODE_SUBAGENT_MODEL` (elle écraserait le modèle de chaque agent). Garde un en-tête de
  prompt stable pour profiter du cache. Définitions : `.claude/agents/`.
- **Plus d'architecte (10/11/2026)** : Claude est autonome sur le projet — il décide des choix techniques, tient ce
  fichier et `docs/` à jour (c'est là que va ce qu'une session suivante doit savoir), et ne pose à Guillaume que les
  questions qui sont vraiment les siennes (goûts, usage, contenu).
- **Aller vite (13/11/2026, demande de Guillaume)** :
  - **Proposer en images d'abord** : pour un choix de présentation, faire 2 ou 3 propositions en images (page HTML/SVG
    hors dépôt, capture Playwright, envoyées à Guillaume) au lieu de coder la maquette ; ne coder que ce qu'il retient.
  - **Regrouper** : plusieurs demandes dans une même branche et une seule publication.
  - **Publier** (08/12/2026, par écrit de Guillaume) : fusionner et publier dès que `ci / tests` et les 4 `ci / grille` sont
    verts, **sans redemander** ; si l'outil de fusion refuse, retenter, vérifier les droits, noter le blocage dans le journal
    d'avancement et continuer sur une branche empilée. Refonte des stats terminée (0.29.0) : docs/refonte-stats-2026-12.md.
  - **CI** : la grille de chevauchement complète tourne en 4 parts parallèles (job `grille`) ; le job `tests` ne la lance
    pas (`STRELA_GRILLE=aucune`) ; l'émulateur ne tourne sur une demande de fusion que si elle touche la partie native
    (android/, native.js, back.js, android-check, manifeste, sw.js, ci.yml) ; Pages et APK prennent la grille réduite
    (`STRELA_GRILLE=reduite`). Sur le poste : `node --test` (grille réduite) suffit avant d'envoyer.
- Fin de lot : message court en deux parties — **Fait**, **À toi** (adresse à ouvrir sur son Pixel 10 Pro et quoi y
  vérifier). Plus de « Rapport pour l'architecte ».
- **Interface entièrement en français.** Titre de l'appli en lettres latines : **STRELA** (lot 4 ; plus de titre russe).
  Le code (identifiants) est en anglais, les commentaires et la doc en français.
- Grafit (`OrbitalVKL/GRAFIT`) est la référence de DA et de chaîne APK : **lecture seule, ne jamais le modifier.**

## Direction artistique

« Console Soyuz » reprise de Grafit, détail dans [docs/direction-artistique.md](docs/direction-artistique.md).
Résumé : sombre `#0A0C0E` / texte `#CFD2D4` ; clair `#ECEDEE` / texte `#14171A` ; atténué = 62 % du texte
mélangé au fond, discret = 30 % ; rouge `#9E4A4A`, texte rouge `#C26A6A` (en clair : `#9E4A4A`) ; vidéo inverse.
Cible aux couleurs d'une vraie cible, identiques dans les deux thèmes (jetons `--board-*`).
Rouge d'accent (lot 4) : accueil et écran de secours seulement (variante « bande » : bande de titre et action principale en
aplat rouge) ; en jeu, le rouge reste réservé au bust. Thème Auto / Sombre / Clair (Auto par défaut). Police Martian Mono **embarquée** (`assets/fonts/`, OFL),
filets fins, angles droits, rien d'arrondi. Utiliser les jetons CSS de `assets/theme.css`, jamais de couleur en dur.

## Structure du dépôt

```
index.html                l'appli (page unique). Marques <!--@clé-->…<!--/@--> remplies au build (bloc #build)
manifest.webmanifest      PWA : portrait et paysage, plein écran ; sw.js : service worker « réseau d'abord »
assets/theme.css          thème (jetons CSS sombre / clair, fonds d'avatar --av-0…15, --night, @font-face)
assets/app.css            styles des écrans (jetons uniquement)
assets/fonts/             Martian Mono woff2 (latin, latin-ext, cyrillique) + OFL.txt
assets/icon.svg           icône « Soyouz » (lot 6, grille 108) ; tools/make-icons.mjs en tire icon-192/512/maskable-512.png,
                          icon-mono.svg, les calques vectoriels d'Android (res/drawable) et docs/play/icone-512.png
confidentialite.html      politique de confidentialité (lot 6), publiée sur Pages ; liée depuis À propos
android/                  coquille Android (lot 5, docs/android.md) : MainActivity, Bridge (passerelle strelaNative),
                          Speech (voix), Listen (saisie à la voix, lot 9.3) ; page copiée dans app/src/main/assets/www/ par apk-page.sh. Lot 6 : variantes
                          src/github (Updater, UpdateBridge, Flavor : mise à jour, INTERNET) et src/play (Flavor vide)
src/data/db.js            base du téléphone (IndexedDB) : migrations, relecture, écritures en une transaction ; sans DOM
src/data/backup.js        sauvegarde JSON (lot 3) : format, vérification, REMPLACER TOUT / FUSIONNER ; sans DOM
src/engine/               moteur de règles, JS pur sans dépendance ni DOM (docs/moteur-x01.md)
  darts.js                la fléchette (commune à tous les jeux)
  x01.js                  règles X01 : état recalculé depuis config + liste des fléchettes
  cricket.js              règles du Cricket (lot 10, docs/moteur-cricket.md) ; index.js › stateOf : l'un ou l'autre
  checkout.js             table de finitions
  stats.js                statistiques recalculées depuis les fléchettes
  board.js                géométrie de la cible (position → segment, centre d'un segment, couleur de chaque zone)
  players.js              suppression d'un joueur (anonymisation « ~rang » de ses parties)
  correct.js              corriger une fléchette jouée sans changer le déroulé (lot 3)
  index.js                point d'entrée, registre GAMES
src/ui/                   interface (docs/interface.md) : app.js, nav.js, store.js (état + écritures dans la base),
                          avatars.js, screens/ (dont photo.js : recadrage), crop.js (calculs du recadrage),
                          board.js (dessin de la cible), roll.js (chiffres en rouleau), turn.js (validation des volées),
                          table.js (historique en tableau), fit.js (compaction des blocs trop chargés),
                          feedback.js (sons Web Audio et annonces vocales, lot 3),
                          rescue.js (écran de secours, script classique chargé avant l'appli, lot 4),
                          native.js (passerelle de l'APK, lot 5 ; variante, retour prédictif, lot 6), back.js (retour),
                          screens/about.js (À propos, lot 6),
                          mock.js + maquette.js (données fictives : sommaire ?maquette et tests seulement)
src/ui/theme.js           palette (source de vérité des couleurs), contraste
src/ui/vowels.js          voyelles qui tombent quand Tsia lance (lot 7)
src/ui/turnfx.js          animations de tour par joueur (lot 7.4) : ours, cravate, carabine, planète, étoile rouge ; sons et voix (lot 7.5)
src/ui/pictofx.js         une animation par pictogramme d'avatar (lot 7.9) : 37 saynètes ; tools/pictos.mjs : leurs captures
src/ui/screens/soiree.js  soirée (lot 7.6) ; 0.35.0 : écran Verres (+1 / − par joueur, registre unique de la soirée) ;
                          src/engine/soireedrinks.js : registre des verres (`settings.soirees`, migration, fusion ; pur)
src/ui/screens/v2/        écrans de la refonte (lot 7.8, dans l'appli depuis la 0.8.0) : home2.js, history2.js (historique complet, via Stats ›
                          Parties › Toutes les parties), soireedash.js (tableau de bord d'une soirée) ; engine/soiree.js : son modèle (pur, testé) ;
                          src/ui/soireereport.js : rapport de soirée en 4 feuilles A4 (0.35.0 : 1 bilan, 2 par jeu, 3 les moments,
                          4 duels et cibles) ; src/engine/moments.js : moments de la soirée recalculés depuis les fléchettes
                          (moto, roi des uns, série, bust, 100+, volée de Cricket, défis, verres ; tests/moments.test.js) ;
                          src/ui/soireesummary.js : résumé à partager (1080 × 1920, 4 moments forts)
src/ui/changelog.js       nouveautés de chaque version (écran #/nouveautes) ; src/ui/info.js : explications derrière (i) (0.8.1)
tools/animations.mjs      captures des animations de tour figées à plusieurs instants (lot 7.4)
src/ui/sheet.js           fiche de score : modèle, dessin sur canvas (demi-page A5 paysage ou A4, lot 7.3), PDF (lot 7.1) ; screens/printsheet.js : boutons et envoi
src/engine/compare.js     comparer deux joueurs (0.31.0, docs/comparer.md ; entraînement 0.32.0) ; src/ui/screens/compare.js : Stats › Comparer (#/stats/comparer, remplace Face-à-face) ; src/ui/comparespace.js : espace Parties / Entraînement ;
                          src/engine/playercolor.js (couleur d'un joueur, pur) + src/ui/playercolors.js (lecture d'une photo sur canvas, 0.33.0)
src/engine/records.js     records personnels (lot 9) ; src/ui/autobackup.js : sauvegarde automatique (APK, lot 9)
src/engine/defis.js       défis de soirée (lot 9, tirage déterministe) ; src/engine/badges.js : badges, tableau d'honneur
src/ui/screens/cricket.js écrans du Cricket (lot 10) : jeu (face à face / grille), fin, détail d'une partie
src/ui/honours.js         vitrine (Stats), tableau d'honneur #/honneur, badges de fin de partie ; src/ui/soireesummary.js :
                          résumé de soirée à partager (image 1080 × 1920)
src/engine/ranking.js     classement, joueur en tête, derniers (tournée), célébrations des nuls (lot 7), roi des uns (0.11)
src/engine/training.js    entraînement solo (lot 8, docs/entrainement.md) : exercices, analyse, coach, niveau ;
                          engine/dartsets.js : jeux de fléchettes (v2 en 4 pièces sous `parts`, traduction fromLegacy / toLegacy,
                          modèles, jeux de Guillaume, pièces de rechange ; docs/armurerie-v2.md) ; engine/armorycompare.js : Comparer ;
                          src/ui/dartdraw.js : fléchette dessinée à l'échelle (SVG) et tuiles des écrans de pièces
src/ui/screens/training.js entraînement : choix, saisie (pavé S INT./S EXT., cible au doigt), fin, détail ;
                          arsenal.js (armurerie), advice.js (conseils illustrés) ; screens/statsentrainement.js : Stats › Entraînement
                          (#/stats/entrainement, /exercices, /parties ; engine/statsentrainement.js, engine/statssolo.js), trainexport.js : exports ;
                          src/ui/boardinput.js : saisie au doigt sur la cible (loupe), commune au jeu et à l'entraînement
src/engine/trends.js      tendances (10 dernières séances), période des stats, axe du temps des courbes (lot 8 du 23/11) ;
                          src/ui/heat.js : échelle des cartes de chaleur ; src/ui/modeband.js : bandeau des pages de stats ;
                          src/ui/deltapill.js : pastille d'écart et carré de sens des tuiles de stats
installer.html            page d'installation (lot 8 du 23/11), publiée sur Pages ; guide : src/ui/installguide.js
src/ui/screens/welcome.js bienvenue et mise en place guidée, tutoriel, installer ; src/ui/trainreport.js : feuille KPI (exportée depuis Stats › Entraînement › Exercices, trainexport.js) ;
                          src/engine/aiexport.js : export pour une IA
src/engine/fun.js         jeux de cible solo (lot 8 du 23/11) ; src/engine/trainbadges.js : badges d'entraînement et petits
                          défis en séance ; src/ui/trainhonours.js : leur vitrine et leur fenêtre
src/engine/voice.js       saisie à la voix (lot 9.3) : phrase entendue → fléchettes et commandes (pur, tests/voix.test.js) ;
                          src/ui/voiceinput.js : micro, écoute (passerelle ou SpeechRecognition), phrase entendue
src/engine/online.js      partie en ligne (lot 9.2, docs/enligne.md) : salon, autorité de l'hôte, opérations numérotées (pur,
                          tests/enligne.test.js) ; src/net/ : signal.js (signalisation PeerJS), link.js (WebRTC) ;
                          src/ui/online.js (contrôleur), screens/online.js (#/enligne), qr.js (QR code) ; rejoindre.html
                          (page du QR code) ; tools/lib/signal-server.mjs (serveur local des tests) ;
                          tools/enligne-reel.mjs (essai sur les vrais serveurs, 0.20.1)
supabase/schema.sql       base en ligne (lot 10, docs/cloud.md) : tables, RLS, fonctions strela_* ; à coller dans Supabase
src/engine/cloud.js       compte en ligne, pur : identifiant, secret, code de récupération, code d'ami (tests/cloud.test.js)
src/net/supabase.js       client Supabase maison (connexion anonyme, jeton, rpc) ; src/net/cloudconfig.js : adresse et clé
                          publique (vides = synchronisation coupée) ; src/ui/cloud.js : compte invisible, syncNow, étapes ;
                          src/ui/screens/account.js : Réglages › Compte et amis, #/compte
tools/lib/pg.mjs          Postgres local jetable des tests (Supabase imité) ; tools/lib/fake-supabase.mjs : faux Supabase
                          (mêmes adresses, fonctions jouées dans ce Postgres) ; tools/supabase.mjs : réveil, copie, remise ;
                          .github/workflows/supabase.yml : réveil tous les 3 jours, copie chiffrée chaque lundi
src/ui/screens/profile.js profil d'un joueur = identité (0.24.0, 0.28.0) : #/joueur/<id>[/entrainement|badges], statut (synchronisé,
                          local, ami), niveau, badges (vitrine, chronologie), jeux de fléchettes, raccourcis vers les stats ; formulaire sous /modifier
src/ui/redirects.js       anciennes adresses → écran de remplacement (table pure, tests/routes-redirections.test.js) ; lien direct
                          #/stats/parties/<joueur> ; screens/statsblocks.js : blocs communs des Stats (ex v2/stats2.js, 0.28.0)
src/engine/evolution.js   stats contextuelles (lot 9.6 B) : fiche Évolution du X01 solo, exercices à cible, forme du soir,
                          résumé en clair ; src/ui/evolution.js : leur affichage
src/engine/verdict.js     verdict de chaque fléchette (lot 9.6 C) → son (feedback.js › verdictSound, familles, priorités)
src/ui/journal.js         journal de débogage (lot 9.5) : log(cat, msg), 7 jours / 1 Mo, Réglages › Développement ;
                          src/ui/keyboard.js : champ actif gardé visible au-dessus du clavier
src/engine/indicators.js  indicateurs communs aux parties et à l'entraînement (0.26.0) : séance X01 / Cricket lue comme une
                          partie, meilleures et pires valeurs avec leur source (tests/indicateurs.test.js) ;
                          src/ui/screens/infos.js : espaces, fiche (#/indicateur), records des parties (#/records/p),
                          historique des séances (#/seances) ; plus de tableau en tuiles (lots C4b et D3)
src/engine/padinput.js    saisie au pavé debout (0.19.1) : secteur entier / secteur touché (pur, tests/saisie-pave.test.js)
src/engine/habit.js       habitude et comparaison uniques (lot B, 0.27.0) ; src/engine/glossary.js : libellés et définitions uniques,
                          docs/glossaire-stats.md ; ranking.js › rankPlayers (parties X01 + Cricket)
src/engine/statsfilter.js filtres des Stats (période, départ, source ; pur) ; src/engine/statsparties.js : séances, chiffres clés, courbe ;
                          src/ui/statsui.js : barre FILTRES, sélecteur de joueur, blocs repliés ; screens/statsentry.js (#/stats),
                          screens/statsparties.js (#/stats/parties) — refonte des stats, lot C (0.27.2)
src/engine/autoclose.js   clôture automatique des soirées et séances (6 h) ; src/engine/resume.js : résumé d'une partie
src/engine/killer.js      Killer à plusieurs (0.34.0, docs/killer-et-cible.md) : tirage main gauche dans la liste des fléchettes, vies, killer ;
                          src/engine/cible.js : jeux de cible de l'entraînement à plusieurs (funState par joueur) ; src/engine/party.js : isParty ;
                          src/ui/screens/party.js : écrans (#/killer, #/cible, …/fin, #/partie-jeu/<id>), actions `pt-` / `ptd-` ;
                          store.js : `store.ptGames` / `store.pt`, jamais dans games / ckGames (ni stats, ni amis)
src/engine/autoscore.js   comptage automatique (0.37.0, docs/comptage-auto.md) : lecture de l'instantané Autodarts 2.0 / 2.1, suivi de la volée, journal et
                          fiabilité (pur, tests/autoscore.test.js) ; src/ui/autoscore.js : transport, touche AUTO, branchement sur la porte de la voix ;
                          screens/comptageauto.js : Réglages › Comptage auto ; tools/lib/autodarts-sim.mjs : faux boîtier ;
                          android/…/src/github/…/Autoscore.java : lecture native (variante github seulement, adresses privées)
poste/                    boîtier de comptage (docs/poste-comptage.md) : installer.sh (laptop Ubuntu sur clé ou Pi 5 : Autodarts à version
                          figée, service au démarrage, nom strela-cible.local, pas de veille ; --essai), sante.mjs (strela-sante : caméras,
                          service, API lue par autoscore.js, --fleches), simulateur.mjs (strela-simulateur : faux boîtier au clavier, port 3180) ;
                          tests/poste.test.js
src/engine/shuffle.js     tirage au sort de l'ordre (Fisher-Yates sans biais, 0.11.0 ; tests/tirage.test.js)
src/engine/alcohol.js     verres : comptes (verre 25 cl, pinte 50 cl = 2 verres, 0.8.2), place dans la partie, alcoolémie estimée (lot 7) ;
                          src/ui/drinks.js : choix verre / pinte et affichage du compte (0.8.2)
tests/                    tests node:test (*.test.js) ; helpers.js = aides (notation ds('T20 D16'))
                          Playwright (sautés s'il est absent) : chevauchement, couleurs, geste, stockage (base),
                          parcours (vraie appli, rechargements), photo, miseajour (service worker + base v2) ;
                          lot 3 : saisie (touches au relâcher), suppression, panneau (+ correction), annonces,
                          sauvegarde (aller-retour), chiffres (stats contre un calcul à la main) ;
                          lot 4 : finition (double préféré en vraie appli), secours (écran de secours, stockage plein) ;
                          lot 5 : passerelle (APK simulé, et navigateur) ; lot 6 : android (variantes, manifeste fusionné
                          play), icone (calques à jour), play (fiche : longueurs, images)
tools/build-site.mjs      construit _site/ : lance les tests (sauf STRELA_SANS_TESTS=1), remplit la page, copie assets/ et src/
tools/apk-page.sh         copie le site construit dans l'APK ; tools/android-check.mjs : essai de l'APK sur émulateur (adb),
                          mise à jour en place, variante play ; tools/play-assets.mjs : captures et image de la fiche Play
tools/check-layout.mjs    test de chevauchement en ligne de commande ; tools/captures.mjs : captures ; tools/geste.mjs :
                          saisie au doigt en paysage ; tools/lib/ : serveur, contrôle de mise en page, geste,
                          app.mjs (pilotage de la vraie appli : saisie, lecture de la base, instantané de l'écran)
.github/workflows/ci.yml     tests sur chaque demande de fusion et sur main
.github/workflows/pages.yml  build + déploiement GitHub Pages à chaque push sur main
.github/workflows/apk.yml    tests, page embarquée, APK github signé publié en release apk-vX.Y.Z (strela.apk) à chaque push
                             sur main ; .aab play signé en artefact (jamais publié) ; signature comparée à la release d'avant
docs/                     cahier des charges, DA, moteur, interface, statistiques (définitions exactes), android ;
                          docs/play/ : fiche Google Play prête (textes, formulaires, images, checklist.md)
package.json              version de l'appli (champ "version"), contact (strela.contact, vide = « [E-MAIL DE CONTACT] »),
                          scripts ; aucune dépendance
```

Les tests sont dans `tests/` (et non `test/`) : avec `node --test`, tout fichier `.js` d'un dossier
`test/` est pris pour un fichier de tests, y compris les aides.

## Commandes

- Tests : `node --test` (ou `npm test`) ; détail lisible : `node --test --test-reporter=spec`. Sur le poste, le test de
  chevauchement prend une grille réduite ; `STRELA_GRILLE=complete node --test` pour la grille de la CI ;
  `STRELA_GRILLE=aucune` pour la sauter, `STRELA_GRILLE_PART=2/4` pour une part seulement.
- Mise en page (Playwright, déjà présent dans les sessions ; sinon `npm install --no-save playwright` puis
  `npx playwright install chromium`) :
  `node tools/check-layout.mjs [--vite] [--clair] [--taille=410x914] [--police=1.3] [--etat=huit,#/reglages]` liste
  chevauchements et débordements ; `node tools/captures.mjs` (jeu de captures du lot, sombre et clair) ou
  `node tools/captures.mjs --etat=cible,histo-huit --taille=410x712,914x410 [--police=1.3] [--clair] [--entier]` →
  `captures/` (ignoré par git), à regarder avant de rendre ; `node tools/geste.mjs` : 10 zones touchées au doigt.
- Site : `node tools/build-site.mjs` → `_site/` (ignoré par git). Servir `_site/` en HTTP pour le voir
  (les modules ES et les polices ne marchent pas en `file://`).
- Node 22 en CI ; le projet n'a aucune dépendance. La CI (et le build de Pages) installe seulement Playwright et
  Chromium (`npm install --no-save playwright@1.63.0`) pour les tests de chevauchement et de geste.
- Version : `package.json` → affichée sur la page et lue par l'APK (`android/app/build.gradle`).
- APK : `STRELA_SANS_TESTS=1 node tools/build-site.mjs && sh tools/apk-page.sh && (cd android && gradle assembleGithubDebug
  assemblePlayDebug bundlePlayDebug)` (lot 6 : SDK Android 36 — `sdkmanager "platforms;android-36" "build-tools;36.0.0"`
  si absent —, Java 17+, Gradle 8.13+ ; Maven Central répond parfois 429 : relancer). Pas d'émulateur dans les sessions
  (pas de KVM) : la CI l'essaie sur émulateur Android 14 et 16 (job `emulateur`). Détail : docs/android.md.
- Icône : `node tools/make-icons.mjs` ; images de la fiche Play : `node tools/play-assets.mjs`.

## Page publiée

GitHub Pages, source « GitHub Actions » : https://orbitalvkl.github.io/STRELA/
Le build affiche version, tests réussis / total, date (heure de Paris), commit ; `_site/tests.json` donne le même résumé.
Pages s'active **à la main** (Settings → Pages → Source : GitHub Actions) : le jeton des Actions n'a pas le droit
de le faire (`configure-pages` avec `enablement` échoue en « Resource not accessible by integration »), et
la session n'a pas d'accès à l'API Pages. Après activation : Actions → pages → Run workflow.

## Plan des lots

| Lot | Contenu |
|---|---|
| 0 | Fondations : cahier des charges, CLAUDE.md, moteur X01 + tests, CI, page d'attente Pages — **fait** |
| 1 | Maquette de tous les écrans, sombre et clair (validation du design) — **fait** |
| 1.1 | Corrections de la maquette après essai sur le Pixel (suppression, VALIDER, rouleaux, cible, paysage) — **fait** |
| 1.2 | Corrections : rotation de l'appli installée, vibrations, mini-cible, historique en tableau, vraie cible, superpositions — **fait** |
| 1.3 | Corrections : 3 fléchettes par case d'historique, une seule couleur de joueur en jeu, VALIDER à la couleur du lanceur — **fait, design validé** |
| 2 | Partie jouable et enregistrée (IndexedDB, reprise), vrais joueurs et photo d'avatar, VALIDER sans le suivant — **fait** |
| 3 | Corrections de jeu, historique, stats et sauvegarde (touches au relâcher, suppression de parties, face-à-face, panneau cible + historique, finition dans les cases, voix, célébrations, sons, correction d'une fléchette, export / import, chiffres vérifiés) — **fait** |
| 4 | Finitions : titre STRELA + rouge d'accent (accueil), finition au double préféré (base v2), écrans vides et erreurs, écran de secours — **fait** |
| 5 | APK (coquille Java WebView `fr.orbitalvkl.strela`, minSdk 30, passerelle native, release signée, mise à jour dans l'appli) — **fait, validé sur le Pixel** |
| 6 | Icône « Soyouz », 16 fonds et 40 pictogrammes d'avatar, recherche de mise à jour automatique, variantes github / play (Android 16), À propos et confidentialité, fiche Play prête (v0.6.0) — **fait, en attente de validation sur le Pixel** |
| 7 | Soirée : voyelles qui tombent (Tsia), ordre tiré au sort, joueur en tête, célébrations des nuls, jouer jusqu'au bout, classement, tournée du dernier, verres et alcoolémie estimée (v0.7.0) — **fait, en attente de validation sur le Pixel** |
| 7.1 | Célébrations affichées jusqu'à un appui, verres dans l'historique de la partie, fiche de score en image et PDF (v0.7.1) — **fait, en attente de validation sur le Pixel** |
| 7.2 | Verres affichés « [verre] x3 » partout, sans équivalent en alcool (v0.7.2) — **fait, en attente de validation sur le Pixel** |
| 7.3 | Fiche de score allégée (vainqueur, classement avec verres, tournée, scores), demi-page A4 paysage si la partie est courte (v0.7.3) — **fait, en attente de validation sur le Pixel** |
| 7.4 | Animations de tour par joueur (fiche joueur) : ours, costume-cravate, carabine, planète, étoile rouge ; pictogramme cravate (v0.7.4) — **fait, en attente de validation sur le Pixel** |
| 7.5 | Sons de l'ours et de la planète, voix d'homme et répliques beauf de HPV, Tsia qui marmonne (voix pâteuse), moqueries dès une volée sous 20 et variées (v0.7.5) — **fait, en attente de validation sur le Pixel** |
| 7.6 | Tirage au sort revu (REVANCHE retirée au sort), bande du tour (TOUR n, qui a lancé), mode soirée (joueurs, verres cumulés d'une partie à l'autre), bouton verre en jeu, volée parmi les 3 meilleures / pires de la soirée, pavé double / triple bien distincts (v0.7.6) — **fait, en attente de validation sur le Pixel** |
| 7.7 | Stats : meilleure et pire volée, pire volée de chaque partie ; moqueries plus cyniques ; 22 répliques de HPV en plus (v0.7.7) — **fait, en attente de validation sur le Pixel** |
| 7.8 | Refonte (13/11/2026) : accueil A « tableau de bord », stats (courbe de n'importe quel chiffre, zoomable, explications (i), volées repliées, triples, cible chiffrée), classement global, historique (soirées, filtres, regrouper en soirée), tableau de bord et rapport de soirée en 3 feuilles, réglages en cartes, nouveautés ; CI plus rapide (v0.8.0) — **fait, en attente de validation sur le Pixel** |
| 7.9 | Une animation de tour par pictogramme d'avatar, toutes différentes (41), jouée d'office pour un avatar à pictogramme, aussi au Cricket (publié avec la v0.10.0) — **fait, en attente de validation sur le Pixel** |
| 9 | Idées retenues le 13/11 (docs/idees.md) : tournée, moyenne au fil des verres, défis (B), résumé à partager (A), handicap, records et badges (A + B), comparer deux joueurs, sauvegarde automatique (v0.9.0) — **fait, en attente de validation sur le Pixel** |
| 10 | Cricket : A face à face (2 joueurs) + B grille (2 à 8), avec points / sans points / cut-throat (v0.10.0) — **fait, en attente de validation sur le Pixel** |
| 0.11.2 | Plus de tournées ni de gages notés, verres de 25 cl et pintes à part, retrait des tournées notées (v0.11.2) — **fait, en attente de validation sur le Pixel** |
| 0.11.1 | Tableau de bord de soirée repliable et sans débordement, chiffres enrichis, défis et badges (feuille D du rapport, stats du joueur) (v0.11.1) — **fait, en attente de validation sur le Pixel** |
| 0.11 | Retours de la soirée du 20/11 : VALIDER en un appui, bandeau du défi, pastilles de rang, Tsia (menus, dégrisement), HPV, Atila et la moto d'Angelina, badges (fenêtre, rangs, soirée, roi des uns), 6 défis et étoiles, tirage vérifié (v0.11.0) — **fait, en attente de validation sur le Pixel** |
| 8 | Entraînement solo : coaché (7 exercices débutant, analyse, conseils, niveau) et libre, saisie S INT. / S EXT., armurerie, stats entraînement / parties / les deux, conseils illustrés, base v3 (v0.12.0) — **fait, en attente de validation sur le Pixel** |
| 8.1 | Entraînement : couleurs des pièces, dessin au choix du jeu, changer de jeu en pleine séance, niveau intermédiaire (5 exercices) et objectifs par niveau, gestion des séances (note, jeu, joueur, mise de côté, reprise) (v0.13.0) — **fait, en attente de validation sur le Pixel** |
| 8.2 | Entraînement : mode JEUX, X01 et Cricket en solo aux vraies règles ; triples, doubles et carte de chaleur des stats réservés aux jeux et parties (v0.14.0) — **fait, en attente de validation sur le Pixel** |
| 8 (23/11) | Entraînement, stats et distribution (docs/lot-8-avancement.md) : 0.15.0 = saisie précise, règles, stats, listes en cartes — **fait** ; 0.16.0 = jeux de cible, défis en X01 solo, badges d'entraînement — **fait** ; 0.17.0 = modes, accueil, réglages, exports, installation — **fait** ; 0.17.1 = choix de la zone (rangées ou secteur) — **fait** |
| 9 (23/11) | Lot 9 (docs/lot-9-avancement.md) : 0.18.0 = 9.3 saisie à la voix — **fait** ; 0.19.0 = 9.2 partie en ligne — **fait** ; 9.1 (iPhone) et 9.4 (audio en ligne) reportés |
| 0.19.1 | Saisie verticale : secteur entier (rapide, d'un appui) / secteur touché (précis), réglage sur le pavé, traits S / D / T — **fait** |
| 0.20.1 | En ligne : messages à la forme exigée par le serveur PeerJS public (il coupait l'invité, l'hôte ne recevait rien) — **fait** |
| 9.5 | Retours du 24/11 (docs/lot-9-5.md) : en ligne par étapes avec repli MQTT, clavier, historique X01 solo juste, journal de débogage, sélecteur Soirée / Entraînement en haut des stats, résumé X01 (volées), impacts par secteur visé (v0.20.0) — **fait** |
| 10 (24/11) | Amis, synchronisation, stats partagées (docs/lot-10.md, docs/lot-10-avancement.md) : 0.21.0 = étape 1, infra Supabase et compte invisible — **fait** ; 0.22.0 = étapes 2 à 5, amis, rattachement, parties et stats partagées — **fait** ; 0.23.0 = étape 6, présence — **fait** ; 0.23.1 = relié au vrai projet Supabase — **fait** ; reste : essai à deux téléphones |
| 0.24.0 | Profils des joueurs (4 onglets, statut synchronisé / local / ami), tableau des badges (vitrine par familles + chronologie), fenêtre de badge corrigée — **fait** |
| 9.6 | docs/lot-9-6.md, docs/lot-9-6-avancement.md : 0.24.1 = A, séances des amis — **fait** ; 0.25.0 = B stats contextuelles + C sons contextuels — **fait** |
| 0.26.0 | Partie et séance comptées et envoyées dès la dernière fléchette ; refonte des infos (proposition A « deux espaces », accueil épuré, stats en tuiles, fiche, records, séances, stat → volée) — **fait** |
| 11 | Recette |

## État (version 0.38.0 : Killer en tableau à la craie)

- **0.38.0** (18/12) : demande de Guillaume, validée sur maquette fonctionnelle (artefact, /mnt/project-files/killer-craie/). Spécification : docs/killer-craie.md.
  Règles 2 (`config.rules: 2`, engine/killer.js : effet `give`, `previewKiller`, `undoKillerDarts`) : sous 3 vies on ne peut que donner. Écran de jeu
  refait (party.js › killerPlay, src/ui/killerfx.js : armes, cœurs, alerte ; sons `kc-*` de feedback.js) : toucher une ligne = touche sur ce numéro,
  appuis à moins d'1 s groupés, SUIVANT = ratés, ANNULER = dernier geste. Pavé et SIMPLE / DOUBLE / TRIPLE du Killer supprimés. Aucune migration ;
  une partie sans `rules` garde ses règles 1. Tests : killer-craie, killer-parcours. Classes CSS du Killer préfixées `k…` (`kline`, `kdt`…) : `.krow`,
  `.rest`, `.mk` sont déjà prises.
- Choix faits sans Guillaume (à lui dire) : un appui en attente est enregistré si on ouvre la pause ou quitte l'écran ; partie en règles 1 : « VOLE » et ses règles en pause ; tirage, écran de
  fin et détail inchangés ; un téléphone ≤ 0.37 lit une partie règles 2 avec les anciennes règles.

## État (boîtier de comptage, après la 0.37.0)

- **Boîtier** (12/12) : demande de Guillaume, « commencer la partie PC / Raspberry ». Dossier `poste/` et guide docs/poste-comptage.md ; aucun
  changement de l'appli (ni version, ni APK). Autodarts v2 s'installe par `autodarts.sh/sh/install.sh --headless --version X` (sans sudo, dans
  ~/.local), service utilisateur `autodarts.service` (`ExecStart=<binaire> run`) + linger. Versions publiées le 12/12 : 2.0.0 à 2.2.0 et 3.0.0 (stable).
- Choix faits sans Guillaume (à lui dire) : version figée **2.1.1** (dernière dont Strela connaît la forme ; 2.2 et 3.0 non vérifiées) ; pas de
  blocage des mises à jour d'Autodarts (strela-sante prévient si la version change) ; même nom `strela-cible` pour le laptop et le Pi ;
  Node.js installé sur le boîtier pour que le contrôle lise l'API avec le même code que Strela.
- À vérifier sur le vrai matériel : liste « Pas encore vérifié » de docs/poste-comptage.md.

## État (version 0.37.0 : comptage automatique Autodarts)

- **0.37.0** (11/12) : demande de Guillaume, approche validée : aucun écran de jeu ne change, touche AUTO, VALIDER / ANNULER comme en manuel,
  point d'impact = saisie au doigt, un seul écran nouveau (Réglages › Comptage auto). Spécification et limites : docs/comptage-auto.md.
  VOIX retirée de l'affichage (réglage `voiceKey`, code intact). Coquille : Autoscore.java (github seulement), network_security_config.
  Aucune migration. Tests : autoscore, autoscore-parcours, passerelle, android.
- Choix faits sans Guillaume (à lui dire) : les corrections servent à mesurer la fiabilité et à alerter (recalibrer), elles n'entraînent pas Autodarts (logiciel fermé) ;
  révision d'Autodarts appliquée seulement sur la dernière fléchette caméra non touchée à la main ; une fléchette vue pendant une pause de l'écran est rejouée ensuite ; une fléchette tapée au pavé n'est jamais doublée par les caméras ;
  Cricket sans position (pas de `pos` là où la saisie au doigt n'en garde pas) ; pas en ligne ; journal et hôte dans la sauvegarde (tous
  les réglages y vont) ; QR du boîtier non proposé (pas de lecteur de QR) ; « Vérifier la précision » pas fait ; trafic en clair autorisé
  dans la variante github seulement, protégé par la garde d'adresse privée.
- À vérifier sur le vrai matériel : `AD_RADIUS`, sens de y, forme réelle de l'instantané, cadence sur le Pi (liste dans docs/comptage-auto.md).

## État (version 0.36.0 : palmarès des loosers, forme selon les verres, écarts lisibles, jeux de cible à plusieurs)

- **Palmarès des loosers et forme selon les verres** (11/12, PR 76) : demande de Guillaume, choisie sur maquettes
  (/mnt/project-files/kpi-soiree/maquettes/loosers-*.png). Spécification et choix : docs/loosers-et-forme.md. Grand looser (moments.js ›
  `loosersOf`), visuels src/ui/loserart.js (SVG + canvas), feuille 3 et section du tableau de bord ; forme : alcohol.js › `drinksAtVisit`,
  `formByDrinks`, `formVerdict`, `formText` (registre `settings.soirees`, Cricket à part), feuille 2 et « Au fil des verres » (aussi Stats,
  statsblocks.js › `drinksLevels`). Trophée « Roi du bust » renommé « Le plus de busts ». Aucune migration. Tests : loosers-forme, loosers-rapport.
- Choix faits sans Guillaume (à lui dire) : verre de la forme = niveau où le plus de joueurs sont au top, puis le plus entouré à un verre près,
  puis le plus haut ; un verre pris pendant un Cricket compte à partir de la partie suivante ; le rouge plein du grand looser au tableau de bord
  (maquette validée, hors règle « rouge = accueil »).
- **Écarts de stats lisibles** (11/12, PR 75) : pastille verte / rouge, carré ↑/↓, unité écrite (src/ui/deltapill.js, jeton `--pas-ink`).

- **Jeux de cible à plusieurs plus lisibles** (11/12) : demande de Guillaume, maquette validée (cible de B + progression de C).
  Bandeau à la couleur du lanceur, cible dessinée avec le secteur visé allumé, progression de chaque joueur dans l'ordre du tour,
  touche visée colorée. Détail : docs/killer-et-cible.md « Écran de jeu lisible ». Aucune migration. Livré en 0.36.0 (PR 77).

## État (version 0.35.0 : bilan de soirée tous jeux, verres de la soirée, ordre de passage, menu Entraînement en tuiles)

- **Bilan de soirée** (11/12, PR 73) : demande de Guillaume, choisie sur maquettes (/mnt/project-files/kpi-soiree/). Spécification et décisions :
  docs/kpi-soiree.md. Toute partie lancée en soirée porte `soiree` (X01, Cricket, Killer, cible) ; anciens Cricket rattachés une fois
  (avant `settings.soireeAttachUntil`). Verres : registre unique `settings.soirees` (src/engine/soireedrinks.js), migré au chargement
  depuis `g.drinks`, les verres hors partie et les verres « retrouvés » d'après `drinksBefore` ; les verres pris en X01 sont aussi
  écrits dans `g.drinks` (vieux téléphones, amis). Aucune migration de base. Écran Verres (#/soiree), bouton verre dans chaque jeu,
  tableau de bord tous jeux, rapport en 4 feuilles (bilan, par jeu, moments, duels), résumé ; moments : src/engine/moments.js.
- Choix faits sans Guillaume (à lui dire) : verres hors partie non envoyés aux amis ; FUSIONNER garde le registre local d'une soirée
  déjà présente ; un verre retrouvé est daté juste avant la partie qui le montre ; Killer : « volées killer » au lieu de « fois killer ».
- **Ordre de passage** (11/12, PR 72) : demande de Guillaume. En soirée, « Tiré au sort » suit le classement de la soirée à l'envers (le 1er lance en dernier) :
  src/engine/order.js › `soireeOrder` (pur, tests/ordre-soiree.test.js), store.js › `orderFor` / `soireeRanking` (classement tous jeux de la
  soirée : `rankAll` sur les parties `g.soiree`), pour X01, Cricket, Killer, cible et REVANCHE. Aucune migration.
- Choix faits sans Guillaume (annoncés) : 1re partie = vrai tirage ; non classés en tête (mélangés) ; ex æquo parfaits mélangés ; en ligne = vrai tirage ;
  Killer et cible comptent au classement depuis la livraison commune.
- **Menu Entraînement en tuiles** (11/12, PR 74) : demande de Guillaume, choisi sur maquettes (/mnt/project-files/entrainement-menu/maquettes/menu-tuiles-*.png). Plus d'onglets
  Coaché / Libre / Jeux : `#/entrainement` = exercice proposé (gros bouton `.tr-propose`) puis 25 tuiles (`HUB_KEYS`, icônes src/ui/trainicons.js) ;
  X01, Cricket, Libre et le jeu de fléchettes se règlent dans une feuille (`tr-sheet`). Spécification et choix : docs/menu-entrainement.md. Aucune migration
  (`training.mode` n'est plus lu). Tests : entrainement-menu(-parcours).


## État (version 0.34.0 : Killer et jeux de cible à plusieurs)

- **0.34.0** (10/12) : demande de Guillaume, règles maison du Killer confirmées avec lui (docs/killer-et-cible.md) ; travail fait en autonomie à sa
  demande (pas de validation des maquettes : /mnt/project-files/killer/maquettes/, proposition A retenue pour le jeu). Nouveau jeu KILLER et EXERCICES
  (jeux de cible de l'entraînement à plusieurs) dans Nouvelle partie. Aucune migration : magasin `games`, `config.game` 'killer' / 'cible', rangées
  à part en mémoire (`store.ptGames`, `store.pt`). Tests : killer, cible-multi, killer-parcours, cible-parcours, killer-donnees.
- Choix faits sans Guillaume (à lui dire) : bull et secteur sans propriétaire = rien ; pas de VALIDER (la main passe après 3 fléchettes) ; AUTRE · RATÉ
  enregistré hors cible ; course (serpent, rebours, cent) finie au tour où le premier boucle ; exercices du coach non proposés (seulement les 9 jeux de cible) ;
  pas de stats, pas de synchronisation avec les amis, pas de soirée (verres, rapport) pour ces jeux. Un téléphone ≤ 0.33 refuse une sauvegarde qui en contient.

## État (version 0.33.0 : retours sur Comparer et menu Stats)

- **0.33.0** (09/12) : la tuile Stats de l'espace Entraînement ouvre le menu `#/stats` (jamais sauté : `statsBack`) ; menu Parties, Entraînement, Comparer
  (jetons `--mode-compare`, `--mode-ex`, `--mode-solo`) ; couleur de chaque joueur = son avatar (src/engine/playercolor.js, src/ui/playercolors.js) ;
  noms en tête de chaque famille ; blocs CARTE DE CHALEUR et ARMURERIE de Comparer (engine/compare.js : `partyHeat`, `trainingHeat`, `heatRows`, `defaultSetId`).
  Spécification : docs/comparer.md « Retours du 09/12 ». Aucune migration (champs facultatifs `setA`, `setB` du réglage `compare`). Tests : tests/comparer-033.test.js, comparer-parcours.
- Choix faits sans Guillaume (à lui dire) : couleur d'une photo = teinte dominante (cases de 10°, pixels assez saturés) ; deux couleurs trop proches (< 45° ou deux gris) : le
  joueur b prend la teinte la plus éloignée de [210, 130, 280, 35, 180] ; jeu par défaut de l'armurerie = le plus de séances, sinon le plus récent ; séances et précision
  de l'armurerie sans filtre de période ; tableau de chaleur = 8 secteurs les plus touchés à eux deux + bull.

## État (version 0.32.0 : entraînement comparé)

- **0.32.0** (09/12) : Stats › Comparer a une bascule PARTIES | ENTRAÎNEMENT (réglage `compare.space`, sans migration). Moteur : `compareTraining` (src/engine/compare.js,
  familles Exercices communs, un exercice par bloc, X01 solo, Cricket solo, Régularité = `sessionsPerWeek`, nouvelle clé du glossaire) ; écran : screens/compare.js ; spécification : docs/comparer.md.
- Choix faits sans Guillaume (à lui dire) : seule la période se filtre ; au plus 6 exercices communs ; « fléchettes pour finir » seulement si toutes leurs parties solo ont le même départ ; sans réglage, l'espace est Entraînement si seul ce mode est allumé.
- Tests : tests/comparer.test.js, tests/comparer-parcours.test.js ; scène du sommaire `comparer-entrainement`.

## État (version 0.31.0 : comparer deux joueurs)

- **0.31.0** (09/12) : Stats › Comparer (`#/stats/comparer[/<a>/<b>]`), demande de Guillaume, choisi sur maquettes (A en blocs repliables + écart de B). Spécification :
  docs/comparer.md. Moteur : src/engine/compare.js ; écran : src/ui/screens/compare.js ; carte COMPARER dans screens/statsentry.js. Remplace l'écran
  Face-à-face (`#/face/<a>/<b>` redirigé, redirects.js) et le bloc « Face à mes amis » de Stats › Parties (`versusBody`, `VERSUS_METRICS`, `versusOf` supprimés).
- Aucune migration : réglage `compare` { a, b, together } dans `store.settings` (voyage avec « display »). Tests : tests/comparer.test.js, tests/comparer-parcours.test.js.
- Choix faits sans Guillaume (à lui dire) : joueur b par défaut = celui qui a le plus de parties communes avec le profil principal ; carte COMPARER absente si seul le
  mode Entraînement est allumé ; joueur inconnu dans l'adresse = on garde la comparaison mémorisée ; Score ouvert d'office à la première ouverture seulement.

## État (version 0.30.1 : retour dans les Stats)

- **0.30.1** (09/12) : demande de Guillaume, le retour depuis Stats › Parties ou Stats › Entraînement ne ramène plus à l'accueil.
  Toutes les Stats (`#/stats…`) forment une seule famille de nav.js avec leur arbre (`statsKey`, `statsParent`, `statsBack`, docs/interface.md « Version 0.30.1 ») :
  l'écran d'entrée dans les Stats revient d'où on l'a ouvert (sauf l'accueil), sinon on remonte d'un cran (Exercices / Parties solo →
  Stats › Entraînement → #/stats → d'où les Stats ont été ouvertes). Test : tests/retour-stats-parcours.test.js. Aucune migration.

## État (version 0.30.0 : Armurerie v2, la fléchette pièce par pièce)

- **0.30.0** (09/12) : demande de Guillaume, choisie sur maquettes (/mnt/project-files/armurerie/maquettes/). Spécification et
  décisions : docs/armurerie-v2.md. Jeu v2 (`v: 2`, `parts` {point, barrel, shaft, flight}, marque, mesures, `log` 200 lignes) ;
  anciens jeux traduits à la lecture (`fromLegacy`), anciens champs plats toujours écrits (`toLegacy`, vieux téléphones et amis) :
  **aucune migration**, ids inchangés. Monobloc tige + empennage. Écrans : liste + râtelier, fiche « plan technique », pointe, fût,
  tige, empennage, identité, COMPARER, PIÈCES (réglage `armory`, dans la sauvegarde et l'écran de secours). Ancien formulaire supprimé.
- Choix faits sans Guillaume (à lui dire) : MONTER SUR UN JEU retire 1 du stock, la pièce démontée ne revient pas en stock ;
  longueur affichée = mesurée si saisie, sinon celle des pièces avec « ≈ » ; le journal n'est pas envoyé aux amis.
- Tests : tests/armurerie-v2*.test.js. À vérifier sur le Pixel : dessin lisible, saisie des pièces, ses deux jeux (Unicorn, Canaveral).

## État (version 0.28.1 : records sur toutes les parties)

- **0.28.1** (09/12) : demande de Guillaume, la règle du lot F « records seulement sur départ ≥ 301 » est annulée : manche la
  plus courte, meilleure moyenne et meilleur départ comptent toutes les parties (101, 201, handicap compris).
  `countsForRecords` / `RECORD_MIN_START` retirés (x01.js, indicators.js, records.js, badges.js). Aucune migration.

## État (version 0.28.0 : lot C4a — la soirée alignée sur le glossaire)

- **0.28.0** : tableau de bord, rapport et résumé de soirée lisent glossaire et indicateurs (`soireeModel` ← `x01Indicators` /
  `cricketIndicators`), le Cricket de la soirée compte (rattaché par le temps : `soireeCricketGames`), blocs repliés `detailFold` avec
  résumé, 6 chiffres par joueur au premier niveau. Détail : docs/interface.md « Version 0.28.0 », écarts de chiffres :
  docs/decisions-refonte-stats.md « Lot C4a ». Test : tests/soiree-glossaire.test.js. Aucune migration.
- Suite : C4b (ménage des anciens écrans avec redirections, Profil = identité), puis lot D.

## État (version 0.28.0 : lots C4a et C4b — soirée alignée, ménage de la refonte Parties)

- **C4b** (09/12) : anciens écrans remplacés par Stats › Parties supprimés et redirigés (liste : docs/decisions-refonte-stats.md « Lot C4b ») :
  onglet Parties du profil, `#/tableau/p`, `#/stats/<joueur>`, stats2.js (blocs gardés dans screens/statsblocks.js), Historique de l'accueil.
  Conservés car non remplacés : `#/historique` (regrouper / supprimer des parties ; accès par Stats › Parties › « Toutes les parties »),
  `#/classement` (palmarès par chiffre), `#/face/<a>/<b>` (détail du bloc Face-à-face), et tout l'entraînement (lot D, fait en D3 : voir « Lot D3 » ; seule `#/seances` est restée). Profil = identité. Aucune migration. Tests : routes-redirections,
  indicateur-unique ; chiffres, profil-parcours, defilement et autres réécrits sur Stats › Parties.
- Suite : lot D (Stats › Entraînement et ménage de l'entraînement).

## État (version 0.29.0 : lot D, Stats › Entraînement — D1, D2 et D3 faits)

- **0.29.0** (09/12) : Stats › Entraînement : `#/stats/entrainement` (entrée), `/exercices`, `/parties` (parties solo), fiche d'une partie solo ;
  src/engine/statsentrainement.js, src/engine/statssolo.js, src/ui/screens/statsentrainement.js, src/ui/trainexport.js. Décisions : docs/decisions-refonte-stats.md
  « Lot D1 », « Lot D2 », « Lot D3 ». Aucune migration.
- **D3 (ménage)** : supprimés `src/ui/screens/trainstats.js`, le tableau en tuiles (`#/tableau`), les Records d'entraînement, l'onglet Entraînement du profil ;
  redirigés par `src/ui/redirects.js` vers `#/stats/entrainement` : `#/tableau/e…`, `#/entrainement/stats`, `#/joueur/<id>/entrainement`, `#/records/e…`.
  Informations déplacées dans des blocs repliés : exports FEUILLE À PARTAGER et EXPORT POUR UNE IA (bloc « Exporter » d'Exercices), records (colonne
  « Meilleure » avec date, bloc « Records » de Parties solo), comparaison des jeux de fléchettes sur les parties solo (« Par jeu de fléchettes »).
  Conservés : `#/seances` (liste de toutes les séances de tous les joueurs ; accès par « Toutes les séances »), fiches `#/indicateur/…`, `#/records/p`,
  détail d'une séance d'exercice, tri, Armurerie, Conseils. Accueil Entraînement : S'ENTRAÎNER, Stats, Badges, Armurerie, Conseils.
- Reste : PR, CI, fusion ; puis la recette (lot 11) ; question ouverte : faut-il aussi retirer `#/seances` (aujourd'hui une vraie liste) ?

## État (version 0.27.4 : lots C2 et C3 — résumé de partie, clôture automatique)

- **0.27.3** : résumé en haut du détail d'une partie (src/engine/resume.js, screens/resume.js), tour par tour replié.
- **0.27.4** : clôture automatique à 6 h d'inactivité (src/engine/autoclose.js, constatée à l'ouverture et au retour au premier
  plan, jamais par minuterie ; champs facultatifs `activeAt`, `autoClosed`, avis `autoclose`), bandeau « SÉANCE EN COURS »
  (src/ui/session-banner.js) sur l'accueil et dans Stats, ROUVRIR. Règles de sûreté (docs/decisions-refonte-stats.md « Lot C3 ») :
  les verres ne disparaissent jamais (rangés dans la dernière partie ; sans hôte, pas de clôture), la base est relue avant
  de clore (deux onglets), une partie à moitié jouée reste reprenable. Aucune migration.
- Suite : C4 (soirée alignée sur le glossaire, ménage des anciens écrans avec redirections, Profil = identité), puis lot D.

## État (version 0.27.2 : lot C1, Stats › Parties)

- **0.27.2** (09/12) : `#/stats` (entrée Parties / Entraînement), `#/stats/parties` (joueur choisi en haut, dernière séance,
  6 chiffres clés avec « dernière séance ▲ » et habitude, courbe par séance, détails repliés), filtres mémorisés (réglage
  `statsFilters`, sans migration). Décisions : docs/decisions-refonte-stats.md « Lot C1 ». Les anciens écrans (profil
  Parties / Entraînement, #/tableau, history2, stats2) sont conservés jusqu'au lot C4 (ménage). `#/stats/entrainement` redirige
  encore vers #/tableau/e (lot D). Suite : C2 résumé de partie + séances d'amis, C3 clôture auto, C4 soirée + ménage.

## État (version 0.27.0 : lot B, moteur de stats unique et glossaire)

- **Refonte des stats** : cahier docs/refonte-stats-2026-12.md, journal docs/avancement-refonte-stats.md (reprise), décisions
  docs/decisions-refonte-stats.md (écarts de chiffres du lot B listés). Ordre : A (fait) → B → F → C → D.
- **0.27.0** : règles uniques (pire volée = volées complètes hors finition et bust ; abandons hors taux de victoire ;
  Cricket sans volée ouverte ; « Réussite au double de fin » ≠ « Fléchettes dans un double » ; séances mises de côté exclues
  partout, `countedTrainings` ; habitude unique `habit.js` ; période par défaut « tout » ; un record = une date). Tout
  libellé de stat vient de `glossary.js › label()`. Aucune migration. (`trainstats.js`, qui gardait ses libellés, est supprimé depuis le lot D3.)

## État (version 0.26.1 : lot A « Identité » — l'entraînement est au nom du profil principal)

- **Règle** : une séance d'entraînement est toujours au nom du profil principal (`profilePlayer()`, réglage `profile`).
  `trSetup()` ignore tout `player` mémorisé (purgé du réglage `training` au chargement, sans migration), `startTraining`
  force le profil, plus de rangée de joueurs ni d'action `tr-player`. Les profils locaux ne servent qu'aux parties.
  Séances d'amis inchangées (lecture seule). Cause : séance enregistrée à un autre joueur sans que Guillaume le voie.
- **Séances à trier** : `#/entrainement/tri` (src/ui/screens/trainsort.js ; store.js › `trainingsToSort`,
  `attachTrainingsToMe`) ; bandeau sur l'accueil de l'espace Entraînement tant qu'il en reste ; rattacher / supprimer
  par séance ou en bloc, sauvegarde automatique avant suppression. Rien n'est modifié sans action. Détail d'une séance :
  « Changer de profil » (profils locaux seulement, 2 appuis) rangé dans « Autres actions ».
- **Sauvegarde** : `settings.profile` voyage déjà dans `display` ; ajouté : contrôle de l'id après REMPLACER TOUT, adoption
  en FUSION si le téléphone n'a pas de profil, `player` du réglage `training` retiré. **Synchro** : seules les séances du
  profil principal partent (docs/cloud.md « Identité de l'entraînement »). Tests : tests/identite-entrainement.test.js,
  tests/identite-parcours.test.js. Aucune migration.
- Préfixe d'actions `tri-` (le préfixe `ts-` est pris par les stats d'entraînement). Suite : lots B à F de la refonte des
  stats (moteur unique, Stats › Parties, Stats › Entraînement, départs 101 et 201), chacun avec son propre prompt.

## État (version 0.26.0 : deux espaces Parties / Entraînement, stats en tuiles ; partie comptée dès la fin)

- **Fin de partie** : journal du téléphone de Patrick (Samsung) : séance X01 solo à 135 laissée sur « SÉANCE FINIE »
  sans TERMINER, donc absente de ses stats. Maintenant une partie (X01, Cricket) ou une séance compte et part dès sa
  dernière fléchette (`finishedAt`, `finishedOpen*`, détail : docs/cloud.md « Fin de partie »). Champ facultatif
  `finishedAt` de l'enregistrement en cours, aucune migration. Test : tests/fin-poussee-parcours.test.js.
- **Refonte des infos** (demande du 26/11) : inventaire et indicateurs dans docs/refonte-infos.md ; maquettes A et B en
  images, **A retenue** avec « un menu d'accueil clair avec le minimum d'infos ». Détail : docs/interface.md « Version
  0.26.0 ». Espace = réglage `statsMode` existant. Les anciens onglets Parties / Entraînement du profil restent (lien
  TOUT LE DÉTAIL). Tests : tests/indicateurs.test.js, tests/refonte-parcours.test.js. Aucune migration.
- Pour la suite : un indicateur nouveau = une entrée de `IND` (infos.js, famille, valeur, série, sens, source) et, s'il
  est calculé, un champ de `x01Indicators` / `cricketIndicators` (engine/indicators.js). Une source s'ouvre par
  `refHref(ref)` (`#/partie/<id>/v<n>`, `#/entrainement/seance/<id>/v<n>`).
- À vérifier sur le Pixel : lisibilité des tuiles, bascule, fiche et ouverture sur la volée ; le 135 de Patrick dans
  Entraînement › Records (après mise à jour de son téléphone).

## État (version 0.25.0 : lot 9.6 B et C, stats et sons contextuels)

- **0.25.0** (26/11) : détail docs/interface.md « Version 0.25.0 ». Nouveaux fichiers : src/engine/evolution.js,
  src/ui/evolution.js, src/engine/verdict.js ; tests evolution, verdict, stats-contexte, sons-parcours. Aucune
  migration (réglages `soundVolume`, `soundFamilies`). Jeton `--good-text` (flèche « mieux »).
- Pour la suite : un nouvel exercice ou mode fournit son verdict (engine/verdict.js) et le passe à `verdictSound` ;
  un nouveau chiffre comparé va dans `X01_METRICS` / `VERSUS_METRICS` (libellé, explication, sens).

## État (version 0.24.1 : lot 9.6 A, séances d'entraînement des amis)

- **Reprise** : docs/lot-9-6.md (cahier : A puis B puis C), docs/lot-9-6-avancement.md (où on en est).
- **0.24.1** (26/11) : cause trouvée dans le journal de Guillaume — séances reçues de Patrick restées sur la fiche
  « u:<uuid> » supprimée par une fusion faite en 0.23.3 (détail : docs/cloud.md « Séances d'un ami »). Réparation au
  lancement, reprise complète une fois (`RESYNC`), séance finie non rangée envoyée quand même, bloc Synchronisation et
  RESYNCHRONISER dans le profil d'un ami, « Jeu inconnu », traces au journal. Aucune migration.
- Non vérifiable d'ici : le téléphone de Patrick (ses séances d'après 21:09 n'apparaissent nulle part au journal de
  Guillaume : soit jamais parties de chez lui — séance laissée ouverte, corrigé —, soit autre chose : son journal le
  dira avec la 0.24.1).

## État (version 0.24.0 : profils des joueurs, tableau des badges)

- **0.24.0** (25/11) : demande de Guillaume (« de vrais profils, pas de stats éparpillées », « local ou synchro ? »,
  « un vrai tableau de badges », fenêtre de badge trop large). Choisi sur maquettes : profil A (quatre onglets) avec les
  records, badges A (vitrine par familles) avec la chronologie de B. Détail : docs/interface.md « Version 0.24.0 ».
- `#/joueur/<id>` = profil (src/ui/screens/profile.js) ; le formulaire est sous `#/joueur/<id>/modifier` ; `#/stats/<id>`
  et `#/entrainement/stats` y redirigent (onglets Parties, Entraînement). Le contenu des anciennes pages est dans
  `stats2.js › playerGamesHtml` et `trainstats.js › trainStatsHtml` (depuis supprimés, lots C4b et D3). Aucune migration.
- Fenêtre d'un badge : cause = noms des joueurs d'une partie à 4+ sur une ligne ; `.sheet .body` en `minmax(0, 1fr)`.
- Tests adaptés (formulaire sous /modifier, blocs à déplier, plus de pastilles de joueur dans les stats) ; nouveau
  tests/profil-parcours.test.js. Maquettes des propositions : captures/maquettes/ (ignoré par git, refait au besoin).
- Pour la suite : un badge nouveau va dans une famille de `FAMILIES` (profile.js), sinon il tombe dans « Autres ».

## État (version 0.23.4 : stats d'entraînement d'un ami, revue des effets de bord du lot 10)

- **0.23.4** (25/11) : vu par Guillaume après son premier ami, « je n'ai pas son jeu de fléchettes pour le filtrage ».
  Le filtre des stats d'entraînement ne proposait que les jeux du téléphone (`store.dartSets`) et les noms ne se
  cherchaient que là (« ? » pour un jeu d'ami). Maintenant : store.js › `setsOfPlayer(pid)` (jeux du profil d'un ami,
  `p.sets`, sinon ceux du téléphone, plus tout jeu noté dans ses séances) et `anySetById` (noms et dessins, aussi au
  détail d'une séance reçue) ; un filtre sur un jeu que le joueur choisi n'a pas retombe sur TOUS ; exercices proposés
  d'après `allTrainings()`. Les jeux de départ (`ds-torpedo-22`, `ds-droit-22`) ont le même identifiant sur tous les
  téléphones : ils se confondent, c'est voulu.
- **Revue des effets de bord du lot 10** (demandée par Guillaume, même version) : tout ce qui lit parties, séances,
  joueurs et jeux de fléchettes passé en revue. Corrigé : `trainingById` cherche aussi `store.friendTrainings` (séance
  d'ami introuvable depuis ses stats ou un badge ; écritures toujours limitées à store.trainings) ; printsheet ›
  `findGame` aussi `store.friendGames` ; game.js › `recordsOf` sur `allGames()` (faux « RECORD PERSO » d'un ami, aussi
  en fin de partie) ; training.js : niveau, coach, dernière séance et nombre de séances sur `allTrainings()` ;
  store.js › `rewirePlayer` et `undoMergeFriend` rattachent aussi `friendGames` / `friendTrainings` (fusion faite après
  une synchronisation : ce qui était déjà reçu restait sur `u:<uuid>`, la réception ne reprend pas tout). Vérifié sans
  écart : écritures et suppressions (gardes `owner`), sauvegarde (REMPLACER TOUT vide `friendsKey` : tout est reçu à
  nouveau), stats multijoueur, face-à-face, classement, honneur, badges, exports, fiche d'ami, liste des joueurs.
  Test : tests/stats-ami-parcours.test.js (deux téléphones, faux Supabase ; chaque contrôle échoue sans sa correction).
- Laissé tel quel (choix, à dire à Guillaume si ça gêne) : un ami retiré redevient joueur local avec aussi ses parties
  jouées sans moi ; un ami qui s'entraîne sur mon téléphone choisit parmi les jeux de fléchettes de mon téléphone.

## État (version 0.23.3 : carte de mise à jour de l'accueil)

- **0.23.3** (25/11) : vu par Guillaume, accueil « MISE À JOUR v0.23.0 » et Réglages « v0.23.2 ». Cause : l'accueil est
  dessiné à l'ouverture avec la version de la recherche précédente (gardée par Updater.java), et l'arrivée du résultat
  de la nouvelle recherche ne redessinait que les Réglages (settings.js › onNative). L'accueil se redessine maintenant
  quand sa carte change (tests/passerelle.test.js). E-mail corrigé : orbitalvkl@gmail.com (« orbitavkl » était une
  coquille).

## État (version 0.23.2 : e-mail de contact)

- **0.23.2** (25/11) : e-mail de contact (`strela.contact` = orbitalvkl@gmail.com, donné par Guillaume) : politique de
  confidentialité et À propos le montrent au build. Comptes d'essai du 25/11 effacés par Guillaume ; projet en région
  Europe (confirmé). Bilan du lot pour Guillaume : document Claude « Strela — lot 10 : travaux faits et reste à faire ».

## État (version 0.23.1 : relié au vrai projet Supabase)

- **0.23.1** (25/11) : src/net/cloudconfig.js rempli (projet `zzpzaqhtqbttvvblzomc`, clé publishable). Schéma collé par
  Guillaume en trois blocs (sans commentaires) depuis son téléphone ; `alter table realtime.messages` retiré (#47 :
  refusé par Supabase, RLS déjà active). Secret `SUPABASE_SECRET_KEY` créé par Guillaume (copie du lundi).
- **Vérifié en vrai depuis la session** (deux Chromium par le proxy, comptes d'essai supprimés ensuite) : connexion
  anonyme, compte, code d'ami, demande et acceptation, partie envoyée et reçue chez l'ami, présence « en ligne » puis
  « en partie », suppression des données en ligne. Le WebSocket de Node ne passe pas le proxy : essayer la présence avec
  Chromium (comme tools/enligne-reel.mjs).
- Reste : essai à deux vrais téléphones (rattachement des anciens joueurs locaux, soirée sur un seul téléphone).

## État (version 0.23.0 : lot 10, étape 6 — présence ; lot 10 fini côté code)

- **0.23.0** (24/11) : présence par Supabase Realtime (src/net/presence.js, src/ui/presence.js), pastille sur les
  avatars d'amis, réglage Présence visible. Faux Realtime dans tools/lib/fake-supabase.mjs ; tests/presence-parcours.
- **Attendu de Guillaume** (toujours) : adresse du projet et clé publique (→ src/net/cloudconfig.js, puis publier),
  secret `SUPABASE_SECRET_KEY`. Puis essai à deux téléphones.

## État (version 0.22.0 : lot 10, étapes 2 à 5 — amis, rattachement, parties et stats partagées)

- **Reprise** : docs/lot-10-avancement.md (décisions de chaque étape, prochain geste : étape 6, présence).
- **0.22.0** (24/11) : écran Amis (#/amis : code + QR, demandes, retirer), joueurs en trois sections, ami = joueur
  `u:<uuid>` en lecture seule (`friend`, `seen`, `sets`) ; rattachement d'un joueur local (#/amis/rattacher/<uuid>,
  engine/merge.js, annulable) ; synchronisation des parties et séances (engine/sync.js, ui/gamesync.js : envoi par
  empreintes, réception traduite, suppression propagée) ; parties reçues `owner` en lecture seule, celles sans moi dans
  `store.friendGames` / `friendTrainings`. Aucune migration (champs facultatifs). Nouveaux fichiers : src/ui/friends.js,
  src/ui/screens/friends.js, src/ui/gamesync.js, src/engine/merge.js, src/engine/sync.js ; tests amis-parcours,
  rattachement(-parcours), synchro(-parcours), badges-enligne.
- Étape 5 : stats, badges, records, classement sur `allGames()` / `allCkGames()` / `allTrainings()` (store.js) ; sélecteur
  moi → amis → joueurs du téléphone ; bandeau « Multijoueur » ; 6 badges en ligne (`online: true`, visibles après une
  partie en ligne ; `online.cut` posé par ui/online.js).
- Corrigé en passant (0.21.0) : course de la saisie vocale (un « start » d'Android après la phrase rouvrait l'écoute),
  cause du test APK instable de voix-parcours.

## État (version 0.21.0 : lot 10, étape 1 — compte invisible)

- **Reprise** : lire docs/lot-10-avancement.md (étapes, décisions, prochain geste) et docs/cloud.md (architecture).
- **0.21.0** (24/11) : supabase/schema.sql complet (tables, RLS, fonctions des 6 étapes, présence), client maison,
  compte invisible (`settings.cloudAccount` : UUID + secret, dans la sauvegarde ; réglages `cloudAuth`, `cloudSync`
  non exportés), Réglages › Compte et amis, #/compte (code de récupération, retrouver, supprimer), action
  `supabase.yml` (réveil, copie chiffrée), confidentialité. Aucune migration de la base du téléphone.
- **Postgres** dans les sessions (`/usr/lib/postgresql/16`) et sur les machines de la CI : les tests jouent le vrai
  schéma (tools/lib/pg.mjs, sous root via `runuser -u postgres`).
- **Attendu de Guillaume** : adresse du projet et clé publique (→ src/net/cloudconfig.js) ; secret GitHub
  `SUPABASE_SECRET_KEY` (+ `STRELA_BACKUP_PASSPHRASE` facultatif) pour la copie. Tant que cloudconfig.js est vide,
  la synchronisation est coupée (« pas encore relié »).

## État (version 0.20.1 : la connexion en ligne)

- **0.20.1** (24/11) : cause du « pas de réponse de l'hôte » trouvée grâce au journal de Guillaume et reproduite sur le
  vrai serveur : 0.peerjs.com coupe la liaison de l'expéditeur si le message n'a pas la forme de sa bibliothèque
  (règles et détail : docs/enligne.md « 0.20.1 »). Aucune migration, rien de natif.
- **Les sessions peuvent joindre les vrais serveurs** (WebSocket par le proxy, port 443 seulement) :
  `node tools/enligne-reel.mjs [peerjs|tous]` essaie salon + invité + canal entre deux Chromium. EMQX (8084) et HiveMQ
  (8884) ne sortent pas d'ici : le repli MQTT reste non vérifié en vrai.
- À faire confirmer par Guillaume : la connexion à distance ; sinon le journal **des deux** téléphones.

## État (version 0.20.0 : lot 9.5, retours du 24/11)

- **0.20.0** (24/11) : tout le cahier docs/lot-9-5.md (détail : docs/interface.md « Version 0.20.0 », docs/enligne.md
  « Lot 9.5 », docs/lot-9-5-avancement.md). Aucune migration (réglages `journal`, `journalInBackup`, `statsMode` ;
  champ texte `journal` facultatif de la sauvegarde, ignoré à l'import). Coquille : place du clavier (encarts ime),
  ACCESS_NETWORK_STATE (github), Bridge.saveFile accepte `strela-journal-…txt`.
- **A3** : cause = la grille de la carte de séance regroupait les fléchettes 3 par 3 ; un bust à la 1re fléchette
  (T20 depuis 40) ferme la volée → 13 volées, pas 12. Score, moyenne, meilleure volée étaient justes (moteur). Le
  « 84 » de meilleure volée vu par Guillaume ne se reproduit pas avec les fléchettes de la grille (86 = V1) : à lui
  faire confirmer (capture).
- **A1** non reproduit d'ici (pas de WebSocket sortant dans les sessions) : étapes à l'écran, repli MQTT, journal pour
  savoir où ça casse chez lui. Si l'étape 3 échoue (négociation) même sur le même Wi-Fi : regarder les candidats au
  journal (types host / srflx).
- Choix faits sans Guillaume (à lui dire) : courtiers MQTT publics EMQX et HiveMQ en repli (sans compte) ; journal
  1 Mo au plus (le cahier disait « ex. 2 Mo ») ; journal joint à la sauvegarde par défaut pendant le lancement ;
  sélecteur des stats en deux moitiés (proposition décrite dans le cahier, pas de maquette) ; touche OK du clavier =
  REJOINDRE.
- Test instable de tests/voix-parcours.test.js « APK (passerelle simulée)… » : cause trouvée et corrigée en 0.21.0
  (voiceinput.js : `vs.gen` / `vs.doneGen`).

## État (version 0.19.1 : saisie verticale)

- **0.19.1** (23/11) : le pavé de l'entraînement suit enfin le réglage (docs/interface.md « Version 0.19.1 »). Cause : depuis
  la 0.15.0 la saisie passait toujours par « nombre puis zone », le réglage ne changeait que les choix proposés.
  Moteur pur src/engine/padinput.js (tests/saisie-pave.test.js). Aucune migration (valeur toujours dans `padRing`).
- Choix faits sans Guillaume (à lui dire) : secteur entier par défaut ; zone visée armée d'office (comme en 0.13) ;
  bascule ENTIER / TOUCHÉ en haut du pavé ; un trait sous S ajouté (n'existait pas : seuls D et T en avaient) et traits
  aussi en partie et au Cricket ; la partie reste en saisie rapide (couronne inutile pour ses chiffres) ; simple sans
  couronne placé au même point qu'avant (pas de changement des stats enregistrées).
- À vérifier sur le Pixel : vitesse de saisie, bascule lisible en haut du pavé, traits sur écran bas.

## État (version 0.19.0 : lot 9.2, partie en ligne)

- **Reprise** : lot 9 fini (9.1 et 9.4 reportés) ; docs/lot-9-avancement.md, docs/enligne.md.
- **0.19.0** (23/11) : partie en ligne (docs/enligne.md, docs/interface.md « Version 0.19.0 »). Aucune migration :
  champs facultatifs `online` (partie) et `remote` (joueur), réglage `modes.online`. Coquille : filtre d'intention
  `strela://rejoindre/CODE`. Nouvelle page publiée : rejoindre.html.
- Choix faits sans Guillaume (à lui dire) : signalisation par le serveur public de PeerJS (sans compte) ; pas de TURN
  (aucun gratuit sans compte) ; mode en ligne absent de la variante play ; « passer son tour » = ses volées passées
  jusqu'à son retour ; pas de correction de fléchette en ligne ; mode En ligne OUI par défaut.
- Non vérifié d'ici (les sessions ne laissent pas passer les WebSocket) : le vrai serveur PeerJS, deux vrais
  téléphones, le réseau mobile. Vérifié : deux navigateurs séparés reliés par WebRTC (tests/enligne-parcours.test.js).

## État (version 0.18.0 : lot 9.3, saisie à la voix)

- **0.18.0 publiée** (PR #39).
- **0.18.0** (23/11) : saisie à la voix (docs/interface.md « Version 0.18.0 », docs/android.md « Saisie à la voix »).
  Aucune migration (réglages `voiceInput`, `voiceAsked`). Coquille : Listen.java, RECORD_AUDIO (les deux variantes),
  `<queries>` RecognitionService ; passerelle `listenInfo` / `listenStart` / `listenStop` / `listenCancel`.
- Choix faits sans Guillaume (à lui dire) : un appui (pas un appui maintenu) ; touche VOIX dans la rangée S / D / T en
  X01 ; fléchettes en trop ignorées ; réglage OUI par défaut ; micro aussi dans la variante play.
- À vérifier sur le Pixel : reconnaissance en français dans le bruit, hors ligne (langue installée ?), mots mal
  reconnus à ajouter dans src/engine/voice.js (`WORDS`).

## État (version 0.17.1 : choix de la zone au pavé)

- **0.17.1** (23/11) : choix de la zone en « Rangées » (défaut) ou « Secteur », réglage `zonePad` (docs/interface.md
  « Version 0.17.1 »). Aucune migration. Choisi par Guillaume sur maquettes (B et C).

## État (version 0.17.0 : lot 8 du 23/11, fin)

- **0.17.0** (23/11) : sections 6 à 9 du cahier (docs/interface.md « Version 0.17.0 »). Aucune migration. Nouveaux
  fichiers : src/ui/screens/welcome.js (bienvenue, tutoriel, installer), src/ui/installguide.js (guide partagé avec
  installer.html), src/ui/trainreport.js (feuille KPI), src/engine/aiexport.js (export pour une IA),
  tests/lot8-appli*.test.js. Coquille Android : Updater (recherche à chaque ouverture, version importante), Bridge
  (noms de fichiers des deux exports).
- Choix faits sans Guillaume (à lui dire) : sans réglage, une installation qui a déjà des parties garde le mode soirée ;
  réglage « Simple intérieur / extérieur » du pavé désactivé par défaut (demande du 23/11 : « option activable ») ;
  essais du son, de la voix et des vibrations rangés dans « Développement » ; PLUS TARD masque 3 jours ; « [important] »
  dans les notes de la release marque une mise à jour importante.

## État (version 0.16.0 : lot 8 du 23/11, deuxième partie)

- **0.16.0** (23/11) : section 5 du cahier (docs/entrainement.md « jeux de cible, défis, badges »). Aucune migration.
  Nouveaux fichiers : src/engine/fun.js (10 jeux de cible), src/engine/trainbadges.js (badges, petits défis),
  src/ui/trainhonours.js (vitrine, pastilles, fenêtre), tests/lot8-jeux.test.js.
- À faire valider par Guillaume : la liste des 10 jeux (règles, scores), les seuils des badges, les libellés.

## État (version 0.15.0 : lot 8 du 23/11, première partie)

- **Reprise** : lire docs/lot-8-avancement.md (découpage, décisions, prochain geste) et le cahier des charges du 23/11.
- **0.15.0** (23/11) : sections 1 à 4 du cahier (détail : docs/entrainement.md « Lot 8 du 23/11 »). **Aucune migration** :
  champ facultatif `rules` des séances, réglage `heatScale`. Nouveaux fichiers : src/engine/trends.js (tendances,
  période, axe du temps), src/ui/heat.js, src/ui/modeband.js, tests/lot8-stats.test.js.
- Choix faits sans Guillaume (à lui dire) : précision = écart moyen à la cible visée en cm (« dans la cible » à côté) ;
  pavé : nombre puis un seul choix de zone (multiplicateur et couronne ensemble, deux appuis au lieu de trois) ;
  20-19-18 à 21 fléchettes ; marques rouges partout (aussi en partie) ; échelle de chaleur par défaut = celle d'avant ;
  historique : gagnant d'une soirée = le plus de victoires.

## État (version 0.14.0 : X01 et Cricket en solo)

- **0.14.0** (23/11) : mode JEUX de l'entraînement (docs/entrainement.md, « Jeux en solo »). **Aucune migration** :
  `mode: 'jeu'` et champ facultatif `game` des séances ; testés (tests/entrainement-0-14*.test.js), sauvegarde comprise.
- Choix faits sans Guillaume (à lui dire) : Cricket solo sans points (on ferme le 20 au 15 et le bull) ; « doubles » des
  stats = part des fléchettes dans un double (50 compris), la finition au double est un chiffre à part (X01) ; précision
  et groupement ne comptent plus que les exercices ; objectifs X01 30 / 45 / 60, MPR 1 / 1,5 / 2,2 ; les jeux ne
  comptent pas pour le niveau.
- À vérifier sur le Pixel : un 501 complet (finition proposée, bust), un Cricket, la fin (carte, manches), les stats.

## État (version 0.13.0 : entraînement, suite)

- **0.13.0** (22/11) : demandes de Guillaume après la 0.12.0, détail dans docs/entrainement.md (sections marquées
  0.13.0). **Aucune migration** (base toujours v3) : champs facultatifs `setChanges`, `note`, `excluded` des séances,
  `colors` des jeux ; testés (tests/entrainement-0-13*.test.js), sauvegarde comprise.
- Choix faits sans Guillaume (à lui dire) : objectifs et seuils d'après des ordres de grandeur d'amateur (tableau de
  docs/entrainement.md) ; passage débutant → intermédiaire = groupement 50 % **et** score libre 30 de moyenne, 3
  séances de suite chacun (la 0.12 ne demandait que le groupement) ; intermédiaire → confirmé = triple 20 12 %,
  doubles 20 %, score libre 45 ; le pavé arme d'office la zone visée (T, D, EXT.) ; mettre de côté plutôt qu'archiver ;
  13 couleurs de pièces (dont bleu : couleur d'objet, pas de lien).
- Pour la suite : ajouter un exercice = `EXERCISES` (+ `level`), `LEVEL_EXERCISES`, `GOALS` ; une couleur =
  `DART_COLOR_NAMES` + `DART_COLORS` + jeton `--dart-<clé>` (test de concordance).

## État (version 0.12.0 : entraînement solo, lot 8)

- **0.12.0** (22/11) : lot 8 en entier (docs/entrainement.md). Base en **version 3** : magasins `trainings` et
  `dartsets` (migration douce, testée en vrai v2 → v3) ; sauvegarde : champs facultatifs `trainings`, `dartSets`
  (une sauvegarde plus ancienne garde l'entraînement du téléphone). Réglage `training` (derniers choix).
- Choix faits sans Guillaume (à lui dire) : simple intérieur par défaut au pavé ; pas de VALIDER à l'entraînement ;
  haut/bas et gauche/droite en 3 alternances ; Bull « à moins de deux secteurs » = 25, 50 ou simple intérieur ; passage
  de niveau = groupement ≥ 50 % sur 3 séances de suite ; la séance en cours est indépendante de la partie en cours.
- À vérifier sur le Pixel : saisie S INT. / S EXT. au pavé, cible au doigt en paysage, analyse et messages du coach,
  stats (filtres, carte, courbes), armurerie (compléter ses deux jeux), fiches conseils.
- Pour la suite : un nouvel écran va dans `SCENES` (sommaire, section « Lot 8 ») ; ajouter un exercice = une entrée
  d'`EXERCISES` (+ `COACH_ORDER`) ; une fiche = `SHEETS` + `ILL` (advice.js).

## État (version 0.11.2 : verres et pintes, sans tournées)

- **0.11.2** (20/11) : plus aucune tournée (fin de partie, fiche, rapport, résumé), plus aucun gage de défi noté en
  verres, verres de 25 cl et pintes comptés à part partout, verres hors partie comptés, bouton RETIRER LES TOURNÉES
  NOTÉES au tableau de bord (annulable, `g.drinksTournee`). Détail : docs/interface.md « Version 0.11.2 ». Aucune migration.
- À vérifier sur le Pixel : tableau de bord de la soirée du 20/11 → section Verres → RETIRER LES TOURNÉES NOTÉES.

## État (version 0.11.1 : chiffres, défis et badges de la soirée)

- **0.11.1** (20/11) : tableau de bord de soirée en sections repliables, sans rien qui dépasse (cartes des joueurs,
  badges et défis en listes), chiffres enrichis ; rapport en **4 feuilles** (D : chiffres, défis, badges) ; stats du
  joueur : défis et badges. Détail : docs/interface.md « Version 0.11.1 ». Aucune migration.
- Compris de la demande : « feuilles de KPI » = le rapport à imprimer (et les chiffres du tableau de bord et des stats) ;
  « contenu des badges qui dépasse » = le tableau des badges de la soirée (défilait de côté) — à confirmer sur le Pixel.

## État (version 0.11.0 : retours de la soirée du 20/11)

- **0.11.0** (20/11) : tous les points du document « lot 7.8, retours de soirée du 20/11 » (détail : docs/interface.md
  « Version 0.11.0 »). Aucune migration (champs facultatifs `defiSet`, `defiDecl` des parties).
- Choix faits sans Guillaume (à lui dire, à changer s'il veut) : VALIDER ferme **tous** les bandeaux d'une volée (pas
  seulement les moqueries) ; bandeau du défi sous le bandeau du joueur (écran bas : serré, le reste rapetisse) ; défi
  « main gauche » non déclaré = raté ; « le voisin » réussi = les autres boivent ; Angelina reconnue à son pseudo (comme
  Tsia) ; badges à rangs comptés sur les parties X01 seulement ; pas de couleur de métal pour bronze / argent / or
  (carrés pleins, DA).
- Les parties d'avant gardent leurs défis (jeu 1) ; les nouvelles tirent dans les 14 (jeu 2) : ne jamais changer
  l'ordre de `DEFI_SETS` — ajouter un défi = un jeu 3.
- Tirage au sort : déjà juste avant (Fisher-Yates) ; rendu strictement sans biais et testé (tests/tirage.test.js).
- À vérifier sur le Pixel : bandeau du défi lisible de loin ; pastilles de rang ; moto et couronne ; fenêtre d'un badge
  et VOIR LA PARTIE ; badges à rangs gagnés rétroactivement (le tableau d'honneur se remplit d'anciens rangs datés).
- Questions toujours ouvertes : TOURNÉE SERVIE à chaque fin de manche ? Cricket : verres, défis, badges ?

## État (version 0.8.0 : la refonte dans l'appli)

- **Version 0.8.0** (13/11) : Guillaume retient l'accueil A et fait publier toute la refonte. Plus de drapeau `preview` :
  les écrans de src/ui/screens/v2/ (home2, stats2 + classement, history2, soireedash) et `settings2Screen` sont ceux
  de l'appli ; anciens accueil, stats, réglages et liste de l'historique retirés. Détail : docs/interface.md
  « Version 0.8.0 » (et « Lot 7.8 » pour les écrans eux-mêmes).
- Rapport de soirée : 3 feuilles A4 (soireereport.js) — A podium et cartes, B chronologie, C duels et cibles ; aperçu,
  IMAGE (les 3 empilées), PDF (3 pages).
- Sommaire : section « Version 0.8.0 » (scènes v78-… sur une saison fictive de 14 soirées, `seasonMock`).
- Nouveautés : src/ui/changelog.js, une entrée par version (à tenir à chaque publication).
- Aucune migration. Pire volée sans les bust ; taux de finition calculé mais plus affiché (taux de triples à la place).
- À vérifier sur le Pixel : tout le parcours de la refonte avec les vraies données (historique groupé, regrouper en
  soirée, rapport de soirée en PDF partagé, classement, réglages, nouveautés).
- **0.8.1** (13/11) : export du rapport accepté par l'APK, correction des verres (détail d'une partie ; soirée aux verres
  resaisis à chaque partie, annulable), retour vers l'écran d'origine (`backFrom`), explications derrière (i) au
  tableau de bord et au détail de partie, valeurs sur les courbes. Détail : docs/interface.md « Version 0.8.1 ».
- **0.8.2** (13/11) : verre (25 cl) ou pinte (50 cl, `v: 0.5`, compte pour 2 verres partout ; src/ui/drinks.js),
  défilements gardés d'un rendu à l'autre et au retour (app.js › draw), plus aucun lien en bleu souligné. Détail :
  docs/interface.md « Version 0.8.2 ». Idées d'amélioration proposées à Guillaume le 13/11 (à lui de choisir) :
  docs/idees.md.
- **0.9.0** (13/11, lot 9 première partie) : tournée (+1 pour tous, TOURNÉE SERVIE indicative), moyenne au fil des
  verres, handicap, records personnels en direct et en fin de partie, comparer deux joueurs, sauvegarde automatique.
  Puis, sur images (« B, A, AB, AB ») : défis de soirée (tirage plein écran, src/engine/defis.js), résumé à partager
  (affiche 1080 × 1920, src/ui/soireesummary.js), badges et tableau d'honneur (src/engine/badges.js, src/ui/honours.js,
  `#/honneur`). Détail : docs/interface.md « Version 0.9.0 ». Bridge.saveFile accepte `strela-resume-…png`.
- **0.10.0** (13/11, lot 10) : **Cricket** — moteur src/engine/cricket.js (docs/moteur-cricket.md), écrans
  src/ui/screens/cricket.js (`#/cricket`, `#/cricket/fin`, `#/cricket/partie/<id>`), parties rangées à part
  (`store.ckGames`, `store.ck` ; `config.game: 'cricket'`, aucune migration). Détail : docs/interface.md « Version 0.10.0 ».
  Pas encore pour le Cricket : verres dans la partie, défis, badges, records, rapport de soirée (à proposer si
  Guillaume le veut).
- Question ouverte à Guillaume : TOURNÉE SERVIE aussi à chaque fin de manche (aujourd'hui en fin de partie seulement) ?
- **Lot 7.9** (13/11, dans la 0.10.0) : une animation de tour par pictogramme — src/ui/pictofx.js (37 saynètes + les 4
  d'origine = 41), choix « SON PICTO » dans la fiche, d'office sans choix pour un avatar à pictogramme, aussi au
  Cricket ; sons `fx-…`. Détail : docs/interface.md « Lot 7.9 ». Outil : tools/pictos.mjs.
- Ensuite : recette (lot 8), ou ce que Guillaume demandera après essai (Cricket : verres, défis, badges ?).

## État (fin du lot 7.7)

- Version 0.7.7. Aucune migration (tout est recalculé). Détail : docs/interface.md « Lot 7.7 », définitions :
  docs/statistiques.md.
- « Pires scores de chaque partie » compris comme la pire volée du joueur dans chaque partie (liste dans ses stats).
- À vérifier sur le Pixel : les nouvelles cases des Stats ; les moqueries (assez cyniques ?) et HPV.

## État (fin du lot 7.6, pour mémoire)

- Version 0.7.6. Aucune migration (champs facultatifs `shuffled`, `soiree`, `drinksBefore` des parties ; réglage
  `soiree`). Détail : docs/interface.md « Lot 7.6 ».
- « Numéro de manche » de Guillaume compris comme le **tour** (la manche était déjà au bandeau) : bande du tour sous les
  cases (TOUR n + joueurs dans l'ordre du tour, depuis le premier de la manche), avec le bouton verre (« +1 »).
- Tirage : l'algorithme était bon ; la REVANCHE ne retirait pas au sort, c'est corrigé.
- Soirée : `#/soiree`, accueil ; écran src/ui/screens/soiree.js, données dans store.js (section « soirée »).
- Au résultat d'une volée : « MEILLEURE / 2E PIRE… VOLÉE DE LA SOIRÉE » si elle est parmi les 3 meilleures ou pires
  (`visitStanding`, ranking.js). Pavé : double = fond gris + 2 traits, triple = vidéo inverse + 3 traits.
- À vérifier sur le Pixel : lisibilité de la bande du tour de loin ; le bouton verre ; une vraie soirée de plusieurs
  parties (cumul juste après REVANCHE et Nouvelle partie).
- Plus tard (lot 7.9) : une animation par pictogramme d'avatar, toutes différentes (les 41 pictogrammes,
  src/ui/avatars.js) — à cadrer avec Guillaume (remplace-t-elle l'animation choisie dans la fiche ?).

## État (fin du lot 7.5, pour mémoire)

- Version 0.7.5. Aucune migration. Détail : docs/interface.md « Lot 7.5 ».
- Sons Web Audio de l'ours (grognements, reniflements, grattage, ronflement, mastication) et de la planète (orbite,
  étoiles, étoile filante) ; rien pour l'étoile rouge (demande de Guillaume).
- Voix des personnages : `say(texte, { style: 'homme' | 'ivre' })`, après l'annonce en cours ; APK : `Bridge.speakAs`
  (nouvelle méthode native, voix d'homme du moteur si présente). HPV : répliques beauf, voix d'homme. Tsia :
  `SPEECH.drunk()` au début de chaque volée, voix pâteuse.
- Moqueries : volée sous 20 (au lieu de 10), plusieurs phrases par cas tirées au sort (`FLOP_LINES`).
- À vérifier sur le Pixel : la voix d'homme existe-t-elle dans le moteur Google (sinon la voix habituelle, plus grave) ;
  grognements audibles sur le haut-parleur.

## État (fin du lot 7.4, pour mémoire)

- Version 0.7.4. Base v2, sauvegarde v1 : **aucune migration** (champ facultatif `turnAnim` du joueur).
- Animations de tour (détail : docs/interface.md « Lot 7.4 ») : choix dans la fiche joueur (aperçu à l'appui), jouées
  au début de chaque volée par-dessus le jeu (`src/ui/turnfx.js`, calque `#tfx`), non bloquantes, arrêtées à la première
  fléchette, jamais pendant une célébration, coupées avec le réglage Animations. Défaut : voyelles pour Tsia, rien
  sinon. Pictogramme **cravate** (41 dans la banque). Son `shot` (carabine). L'étoile rouge prend `--red` en jeu
  (exception à la DA demandée par Guillaume).
- À régler par Guillaume sur le Pixel : choisir l'animation dans la fiche de Gilles (OURS), HPV (CRAVATE), Patrick
  (CARABINE), Angelina (PLANÈTE) et la sienne (ÉTOILE ROUGE) ; les pseudos ne déclenchent rien d'eux-mêmes (sauf Tsia).
- Ouvert : répliques de HPV à compléter si Guillaume en donne (`TIE_LINES`) ; toujours les points ouverts du lot 7.3.

## État (fin du lot 7.3, pour mémoire)

- Version 0.7.3. Fiche de score allégée : vainqueur, classement (place, joueur, manches si plusieurs, verres), tournée,
  scores de chaque manche ; plus de titre, de légendes ni de pied de page. Demi-feuille A4 paysage (A5) si la partie
  tient (6 joueurs ou moins), sinon une page A4 (réduite jusqu'à 62 %), sinon des pages A4. IMAGE et PDF gardés
  (choix de Guillaume). Détail : docs/interface.md « Lot 7.3 ».
- Toujours ouvert : célébrations vues partir seules (à confirmer en 0.7.2 ou plus) ; contrôle « retour en partie » de
  l'émulateur 34 (le lanceur garde le focus).

## État (fin du lot 7.2, pour mémoire)

- Version 0.7.2. Verres affichés « [verre] x3 » (jeu, menu pause, fin de partie, historique, fiche) ; plus d'alcoolémie
  en g/L à l'écran (demande de Guillaume). Aucune migration.
- Ouvert : Guillaume voit les célébrations partir seules ; non reproduit en 0.7.1 (voir docs/interface.md « Lot 7.2 »).
  À confirmer avec la version affichée dans Réglages.

## État (fin du lot 7.1, pour mémoire)

- Version 0.7.1. Base v2, sauvegarde v1 : toujours aucune migration. Un verre est maintenant `{ t, at }` (`at` : place
  dans la partie) ; les verres de la v0.7.0 (instants seuls) restent lus.
- Lot 7.1 (détail : docs/interface.md « Lot 7.1 ») :
  - **Célébrations** : restent jusqu'au premier appui, qui ne fait que les fermer (tests : `ack(page)`).
  - **Verres dans l'historique** : chaque case du tableau (cumul, encadré s'il a bu pendant ce tour) ; le joueur qui
    lance voit ses verres au-dessus du reste (`drinksTimeline`, alcohol.js).
  - **Fiche de score** IMAGE / PDF (fin de partie, détail d'une partie) : `src/ui/sheet.js`, `screens/printsheet.js`,
    `Bridge.saveFile` (Téléchargements/Strela + partage).
- Ouvert : impression directe par le service d'impression d'Android (aujourd'hui : menu de partage, puis l'appli
  choisie imprime) ; le reste comme au lot 7.

## État (fin du lot 7, pour mémoire)

- Version 0.7.0. Base toujours en version 2, sauvegarde au format 1 : **aucune migration** (demande de Guillaume : les
  données de l'appli doivent survivre à la mise à jour). Nouveaux champs facultatifs : `config.playOn`,
  `games.drinks`, `lastSetup.shuffle` / `playOn`.
- Lot 7 (détail : docs/interface.md « Lot 7 », moteur : docs/moteur-x01.md « Jouer jusqu'au bout ») :
  - **Voyelles qui tombent** quand le joueur au pseudo Tsia lance (`src/ui/vowels.js`, tout l'écran de jeu).
  - **Ordre tiré au sort** au lancement (Nouvelle partie, OUI par défaut).
  - **Joueur en tête** (reste en vidéo inverse dans la bande, « EN TÊTE » au bandeau).
  - **Célébrations des nuls** : 0, sous 10, bust, série (`src/engine/ranking.js` › `flop`), son de trombone, annonce moqueuse.
  - **Jouer jusqu'au bout** (option à partir de 3 joueurs) : moteur X01 (`playOn`, événement `placed`, `finishOrder`).
  - **Classement** en fin de partie et **le dernier paie sa tournée**.
  - **Verres** (menu pause) et **alcoolémie estimée** (`src/engine/alcohol.js`, Widmark simplifié, 24 h).
- Choix (réponses de Guillaume) : alcoolémie = compteur de verres (pas de gag calculé) ; nuls = 0, sous 10, bust, série ;
  voyelles = pseudo Tsia, tout l'écran ; jusqu'au bout = option au lancement.
- Ouvert : poids et sexe par joueur pour une estimation plus juste (pas demandé : 70 kg pour tous) ; e-mail de contact
  (package.json `strela.contact`) ; ligne de la fiche Play sur l'alcool (le compteur de verres s'ajoute aux pictogrammes
  chope et verre pour le questionnaire IARC).

## État (fin du lot 6, pour mémoire)

- Version 0.6.1 (6.1 : recherche de mise à jour qui passe par la page web des releases quand l'API de GitHub refuse,
  limite de 60 demandes par heure et par IP, vu sur le Pixel : « GitHub a répondu 403 »). Avant : 0.6.0. Base toujours en version 2 (aucune migration : le réglage `autoUpdate` s'ajoute aux réglages
  d'affichage avec sa valeur par défaut, et une couleur d'avatar 8 à 15 tient dans le même champ). Sauvegarde au format 1.
- Décisions prises sur le lot 5 : vibreur en usage MEDIA ; photo perdue si le moteur de rendu meurt pendant la prise de
  vue (accepté) ; diagnostic des Réglages gardé ; accueil variante A.
- Lot 6 :
  - **Icône « Soyouz »** (assets/icon.svg, grille 108) déclinée en PWA, icône adaptative et monochrome d'Android
    (vecteurs), icône Play ; aperçu au sommaire (section « Icône d'appli »).
  - **Avatars** : 16 fonds (≥ 14 de CIEDE2000 entre les 16, ≥ 20 entre les 8 d'origine : 20 sur 16 est impossible,
    voir theme.js), 40 pictogrammes dont la carabine, banque rangée par thème.
  - **Mise à jour automatique** (APK github) : au lancement, hors partie, au plus une fois par 24 h, réglage pour la
    couper ; repère à l'accueil et dans les Réglages ; rien n'est téléchargé sans appui.
  - **Variantes** github (`fr.orbitalvkl.strela`, APK, release) et play (`fr.orbitalvkl.strela.play`, .aab en
    artefact, sans mise à jour ni INTERNET) ; compileSdk / targetSdk 36 ; retour prédictif (rappel retiré à l'accueil) ;
    plugin Android 8.11.1, Gradle 8.14.3 en CI.
  - **À propos** (`#/apropos`) et **confidentialite.html** ; **docs/play/** (fiche, sécurité des données,
    classification, captures, image de présentation, icône, checklist).
- CI : émulateur Android 14 et 16, mise à jour en place 0.5.0 → 0.6.0 (APK de test, même clé), variante play à côté.
  apk.yml compare le certificat de la nouvelle release à celui de la précédente avant de publier.
- E-mail de contact donné le 25/11 (package.json `strela.contact` : orbitalvkl@gmail.com) ; nom Play limité à 30 caractères (proposé :
  « Strela, compteur de fléchettes ») ; pictogrammes chope et verre = « références à l'alcool » au questionnaire IARC.
- Pour la suite : tout nouvel écran ou état va dans `SCENES` ; une fonction native nouvelle va dans `Bridge.java` (ou
  `UpdateBridge.java` si propre à la variante github), `src/ui/native.js` et la passerelle simulée de
  `tests/passerelle.test.js`.

## État (fin du lot 5, pour mémoire)

- Version 0.5.0. Base en version 2 (inchangée au lot 5). APK : docs/android.md.
- Lot 5 : coquille `android/` (WebView, page embarquée sur appassets.androidplatform.net, rotation sans rechargement,
  retour = page, plein écran et écran allumé en partie, zone des gestes) ; passerelle `strelaNative` (vibreur, voix
  d'Android, export Téléchargements/Strela + partage, import et photo par les sélecteurs d'Android, mise à jour) ;
  premier lancement : IMPORTER UNE SAUVEGARDE DE LA VERSION WEB ; Réglages › Appli Android (mise à jour, désinstaller
  efface les données) ; `apk.yml` (release `apk-vX.Y.Z`, `strela.apk`) ; CI : APK de test + essai sur émulateur.
- Secret `STRELA_SIGNING_PASSPHRASE` (créé par Guillaume) : sans lui, `apk.yml` ne publie rien (APK de test en artefact).
  Au premier passage avec le secret, la clé est générée et `android/signing.p12.enc` est poussé sur `main` par le bot.
- Vérifié sur émulateur Android 14 en CI (`tools/android-check.mjs`) : page servie sur appassets, passerelle, voix
  et vibreur répondent, retour (Réglages → accueil ; en partie → menu pause, pas de sortie), partie enregistrée,
  rotation sans rechargement, export dans Téléchargements/Strela, fermeture brutale puis reprise. Import par le
  sélecteur de documents : non piloté jusqu'au bout par l'automatisation (vérifié dans le navigateur et avec la
  passerelle simulée). Corrigé grâce à l'émulateur : WebView qui gardait la touche retour, plantage quand Android
  arrête le moteur de rendu en arrière-plan, API trop récentes pour Android 11 (lint en CI).
- À vérifier sur le Pixel (impossible sur l'émulateur) : vibrations ressenties, voix française, sons, appareil photo,
  geste depuis le bas pendant la saisie, import depuis Téléchargements, mise à jour depuis l'appli (à partir de la
  version suivante).
- Pour le lot 6 (recette) : tout nouvel écran ou état va dans `SCENES` ; une fonction native nouvelle va dans
  `Bridge.java`, `src/ui/native.js` (repli web) et la passerelle simulée de `tests/passerelle.test.js`.

## État (fin du lot 4, pour mémoire)

- Version 0.4.0. Base en **version 2** (migration : préférences de finition `checkout: { double, avoidBull }` ajoutées à
  chaque joueur ; rien d'autre ne change). Sauvegarde toujours au format 1 (une sauvegarde sans préférences prend les
  valeurs par défaut). Détail : docs/interface.md, « Lot 4 ».
- Lot 4 :
  - **Accueil** : STRELA en lettres latines partout ; rouge d'accent, variante A « bande » retenue (B « filet » au
    sommaire) ; NOUVELLE PARTIE en aplat rouge quand c'est l'action principale.
  - **Finition** : fiche joueur (double préféré, éviter le bull), table de finitions selon le joueur qui lance, et à
    valeur égale une première fléchette qui laisse un double si elle ne fait que le simple (docs/moteur-x01.md).
  - **Écrans vides et erreurs** : action utile sur chaque écran vide ; alertes d'enregistrement (base inaccessible,
    plus récente, stockage plein : RÉESSAYER / EXPORTER) ; écran de secours (RECHARGER, EXPORTER LA SAUVEGARDE).
- Mode nuit et vibrations : déjà en place (lot 1.2) ; les vibrations passent par le vibreur natif dans l'APK (lot 5).

## État (fin du lot 3, pour mémoire)

- Version 0.3.0. Base toujours en **version 1** (aucune migration au lot 3 ; `write()` sait maintenant vider un magasin,
  `{ store, clear: true }`, pour REMPLACER TOUT). Détail du lot : docs/interface.md, « Lot 3 » ; définitions des
  statistiques : docs/statistiques.md.
- Lot 3 :
  - **A** : pavé, VALIDER, pause et petite cible agissent au relâcher (≤ 10 px de glissé, pas de `pointercancel`) ;
    marge basse `--gesture-bottom` (16 px au moins : la zone des gestes n'est pas mesurable en web ; l'APK pourra la lire).
  - **B** : supprimer une partie (détail, appui long + sélection, menu pause), confirmations, une transaction.
  - **C** : face-à-face `#/face/<joueur>/<adversaire>`, bilan en toutes lettres, parties communes, abandonnées à part.
  - **D + I** : un seul panneau cible + historique en jeu ; correction d'une fléchette (`src/engine/correct.js`),
    refusée si le déroulé change.
  - **E** : fléchette dessinée dans chaque case vide + segment conseillé de la finition ; ligne FINITION retirée.
  - **F / G / H** : annonces vocales, célébrations 100+ / 140+ / 180 / finition, sons Web Audio ; réglages Sons et
    Annonces vocales (OUI par défaut), TESTER LA VOIX, TESTER LES SONS.
  - **J** : sauvegarde JSON (Réglages › Sauvegarde) ; format `strela-sauvegarde` version 1, prévu pour le passage à l'APK.
  - **K** : « SUIVANT PSEUDO » gardé ; LANCER pendant une partie = vraie confirmation.
  - **L** : chiffres vérifiés de bout en bout contre un calcul à la main (aucun écart).
- Tests : 138 (dont 9 nouveaux fichiers du lot 3, voir Structure).
- À vérifier par Guillaume sur le Pixel : la voix française (si les Réglages disent « aucune voix française », installer
  les données vocales Google en français) ; le partage du fichier de sauvegarde (Chrome ne propose peut-être pas le menu
  de partage pour un .json : il est alors téléchargé) ; la marge basse face aux gestes.
- Pour le lot 4 : propositions de finition affinées (doubles préférés), mode nuit, vibrations. Un nouvel écran ou état
  va dans `SCENES` (sommaire) et, pour un état de jeu, dans `SCENES` de `tests/couleurs.test.js`.
