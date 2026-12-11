# Interface — lots 1 à 1.3 (maquette), lot 2 (partie jouable et enregistrée), lot 3 (corrections, historique, stats, sauvegarde), lot 4 (finitions)

Page unique (`index.html`) + modules ES dans `src/ui/`, sans framework ni dépendance. Chaque écran est une
fonction qui rend du HTML en chaîne ; les actions passent par des attributs `data-act` (délégation d'événements
dans `app.js`), le pavé de jeu par `data-key`.

**Touches du jeu au relâcher** (lot 3) : le pavé (`data-key`), VALIDER, pause et petite cible (`data-press`) montrent
l'appui aussitôt (classe `hit`) mais n'agissent qu'au **relâcher**, et seulement si le doigt n'a pas glissé de plus de
10 px (`PRESS_SLOP`) et qu'aucun `pointercancel` n'est arrivé : Android en envoie un quand il prend le geste
« remonter du bas de l'écran » (applis récentes), et rien n'est alors saisi (avant le lot 3, le pavé agissait dès
l'appui : un 0 ou un ANNULER partait au début du geste). La saisie reste immédiate au relâcher. Un clic `data-act`
ne compte que si le doigt s'est posé sur la même commande (le clic qui suit une touche tomberait sinon sur ce qui
vient d'apparaître dessous). Les clics clavier ou programmés (`detail === 0`) passent toujours. Appui long
(`data-long`, 500 ms sans glisser) : sélection dans l'historique, le clic qui suit est avalé.

## Fichiers

| Fichier | Rôle |
|---|---|
| `src/ui/app.js` | point d'entrée : routes, rendu, délégation des événements, rotation, démarrage (base du téléphone ou, avec `?maquette`, données fictives chargées à la demande), service worker |
| `src/ui/nav.js` | `go()`, `refresh()`, retour, vibrations (`buzz`, qui dit ce qui s'est passé), écran allumé (`keepAwake`, Wake Lock) |
| `src/data/db.js` | **base du téléphone** (IndexedDB, lot 2), sans DOM : ouverture et migrations, `loadAll()`, `write(ops)` (une transaction), formes des enregistrements |
| `src/ui/store.js` | état de l'appli en mémoire (l'écran s'en dessine) + écriture de chaque changement dans la base : joueurs, parties, partie en cours, suppression d'un joueur, réglages, stockage persistant |
| `src/ui/maquette.js` | données fictives du sommaire (`resetMock`, joueurs d'appoint, photo d'exemple) ; chargé seulement avec `?maquette` |
| `src/ui/crop.js` | recadrage carré d'une photo (pur, testé) : glisser, zoomer autour d'un point, rectangle gardé |
| `src/ui/screens/photo.js` | photo d'avatar : contrôle du fichier (poids, type, lisibilité), image de travail, écran de recadrage, photo 256 × 256 |
| `src/ui/rescue.js` | **lot 4** : écran de secours (script classique, hors modules) : RECHARGER, EXPORTER LA SAUVEGARDE relue de la base |
| `src/ui/feedback.js` | **lot 3** : sons (Web Audio, générés, aucun fichier) et annonces vocales (`speechSynthesis`, voix française) ; textes des annonces (`SPEECH`) |
| `src/data/backup.js` | **lot 3** : sauvegarde JSON (format, vérification complète, REMPLACER TOUT / FUSIONNER), sans DOM, testé |
| `src/ui/turn.js` | validation de chaque volée (pur, testé) : `pendingVisit()`, `validatedAfterUndo()` |
| `src/ui/roll.js` | chiffres en rouleau : `rollHtml()` au rendu, `animateRolls()` après ; `rollStrip()` pur, testé |
| `src/ui/board.js` | dessin SVG de la cible aux couleurs réglementaires (marques rondes, carte des stats), `impactsFor()`, `markIcon()` ; géométrie et couleur des zones dans `src/engine/board.js` |
| `src/ui/table.js` | historique en tableau (pur, testé) : `legTable()` = colonnes par joueur, lignes par tour ; `cellView()` / `cellHtml()` = contenu d'une case (fléchettes, total, reste) |
| `src/ui/fit.js` | après chaque rendu : `data-fit` (compaction par paliers `fit1…n`), `data-shrink` (texte qui rapetisse pour tenir), `data-fit-same` (même palier pour tout un groupe) |
| `src/ui/mock.js` | données fictives (sommaire et tests seulement) : 5 joueurs (+1 archivé), 15 parties **jouées par le vrai moteur** (lanceur simulé, tirage reproductible) |
| `src/ui/avatars.js` | banque de 40 pictogrammes SVG (grille 48, trait 3, `currentColor`) rangés par thème (`ICON_GROUPS`, lot 6), 16 fonds (`AVATAR_COLOR_NAMES`, `colorIndex()`), initiales, avatar neutre du joueur supprimé, `avatarHtml()` |
| `src/ui/dom.js` | échappement, nombres et dates en français, pictogrammes d'interface, barre du haut |
| `src/ui/build.js` | version / tests / date / commit lus dans `<div id="build">` (rempli par le build) |
| `src/ui/screens/*.js` | un module par écran (accueil, joueurs, nouvelle partie, jeu, résultats, historique, stats, réglages, sommaire) |
| `assets/app.css` | styles des écrans ; **uniquement des jetons** de `theme.css` (vérifié par `tests/maquette.test.js`) |
| `manifest.webmanifest`, `sw.js` | PWA : deux orientations, plein écran ; service worker « réseau d'abord (3 s), copie sinon » |
| `tools/make-icons.mjs` | régénère les PNG d'icône depuis `assets/icon.svg` (poste avec Playwright ; PNG versionnés) |
| `tools/check-layout.mjs`, `tools/lib/layout.mjs` | test de chevauchement (aussi `tests/chevauchement.test.js`) |
| `tools/lib/app.mjs` | pilotage de la vraie appli pour les tests de parcours : saisie au pavé, lecture de la base, instantané de l'écran, création de joueurs |
| `tools/captures.mjs`, `tools/geste.mjs` | captures d'écran ; saisie au doigt en paysage (aussi `tests/geste.test.js`) |

## Adresses

`#/` accueil · `#/joueurs` · `#/joueur/<id|nouveau>` fiche · `#/avatars` banque · `#/nouvelle` · `#/jeu` ·
`#/manche` fin de manche · `#/fin` fin de partie · `#/historique` · `#/partie/<id>` détail · `#/stats/<id>` ·
`#/face/<joueur>/<adversaire>` face-à-face (lot 3) ·
`#/reglages` · `#/recadrage` (photo d'avatar) · `#/sommaire` (maquette seulement). `?maquette` dans l'adresse ouvre le
sommaire et ajoute, en haut à droite de chaque écran, la bascule de thème et le retour au sommaire (dans le menu pause
pendant une partie). Sans `?maquette` : la vraie appli, sur la base du téléphone ; l'appli installée s'ouvre sur
l'accueil.

## Écran de jeu (choix)

Deux mises en page rendues par `screens/game.js` selon `(orientation: landscape)` ; `app.js` redessine à la
rotation, l'état (`store.current`) ne bouge pas.

- **Hauteur fixe `100dvh`**, rien ne défile, zones sûres (`env(safe-area-inset-*)`) des quatre côtés.
  Vérifié en portrait 410 × 914 (appli installée), 410 × 866 (appli + navigation à 3 boutons), 410 × 760 (Chrome),
  410 × 712 (Chrome + 3 boutons), en paysage 914 × 410 et 860 × 410 ; et par le test de chevauchement (ci-dessous).
- **Rien ne se chevauche** (lot 1.2), quels que soient la taille de l'écran et les réglages de taille d'affichage et
  de police : hauteurs minimales (et non fixes) pour le bandeau, les cases, la finition, la bande des autres ; le
  haut de l'écran (`.toparea`, base 0) prend ce qui reste, le reste à faire garde 96 px au moins, et c'est le pavé
  qui cède en dernier (341 px, jusqu'à 250 px sur un très petit écran à grande police). `fit.js` rapetisse les textes
  qui débordent (reste, BUST, total, cases, finition, touches, pseudo jusqu'à 40 px puis « … »).
- **Reste à faire** : la zone du reste est un conteneur de taille (`container-type: size`) ; la ligne du haut (jeu,
  moyenne) est dans le flux, le nombre prend la hauteur qui reste (`min(44cqw, (100cqh − 21px) / 0,9)`, l'encre des
  chiffres de Martian Mono occupant 0,08 à 0,92 em de la ligne, marges négatives en conséquence) ; le pavé a une
  hauteur fixée par l'écran (`clamp(341px, 44dvh, 440px)`, touches ≥ 56 px). Chiffres mesurés (encre d'un « 0 ») :
  152 px de haut (914), 152 (866), 146 (760), 122 (712, aussi avec 8 joueurs) ; en paysage 133 (914 × 410) et
  120 (860 × 410). En paysage, la cible cède quelques pixels (`100vw − 490px`) sans descendre sous 44 % de la largeur.
- **Bandeau du joueur actif** (80 px au moins ; 72 / 66 px sur les petites hauteurs, 70 px en paysage, 60 en paysage
  bas) : aplat `--av-N` (couleur de fond de son avatar) et encre `--av-ink`, avatar 56 px cerclé, pseudo en Martian
  Mono étroite (`font-stretch: 75%`) de 46 px, réduit jusqu'à 40 px pour un pseudo long (capitales de 33 px au moins),
  puis « … ». Sous le pseudo : 3 carrés de 14 px (pleins = fléchettes lancées, encadré épais = la prochaine),
  « FLÉCHETTE n/3 » (ou « VOLÉE TERMINÉE », « BUST »), manche, manches gagnées. Si la ligne ne tient pas (`data-fit`),
  elle se compacte par paliers : manches gagnées en « 1/2 » encadré, « MANCHE 2 » en « M2 », carrés de fléchettes
  retirés, « FLÉCHETTE 2/3 » en « FL. 2/3 ». **Bande des autres joueurs neutre** (lot 1.3) : avatars sans fond
  (`avatarHtml(p, n, 'mono')`), aucune couleur de joueur ; le suivant, toujours en tête de bande, a un filet de 3 px en
  haut de sa case et « SUIVANT » sur la ligne du pseudo (une flèche si le pseudo serait coupé : palier `fit1` du
  pseudo). 5 à 8 joueurs : avatar au-dessus du reste, sans pseudo (le filet seul repère le suivant).
- **Accents** : une coupe « … » (`overflow: hidden`) coupe aussi en hauteur ; tout texte coupé a un interligne
  ≥ 1,24 (`.ell` : 1,3) pour garder les accents des capitales (É, È).
- Relecture par un second agent (point « à qui c'est de jouer ») : corrigé — accents coupés, compteur de fléchettes
  illisible de loin (carrés), joueur suivant peu visible (aplat), nom du suivant trop petit sous VALIDER (24 px +
  carré de sa couleur), annonce à peine plus grande que le bandeau (avatar au-dessus, pseudo jusqu'à 92 px).
  Laissé ouvert : couleurs d'avatar trop proches deux à deux (ardoise / graphite, sapin / pétrole) ; poids du pseudo
  face au reste (37 px contre 145 px).
- **Volée en attente** (`turn.js`) : la partie en cours garde `validated` = nombre de fléchettes à la dernière
  validation. La volée close attend si `lastEvent` vaut `visit_end` ou `bust` et `validated ≠ dartCount`. ANNULER
  ramène `validated` à `min(validated, longueur)`, pour qu'une fléchette rejouée remette la volée en attente.
  En portrait, VALIDER couvre la moitié haute du pavé ; le reste du pavé est éteint et hachuré, ANNULER reste actif.
  En paysage, VALIDER est le 3e bouton du bas et la cible s'estompe. **VALIDER** (lot 2) : aplat de la couleur du
  joueur qui vient de lancer (`.validate.go`, `--pc`, encre `--av-ink`), « VALIDER » seul sur une ligne, en grand
  (54 px en portrait, 28 px en paysage, rapetissé par `data-shrink` si la place manque) ; le joueur suivant n'est plus
  écrit dessus (il apparaissait deux fois) : il est repéré par « SUIVANT » dans la bande des autres. En portrait, la
  ligne sous les cases dit aussi « SUIVANT PSEUDO » (inchangée, lot 1.3). Contraste et couleurs : `tests/couleurs.test.js`.
- **Annonce** « À TOI, PSEUDO » : aplat de la couleur du joueur sur le haut de l'écran (bandeau + reste), avatar
  72 px au-dessus du pseudo (jusqu'à 92 px, ajusté au mot le plus long, 2 lignes au plus), 800 ms
  (`ANNOUNCE_MS`), puis le bandeau glisse depuis la gauche (280 ms). Aussi au début d'une manche (MANCHE SUIVANTE).
  Pas d'annonce en solo. Une saisie ou une pause pendant l'annonce l'arrête.
- **Chiffres en rouleau** (`roll.js`) : chaque nombre roulant a une clé (`r:manche:joueur` pour le reste,
  `t:rangVolée` pour le total, `o:manche:joueur` pour les autres) ; après chaque rendu, ceux dont la valeur a changé
  depuis le rendu précédent roulent (Web Animations, 300 ms), chiffre par chiffre, en passant par les chiffres
  intermédiaires. Un nouveau rendu remplace le précédent : rien n'attend l'animation. Réglage « Animations » ;
  coupé d'office avec `prefers-reduced-motion` (classe `still` sur `<html>`).
- **Cible** (`board.js`, lot 1.2) : couleurs d'une cible réglementaire, les mêmes en sombre et en clair (voir DA) ;
  anneaux élargis (0,15 du rayon, voir moteur). **Marques rondes** : disque clair cerclé de sombre, numéro 1, 2, 3
  (volée en cours ou volée choisie) ; deux marques trop proches sont écartées juste assez pour rester lisibles.
  Petit point sombre cerclé de clair : volées précédentes du joueur dans la manche (cible agrandie en vue MANCHE et
  fins de manche seulement). Portrait : petite cible de 104 px (92 / 84 px sur les petites hauteurs) à droite des
  3 cases, **avec la volée en cours seule** (vidée à chaque nouvelle volée) ; un appui ouvre la cible agrandie :
  bascule **VOLÉE / MANCHE**, légende, lien vers l'historique de la partie.
- **Saisie sur la cible (paysage)** : `pointerdown` sur la cible → loupe carrée de 150 px (×2,5, réticule), nom de
  la zone en gros au-dessus ; placée en haut à gauche du doigt (la main vient d'en bas à droite), franchement à
  gauche si la place manque en haut ; `pointermove` ajuste, `pointerup` enregistre `segmentAt(x, y)` avec
  `pos: [x, y]` ; hors de la cible : rien, message « HORS CIBLE · RIEN N'EST COMPTÉ » 1,5 s. `touch-action: none`.
  Mesuré à 914 × 410 : cible de 398 px, anneaux triple et double de 25 px, T20 = 25 × 30 px, D20 = 25 × 49 px,
  50 = 25 px de diamètre ; dans la loupe, tout est 2,5 fois plus grand. La cible de saisie montre, comme la petite,
  la volée en cours seule. En paysage, « SUIVANT » sous la volée est retiré (le suivant est dans la bande des autres
  et sur VALIDER). Geste vérifié par `tests/geste.test.js` (10 zones, 914 × 410 et 640 × 360).
- **Historique en tableau** (lot 1.2), dans la feuille « Partie en cours » (`ui.panel = 'history'`) comme dans le
  détail d'une partie terminée (`gameLog()` dans `screens/history.js`, données par `legTable()`) : pour chaque
  manche, une colonne par joueur dans l'ordre où ils lancent dans cette manche (avatar et pseudo en tête), une ligne
  par tour (numéro en tête de ligne). **Case** (lot 1.3, `cellHtml()` de `table.js`) : les fléchettes du tour en
  premier (« T20 · 5 · 1 », « 0 » pour un raté), puis le total de la volée en gros, puis le reste après la volée en
  petit ; bust : texte rouge, filet rouge à gauche, fléchette fautive barrée, « BUST » et le reste inchangé ;
  finition : vidéo inverse, « GAGNÉ ». Les fléchettes ne sont jamais coupées : si la ligne déborde, elle passe par les
  paliers de `.ds` (séparateurs resserrés, puis deux lignes sans séparateur, puis plus petit), le même pour toutes les
  cases d'un tableau (`data-fit-same`) ; la case grandit en hauteur (66 px au moins). En cours : la
  volée commencée a une case en pointillés (« 2/3 », « À JOUER ») et le numéro du tour en cours est en vidéo
  inverse. Toucher une case l'entoure et montre sous le tableau ses 3 fléchettes et leur place sur la cible. Colonnes
  de 74 px au moins (pseudos d'en-tête coupés en « … » à 8 joueurs : accepté, l'avatar identifie le joueur) : à 5 joueurs et plus, le tableau défile de côté, la colonne des tours reste fixe. Fermer remet
  l'écran tel quel.
- Bust : toute la zone du reste passe en aplat rouge (`.alert`) avec « BUST / RESTE n » ; les fléchettes
  restent visibles dessous (la fautive barrée).
- D / T armés : touche en vidéo inverse, préfixe D / T sur chaque nombre, trame hachurée sur la grille ;
  T grise le 25. Retoucher D / T désarme.
- Fin de manche / de partie : écrans séparés, avec la cible de la volée gagnante et « ANNULER LA DERNIÈRE
  FLÉCHETTE » (retour en jeu, volée de nouveau ouverte).
- REVANCHE : mêmes réglages, le premier lanceur passe au joueur suivant.
- Mode nuit : calque `multiply` de `--night` sur toute la page (comme Grafit), seulement en sombre.

## Réglages : vibrations et diagnostic (lot 1.2)

- **Lot 2 : sur le Pixel 10 Pro de Guillaume, rien ne vibre**, même avec TESTER LA VIBRATION (appli installée, retour
  haptique activé). On ne cherche pas plus loin côté web : appels et bouton de test gardés ; **le lot 5 passera par le
  vibreur natif d'Android via la coquille APK** (`Vibrator` / `VibrationEffect`, appelé par la page à travers une
  interface Java de la WebView ; `buzz()` de `nav.js` est le seul point d'appel à rebrancher).
- **TESTER LA VIBRATION** (dans le clic, donc avec un geste de l'utilisateur, même si le réglage est sur NON) : dit
  ce qui s'est passé. FONCTION ABSENTE (pas de `navigator.vibrate`), REFUSÉE (`vibrate` a répondu `false` : page pas
  encore touchée, onglet caché), ENVOYÉE (demande transmise : si rien ne vibre, c'est le téléphone).
- Causes trouvées pour « pas de vibrations » : l'appel est bien fait pendant un geste (sauf à la toute première
  touche d'une page rechargée en pleine partie : Chrome exige que la page ait déjà été touchée), le réglage vaut
  OUI par défaut ; mais Chrome sur Android ne vibre pas quand le téléphone est en mode silencieux, et Android coupe les
  vibrations des pages web quand le retour haptique est désactivé (Réglages Android › Son et vibreur › Vibreur et
  retour haptique). Impulsion par fléchette portée de 12 à 25 ms (12 ms se sent à peine). **L'APK du lot 5 utilisera
  le vibreur natif d'Android** (`Vibrator`, avec ses attributs d'usage), plus fiable.
- **Diagnostic** en bas des Réglages, avec COPIER : orientation détectée (et `screen.orientation.type`), taille de la
  fenêtre en px CSS, rapport de pixels, taille de police effective (hauteur rendue d'un texte de 100 px : 100 % sans
  agrandissement), mode d'affichage (appli installée plein écran / onglet), version.

## Rotation de l'appli installée (lot 1.2)

Le manifeste est en `orientation: any` depuis le lot 1.1 et aucun code ne verrouille l'orientation. Une appli
installée avec l'ancien manifeste (« portrait ») garde son orientation tant que Chrome n'a pas régénéré l'appli
(vérification au plus une fois par jour, au lancement, en ligne, et parfois bien plus lente) : **la désinstaller puis
la réinstaller depuis Chrome** (menu ⋮ › Installer l'appli / Ajouter à l'écran d'accueil). L'identifiant (`id: "./"`)
ne change pas, pour qu'une réinstallation reste la même appli ; le build ajoute `?v=version-commit` à l'adresse du
manifeste pour que Chrome relise toujours le dernier.

## Test de chevauchement (lot 1.2)

`tests/chevauchement.test.js` (et `node tools/check-layout.mjs`) ouvre chaque écran et chaque état du sommaire
(`SCENES`), sur la grille portrait 360/384/410/430 × 640/712/800/866/930, paysage 640×360, 740×360, 800×384, 860×410,
914×410, 930×430, police 100 / 115 / 130 %, sombre et clair, et vérifie : aucune boîte de texte (encre réelle, mesurée
au canevas) ni élément visible (filet, fond, image, dessin) n'en recouvre un autre hors parent / enfant ; rien ne sort
de l'écran (côtés ; bas aussi sur l'écran de jeu) ; aucun texte coupé sans « … » ; pas de défilement de côté.
Les calques voulus portent `data-layer` (feuilles, annonce, loupe, VALIDER sur le pavé, barres collantes du haut et
du bas) : ce qu'ils couvrent n'est pas comparé. La police agrandie est simulée en multipliant la taille calculée de
chaque élément qui fixe la sienne, puis `fit.js` repasse. En CI (`CI=true`) : grille complète ; sur un poste : grille
réduite (`STRELA_GRILLE=complete` pour tout).

## Test des couleurs (lot 1.3)

`tests/couleurs.test.js` ouvre les états de jeu du sommaire (portrait 410 × 914 et paysage 914 × 410, sombre et
clair) et relève les couleurs calculées de chaque élément visible (fond, texte, filets, ombres, contour, remplissage
SVG) : aucune ne doit être la couleur d'avatar d'un autre joueur que celui du bandeau. Puis VALIDER, pour une volée en
attente lancée tour à tour par 8 joueurs aux 8 couleurs : fond = couleur du lanceur, contraste du texte ≥ 4,5:1,
« VALIDER » suivi de « suivant : … » ; en solo, « VALIDER » seul.

## Joueurs : archiver ou supprimer

Fiche joueur, section « Archiver ou supprimer ». SUPPRIMER LE JOUEUR ouvre une confirmation (bandeau rouge `.alert`)
qui chiffre les conséquences (parties gardées et anonymisées, parties jouées seul effacées). Joueur de la partie en
cours : « SUPPRESSION IMPOSSIBLE », avec un lien vers la partie. Effet : `deletePlayer()` (`store.js` →
`src/engine/players.js`). Le joueur supprimé s'affiche « Joueur supprimé », avatar neutre (filet et barre oblique).

## Sommaire de maquette (`?maquette`)

États fabriqués avec le vrai moteur (`src/ui/screens/sommaire.js`, objet `SCENES`) : D armé, T armé, volée en
attente de validation (3 fléchettes à 2, 4 et 8 joueurs — `volee-8` prend en option le rang de la volée, donc du
lanceur : `__strela.scene('volee-8', k)` —, bust, solo), annonce « À TOI » (figée), petite cible au 1er et au 2e tour, cible
agrandie (VOLÉE, MANCHE), cible seule, manches gagnées (premier à 3), historique de la partie en cours, historique à
2 joueurs (ratés, bust ouvert, finition), à 8 joueurs (en cours ; terminé, finition ouverte), finition proposée, fin de manche, fin de partie, 8 joueurs, pseudo très long,
joueur seul, pause, confirmation d'abandon, suppression d'un joueur (confirmation, refus pendant une partie, partie
avec un joueur supprimé), paysage (saisie sur la cible, loupe figée sur T20, volée en attente), aucun joueur,
historique vide, données rétablies. Lot 2 : accueil au premier lancement, REPRENDRE une fin de manche ou une fin de
partie, nouvelle partie avec une partie en cours, fiche avec avatar photo, photo refusée, recadrage (×1 et ×2,5),
avatars photo en jeu. Les états paysage s'affichent en paysage : tourner le téléphone.

## Enregistrement sur le téléphone (lot 2)

- **Base** `strela` (IndexedDB), module `src/data/db.js` sans DOM. Versionnée : `MIGRATIONS[i]` passe de la version i
  à i + 1 ; à l'ouverture, les migrations manquantes sont jouées dans l'ordre, dans la transaction de mise à niveau
  (tout ou rien). Ajouter une version = ajouter une fonction en fin de liste, sans toucher aux précédentes ni effacer
  de données. Version actuelle : **1** (magasins `players`, `games`, `settings`). Une base plus récente que l'appli
  (retour à une vieille version) n'est pas touchée : l'appli le dit (diagnostic, pied de l'accueil « NON ENREGISTRÉ »).
- **Forme** (celle de la maquette) : joueur `{ id, name, avatar: { kind, icon?, color, photo? }, archived }` ;
  partie `{ id, startedAt, endedAt, config, darts[], validated, abandoned }`, fléchette `{ segment, multiplier, pos? }` ;
  **la partie en cours est celle dont `endedAt` vaut `null`** ; réglages : `display` `{ theme, night, vibrate, anim }`,
  `lastSetup` (derniers réglages de partie), `storage` (réponse à la demande de stockage persistant). `ui` (état
  d'affichage : D/T armé, panneaux, vue de la cible) n'est jamais enregistré.
- **Écritures** : `store.js` garde tout en mémoire (l'écran se dessine sans attendre) et écrit chaque changement par
  `write(ops)` : une transaction par changement, durabilité `strict`, exécutées dans l'ordre. Partie en cours écrite
  entière à chaque fléchette, ANNULER, VALIDER et MANCHE SUIVANTE (`validated` = nombre de fléchettes validées ; il
  sert aussi à la fin de manche : tant qu'elle n'est pas passée, une reprise y revient). Une fermeture brutale ne
  perd au plus que l'écriture en cours. Suppression d'un joueur : fiche, parties anonymisées, parties seul effacées et
  derniers réglages dans **une seule transaction** (`deletionOps()`).
- **Démarrage** : `openStorage()` relit tout avant le premier affichage. Partie illisible (ne doit pas arriver) :
  gardée dans la base, pas affichée, comptée dans le diagnostic. Réglages : la base fait foi ; thème et mode nuit sont
  recopiés dans `localStorage` (lus par `index.html` avant l'affichage, pas d'éclair de couleur) ; au premier lancement,
  les réglages de la maquette (localStorage) passent dans la base.
- **Stockage persistant** : `navigator.storage.persist()` demandé au lancement tant qu'il n'est pas accordé (Chrome
  répond sans rien demander à l'utilisateur ; une appli installée l'obtient en général). Résultat dans la ligne de
  diagnostic des Réglages (« stockage persistant » / « non persistant ») avec la version de la base et son contenu.
- **Mise à jour de l'appli** : le service worker ne touche qu'à ses copies de fichiers (caches `strela-…`), jamais à la
  base. Si une version plus récente ouvre la base pendant qu'une ancienne page est ouverte, l'ancienne ferme sa
  connexion (pas de blocage) et se recharge. Testé de bout en bout : `tests/miseajour.test.js`.
- **Sommaire de maquette** (`?maquette`) : n'ouvre jamais la base ; données fictives en mémoire ; ne réécrit pas les
  réglages. `mock.js`, `maquette.js` et `sommaire.js` sont chargés à la demande (import dynamique), jamais par la vraie
  appli (vérifié par `tests/maquette.test.js`). Lien depuis les Réglages ; « Quitter la maquette » en bas du sommaire.

## Partie de bout en bout (lot 2)

- **Premier lancement** (aucun joueur) : l'accueil montre « BIENVENUE » et CRÉER LES JOUEURS en tête.
- **Accueil** : partie en cours → **REPRENDRE** en tête (aplat), NOUVELLE PARTIE en dessous. REPRENDRE va où l'on
  s'était arrêté (`resumeRoute()`) : jeu (joueur, fléchettes de la volée, volée en attente, bust en attente), fin de
  manche pas encore validée, ou fin de partie pas encore rangée (« PARTIE TERMINÉE · X GAGNE »).
- **Nouvelle partie** : derniers réglages repris (enregistrés). Si une partie est en cours, un encadré le dit : LANCER
  l'abandonne (elle reste dans l'historique, « abandonnée »), avec un lien pour la reprendre.
- **Abandon** (menu pause) : partie rangée `abandoned: true`, fléchettes comptées dans les moyennes, aucune victoire.
  Partie sans aucune fléchette : oubliée. REVANCHE et ACCUEIL (fin de partie) rangent la partie terminée.
- **Écran allumé** pendant le jeu et la fin de manche (Wake Lock), repris au retour dans l'appli (`visibilitychange`),
  relâché en quittant (vérifié avec un verrou simulé : `tests/parcours.test.js`).
- **Joueurs** : création, modification, archivage, **RÉACTIVER directement dans la liste** (et sur la fiche),
  suppression (refusée pendant la partie du joueur).
- **Photo d'avatar** : boutons PHOTO (`capture="user"` : appareil photo) et GALERIE (`accept="image/*"` : sélecteur
  d'images d'Android). Fichier refusé avec un message clair : plus de 20 Mo (« Photo trop lourde : 23,4 Mo, 20 Mo au
  plus »), pas une image, image illisible. Sinon : décodée (orientation EXIF comprise), réduite à 1600 px de côté pour
  le travail, puis **écran de recadrage** : cadre carré = l'avatar exact ; glisser pour cadrer, pincer pour zoomer
  (×1 à ×6, autour du point pincé), − / + et molette aussi ; ANNULER / VALIDER. VALIDER garde un JPEG 256 × 256
  (~15–30 ko, `data:` URL dans `avatar.photo`). À l'affichage, la photo passe par une adresse `blob:` créée une fois
  (pas de recopie de l'image dans le HTML de chaque écran). En jeu, la photo d'un autre joueur est en gris
  (`.av.mono img`, `grayscale(1)`), comme les pictogrammes.
- **Historique et stats** lisent les vraies parties avec les écrans existants (vérification fine des chiffres au lot 3).

## Tests du lot 2

| Fichier | Ce qui est vérifié |
|---|---|
| `tests/db.test.js` | formes des enregistrements, séparation partie en cours / closes, opérations de suppression, ordre des migrations ; calculs du recadrage |
| `tests/stockage.test.js` | dans Chromium : écriture et relecture, migrations (données gardées, transformation, base plus récente refusée), suppression tout ou rien (une opération invalide annule tout), partie en cours après rechargement, nouvelle version ouverte ailleurs |
| `tests/parcours.test.js` | vraie appli : premiers joueurs ; rechargement **en milieu de volée, volée en attente, juste après un bust, après ANNULER, fin de manche** (écran et base identiques) ; REPRENDRE depuis l'accueil ; abandon ; 501 à 2 joueurs jusqu'au bout puis retrouvée case par case dans l'historique ; REVANCHE ; archivage, réactivation, suppression ; écran allumé |
| `tests/photo.test.js` | image test chargée par le sélecteur, pincer, zoom, glisser, VALIDER : JPEG 256 × 256 du bon carré, en couleur hors jeu, en gris en jeu ; trop lourde, pas une image, abîmée |
| `tests/miseajour.test.js` | version A installée (service worker, `localhost`) avec une partie en cours, puis version B avec une base en version 2 : rien de perdu, l'ancienne page se recharge, le nouveau service worker n'efface que l'ancien cache |

## Lot 3 : corrections de jeu, historique, stats, sauvegarde

- **A. Saisies parasites** : touches du jeu au relâcher (voir en tête). Marge basse du jeu `--gesture-bottom` =
  `max(env(safe-area-inset-bottom), 16px)` en portrait et en paysage : la page web ne peut pas mesurer la zone des
  gestes d'Android (en plein écran avec la navigation par gestes, l'encart du bas vaut souvent 0) ; l'APK (lot 5)
  pourra lire `getMandatorySystemGestureInsets()`. Saisie sur la cible (paysage) : un `pointercancel` retire la loupe
  et ne compte rien (c'était déjà le cas, maintenant testé). Tests : `tests/saisie.test.js` (vrais événements tactiles :
  appui puis pointercancel, appui puis glissé vers le haut, appui-relâcher normal, VALIDER, cible).
- **B. Supprimer une partie** : détail d'une partie (SUPPRIMER CETTE PARTIE), liste de l'historique (appui long →
  sélection, cases à cocher, TOUTES / AUCUNE, SUPPRIMER (n)), menu pause (SUPPRIMER LA PARTIE, pour les essais,
  distinct d'ABANDONNER) ; chaque fois une confirmation. Une seule transaction (`deleteGames()` / `deleteCurrent()`
  de `store.js`, `gameDeletionOps()` de `db.js`) ; les joueurs (et leurs photos) ne sont jamais touchés ; les stats se
  recalculent d'elles-mêmes. Test : `tests/suppression.test.js`.
- **C. Face-à-face** (`#/face/<joueur>/<adversaire>`, depuis les stats) : du point de vue du joueur dont on regarde les
  stats, les deux avatars et pseudos face à face, le bilan en toutes lettres (« 7 VICTOIRES · 3 DÉFAITES ») et en
  manches, puis les parties communes (date, GAGNÉ / PERDU / GAGNÉE PAR …, manches, moyenne de chacun), les abandonnées
  à part. Rien ne repose sur la couleur. Calcul : `faceToFace()` de `src/engine/stats.js` ; définitions :
  [statistiques.md](statistiques.md).
- **D. Panneau cible + historique** (`ui.panel = 'board'`) : un seul panneau, ouvert par la petite cible comme par
  HISTORIQUE DE LA PARTIE. En haut, la cible en grand (VOLÉE / MANCHE), collée pendant que le tableau défile dessous ;
  le tableau de la partie, manche en cours d'abord. Un appui sur une case montre ses fléchettes sur la cible
  au-dessus. En paysage : cible à gauche, tableau à droite. Dans ce panneau, les avatars du tableau sont neutres (une
  seule couleur de joueur en jeu).
- **E. Cases de la volée** : chaque case vide montre une fléchette dessinée (`DART_ICON` de `game.js`, trait, angles
  droits), remplacée par le score une fois tirée. Finition jouable : chaque case vide porte en plus, en atténué, le
  segment conseillé pour cette fléchette (T20 · T20 · D20 pour 140), recalculé après chaque fléchette. L'ancienne ligne
  FINITION faisait double emploi : retirée (décidé sur captures) ; la ligne sous les cases ne sert plus qu'à
  « SUIVANT PSEUDO » quand une volée attend VALIDER (gardé, décision du lot 2). Pareil en paysage.
- **F. Annonces vocales** (`feedback.js`, réglage « Annonces vocales », OUI par défaut) : total de chaque volée
  (« 140 », lu « cent quarante » par la voix française), « Bust », « PSEUDO, il reste 40 » quand un joueur commence son
  tour (à VALIDER) avec une finition jouable, « Manche, PSEUDO ! », « Partie, PSEUDO ! », « Cent quatre-vingts ! »
  appuyé (plus lent, plus aigu). Une annonce part après le rendu et coupe la précédente (`cancel()`). Réglages : la voix
  trouvée, ou un encadré si aucune voix française n'est installée (avec le chemin dans les réglages d'Android) ;
  TESTER LA VOIX.
- **G. Célébrations** (`celebrate()` de `game.js`, `ui.cele`) : bandeau en haut de l'écran, gradué : 100+ discret
  (vidéo inverse, 1,2 s), 140+ plus haut à la couleur du joueur (1,4 s), 180 sur la moitié haute de l'écran, chiffres
  géants et filets obliques (1,6 s) ; chaque finition (vidéo inverse, ou couleur du joueur si 100 ou plus), sur l'écran
  de fin de manche ou de partie. Jamais le rouge (bust). `pointer-events: none` : la saisie continue dessous, et le
  premier appui le ferme. Sans animation si Animations = NON ou si le téléphone demande moins d'animations.
- **H. Sons** (`feedback.js`, réglage « Sons », OUI par défaut) : clic court à chaque fléchette (plus aigu pour un
  double, double clic pour un triple, sourd pour un 0), sons distincts pour bust, VALIDER, finition, 180, ANNULER.
  Générés par Web Audio sur l'horloge audio : rien n'attend. TESTER LES SONS. Ils remplacent les vibrations (sans effet
  en web sur le Pixel) jusqu'à l'APK.
- **I. Corriger une fléchette** (panneau D, partie en cours) : sous la cible, les 3 fléchettes de la volée montrée ;
  un appui ouvre le sélecteur (S / D / T, 1 à 20, 25, 50, 0, ou un appui sur la zone de la cible au-dessus). Le moteur
  (`src/engine/correct.js`, `correctDart()`) remplace la fléchette et recalcule toute la partie ; la correction n'est
  acceptée que si chaque fléchette suivante reste au même joueur, dans la même volée et la même manche, et que la
  partie en est au même point. Sinon : « cette correction change le déroulé de la partie : utilise ANNULER », rien
  n'est modifié. Avant d'appliquer : « T20 → T19 · Volée : 180 → 177 · Reste de PSEUDO : 221 → 224 » (ou le reste à la
  fin d'une manche précédente), CORRIGER / NON. Enregistrée comme une fléchette normale. Tests : `tests/correct.test.js`
  (simple, refusée car bust, volée en cours, manche précédente) et `tests/panneau.test.js` (vraie appli).
- **J. Sauvegarde** (Réglages › Sauvegarde, `src/data/backup.js`) : EXPORTER = `strela-AAAAMMJJ-HHMM.json` (joueurs avec
  photos, parties dont celle en cours, réglages `display` et `lastSetup`, version du format), proposé au menu de
  partage d'Android quand le téléphone accepte ce type de fichier (`navigator.canShare`), téléchargé sinon. IMPORTER :
  fichier lu et vérifié en entier (format, version, chaque joueur, chaque partie rejouée par le moteur) ; refusé avec
  un message clair sinon (version future : « mets l'appli à jour »), sans rien toucher. Aperçu (date, joueurs, parties),
  puis REMPLACER TOUT ou FUSIONNER (par identifiant, sans doublon ; ce qui existe ici est gardé ; une partie en cours
  de la sauvegarde va dans l'historique, abandonnée, si une partie est déjà en cours ici), avec confirmation. Une
  seule transaction (`{ store, clear: true }` ajouté à `write()`, pas de changement de schéma : base toujours v1).
  Tests : `tests/backup.test.js` (format, refus, fusion) et `tests/sauvegarde.test.js` (export téléchargé, base
  effacée, import, base identique ; fusion sans doublon ; version future refusée).
- **K.** « SUIVANT PSEUDO » sous les cases en portrait : gardé. LANCER pendant une partie en cours : vraie confirmation
  « ABANDONNER LA PARTIE EN COURS ? » dans la barre du bas (NON / ABANDONNER), et un rappel discret en haut avec
  REPRENDRE.
- **L. Chiffres vérifiés** : `tests/chiffres.test.js` joue trois parties scriptées (bust, abandon, joueur supprimé) dans
  la vraie appli et compare l'historique et chaque statistique à un calcul à la main ; aucun écart trouvé.
  Définitions : [statistiques.md](statistiques.md). Correction au passage : la légende de la cible des fins de manche
  et de partie (les pastilles prenaient la taille de la cible).

## Lot 4 : finitions

- **Titre STRELA et rouge d'accent** (`screens/home.js`) : titre en lettres latines partout (accueil, `<title>`,
  manifeste « Strela »). Deux variantes au sommaire (`accueil-bande`, `accueil-filet`, `accueil-filet-reprendre`),
  `setHomeVariant()` ; l'appli garde **A « bande »** (choix et raisons : direction-artistique.md). Classes
  `.btn.accent` (aplat rouge, `--red-ink`) et `.btn.accent-line` (filet rouge) : accueil et écran de secours seulement.
- **Finition au double préféré** : fiche joueur, section FINITION (`finishHtml()` de `screens/players.js`) : grille
  des 10 doubles les plus joués (D20 par défaut), ÉVITER LE BULL oui / non, et quatre exemples (41, 50, 76, 110)
  recalculés à chaque choix. Enregistré dans le joueur (`checkout: { double, avoidBull }`), **base en version 2** :
  la migration ajoute les valeurs par défaut à chaque joueur (`MIGRATIONS[1]` de `db.js`, rien d'autre ne change ;
  testé par `tests/stockage.test.js`). La sauvegarde garde le format version 1 : une sauvegarde sans préférences
  prend les valeurs par défaut à l'import. En jeu, les cases vides conseillent la route du joueur qui lance
  (`suggestCheckout(…, player.checkout)`). Règle de choix : moteur-x01.md. Tests : `tests/checkout.test.js` (41, 170,
  50 avec et sans bull, raté du triple, existence inchangée), `tests/finition.test.js` (vraie appli : fiche, base,
  rechargement, conseils de deux joueurs différents).
- **Écrans vides** : chaque écran vide dit ce qui manque et propose l'action utile. Stats sans partie : VOIR DEPUIS
  TOUJOURS (s'il a joué avant) ou NOUVELLE PARTIE ; face-à-face sans partie commune : VOIR DEPUIS TOUJOURS ou JOUER UNE
  PARTIE ENTRE EUX (nouvelle partie préparée avec les deux joueurs) ; face-à-face d'un joueur inconnu : retour aux
  stats ; nouvelle partie quand tous les joueurs sont archivés : VOIR LES JOUEURS (RÉACTIVER) ou CRÉER UN JOUEUR.
  Inchangés (déjà clairs) : aucun joueur, historique vide, import refusé, photo refusée.
- **Problèmes d'enregistrement** (`storageIssue()` / `resaveAll()` de `store.js`, `storageBanner()` de
  `screens/settings.js`) : encadré sur l'accueil, en tête des Réglages et du menu pause. Base inaccessible
  (« DONNÉES NON ENREGISTRÉES », RECHARGER), base d'une version plus récente (RECHARGER), stockage plein
  (`QuotaExceededError`, « STOCKAGE PLEIN ») ou écriture refusée : RÉESSAYER réécrit tout ce qui est en mémoire en une
  transaction, EXPORTER enregistre la sauvegarde (puis Réglages). L'écran garde toujours l'état en mémoire : rien de ce
  qui est affiché n'est perdu. `db.write()` renvoie l'erreur de l'opération qui a échoué (avant : celle de l'annulation).
- **Écran de secours** (`src/ui/rescue.js`, script classique chargé avant l'appli) : une erreur de programmation non
  rattrapée (événement `error`, promesse rejetée par un `TypeError`, `ReferenceError`…), une erreur pendant le rendu
  (`render()` l'attrape), ou un démarrage qui n'aboutit pas en 10 s (module introuvable) remplacent l'appli par un écran
  STRELA : « UNE ERREUR INATTENDUE », RECHARGER, EXPORTER LA SAUVEGARDE, détail de l'erreur. L'export relit la base
  telle qu'elle est sur le disque (sans la créer ni la mettre à niveau), sinon ce que l'appli a en mémoire
  (`window.__strelaExport`) ; même format que la sauvegarde (IMPORTER le relit). Les refus ordinaires du navigateur
  (partage annulé, autorisation refusée) ne déclenchent rien. Au sommaire : `#/secours` (scène `secours`).
- Nouvelles scènes du sommaire : `accueil-bande`, `accueil-filet`, `accueil-filet-reprendre`, `fiche-finition`,
  `finition-preferee` (aussi dans `tests/couleurs.test.js`), `secours`, `stats-vide`, `face-vide`,
  `nouvelle-archives`, `base-inaccessible`, `base-recente`, `stockage-plein`, `stockage-plein-jeu`.
- Tests : `tests/secours.test.js` (erreur dans un gestionnaire → écran de secours, export relu de la base et accepté
  par l'import, RECHARGER reprend la partie ; module en erreur → écran de secours ; stockage plein simulé → alerte,
  RÉESSAYER ; base inaccessible → alerte).

## Lot 5 : APK Android

Détail de la coquille, de la passerelle et de la chaîne de publication : [android.md](android.md). Côté page :
`src/ui/native.js` (passerelle, repli web), `src/ui/back.js` (retour d'Android), `buzz()` / `keepAwake()` de nav.js,
`say()` / `voiceInfo()` de feedback.js, EXPORTER et section « Appli Android » de settings.js, premier lancement de
l'APK dans home.js (scène `premier-lancement-apk`). Pas de service worker dans l'APK. Tests : `tests/passerelle.test.js`.

## Lot 6 : icône, avatars, mise à jour, À propos

- **Avatars** : 16 fonds (`--av-0` … `--av-15`) et 40 pictogrammes, banque rangée par thème (`ICON_GROUPS` :
  Tir et jeu, Espace, Animaux, Bar et objets), étiquettes `data-shrink` (police à 130 %). Fiche : 16 nuanciers, 4 par
  ligne. Indice de fond ramené dans 0 … 15 par `colorIndex()` (graphite par défaut). Scènes : `banque-carabine`,
  `fiche-fonds` ; `volee-8` prend un rang `k` de 0 à 15 (k ≥ 8 : les 8 joueurs sur les fonds 8 à 15), et
  `tests/couleurs.test.js` fait passer VALIDER par les 16 fonds.
- **Recherche de mise à jour automatique** (APK « github ») : `app.js` appelle `autoCheckUpdate()` de la passerelle
  une fois par lancement, au premier écran hors partie (`/jeu`, `/manche`, `/fin`, `/recadrage` exclus), si le
  réglage `autoUpdate` (OUI par défaut, base et `strela.autoUpdate`) le permet ; la coquille n'interroge GitHub qu'une
  fois par 24 h et garde le résultat (`Updater.java`). Repère `updateBadge()` (settings.js) : accueil et haut des
  Réglages, « MISE À JOUR vX.Y.Z DISPONIBLE », mène à la section Appli Android (`data-reveal`). Rien n'est téléchargé
  sans INSTALLER. Variante play : `hasUpdater()` faux (fonctions absentes de la passerelle) : ni bouton, ni repère, ni
  réglage ; « Version Google Play : les mises à jour arrivent par le Play Store. »
- **Retour prédictif** (Android 16) : après chaque rendu, `nativeBackHandled(backHandled())` (back.js) dit à la
  coquille si la page a quelque chose à faire du retour (faux seulement à l'accueil sans rien d'ouvert, et sur
  l'écran de secours) ; la coquille retire alors son rappel et Android joue son animation de sortie.
- **À propos** (`#/apropos`, `screens/about.js`, depuis Réglages › À PROPOS DE STRELA) : version, variante (web,
  Appli Android · GitHub, Appli Android · Google Play), paquet, tests, build, confidentialité (résumé + lien vers
  `confidentialite.html` ; dans l'APK, l'adresse publique, ouverte dans le navigateur), licences (Martian Mono, OFL,
  texte lisible dans l'appli ; AndroidX, Apache 2.0), contact (`strela.contact` de package.json, rempli au build ;
  « [E-MAIL DE CONTACT] » tant qu'il est vide). Scènes : `apropos-apk`, `apropos-play` ; adresse `#/apropos`.
- Scènes de mise à jour : `maj-disponible` (accueil), `reglages-maj`, `reglages-maj-telechargement`, `reglages-play`.
- Tests : `tests/passerelle.test.js` (variante github : recherche au lancement, pas en partie, réglage, repère, retour
  prédictif, À propos ; variante play : rien de la mise à jour), `tests/android.test.js`, `tests/icone.test.js`,
  `tests/play.test.js`.

## Lot 7 : soirée (voyelles, classement, verres)

- **Voyelles qui tombent** (`src/ui/vowels.js`) : quand le joueur montré au bandeau s'appelle Tsia (casse, accents et
  espaces ignorés), `app.js` met chaque voyelle de l'écran de jeu (y compris Y et voyelles accentuées ; dessins SVG
  exclus) dans un `span.vw`. À la première vue d'une volée (`vowelKey()` : partie + rang de la volée, la volée en attente
  garde la clé qu'elle avait ouverte), chaque voyelle visible est doublée dans un calque fixe `#vfall` hors de `#app`
  (pas d'appui capté, coupé au bord de l'écran) et tombe (léger décrochage, puis chute en accélérant, rotation et dérive
  au hasard, 0,85 à 1,45 s, départs étalés sur 0,65 s) ; l'originale garde sa place puis disparaît (le mot se resserre).
  Aux rendus suivants de la même volée, les voyelles sont retirées d'emblée et la mise à l'échelle refaite. Animations
  coupées : retirées d'emblée. Au joueur suivant (VALIDER), elles reviennent. Scènes `tsia`, `tsia-volee`.
- **Ordre tiré au sort** : Nouvelle partie › TIRÉ AU SORT / DANS CET ORDRE (tiré par défaut ; `lastSetup.shuffle`).
  `startGame` mélange (Fisher-Yates, `crypto.getRandomValues`) l'ordre de la partie seulement ; « À TOI, PSEUDO »
  annonce le premier. REVANCHE garde la rotation d'un cran (pas de nouveau tirage) et les préférences.
- **Joueur en tête** (`leader`) : son reste en vidéo inverse dans la bande des autres ; s'il lance, « EN TÊTE » en vidéo
  inverse de l'encre dans la ligne du bandeau (« 1ER » dès le palier 1, retiré au palier 5). Scènes `en-tete`,
  `en-tete-autre`.
- **Célébrations des nuls** (`flop`) : bandeau `.cele.nul` (vidéo inverse, chiffre qui tangue), textes « BRAVO ! ZÉRO
  POINT », « QUEL TALENT », « BUST · ON APPLAUDIT », « VOLÉES NULLES D'AFFILÉE » ; son `flop` (trombone triste) ;
  annonce moqueuse (`SPEECH.flop`) à la place du total. Un 100+ l'emporte. Scènes `nul-zero`, `nul-bas`, `nul-bust`,
  `nul-serie`.
- **Jouer jusqu'au bout** : Nouvelle partie › Jouer jusqu'au bout (NON par défaut, montré à partir de 3 joueurs ;
  `lastSetup.playOn`, `config.playOn`). Une place gagnée est une volée qui attend VALIDER (`pendingVisit` : événement
  `placed`) ; bandeau « FINITION » pour le gagnant, « FINI · PLACE » ensuite ; annonce « Partie, X ! » puis « X,
  deuxième ! »… Le bandeau du joueur montre « 1ER / 2E… » ; dans la bande des autres, un joueur fini montre sa place et
  est sauté (« SUIVANT » aussi). Scènes `jusquau-bout`, `jusquau-bout-place`.
- **Fin de partie** : tableau « Classement » dans l'ordre de `standings` (place à la place de l'avatar) ; encart « LE
  DERNIER PAIE SA TOURNÉE » (vidéo inverse) sous le vainqueur, « DERNIERS À ÉGALITÉ : ILS PARTAGENT LA TOURNÉE » en cas
  d'égalité ; annonce « X paie sa tournée ! » 2,6 s après la fin. La cible montre la finition du vainqueur (pas la
  dernière volée). Scènes `fin-tournee`, `fin-egalite`.
- **Verres** : menu pause › « Verres · alcoolémie estimée » : pour chaque joueur, ses verres dans la partie (− et
  + VERRE) et son alcoolémie estimée (24 h, toutes parties), « PAS DE VOLANT EN PROBATOIRE » dès 0,2 g/L, « NE CONDUIS
  PAS » (rouge) dès 0,5 g/L, et une note qui dit que ce n'est pas une mesure. En jeu, « ≈ 0,51 G/L · MOY. » dans la
  ligne au-dessus du reste dès le premier verre. Fin de partie : la même liste, sans les boutons, s'il y a eu des
  verres. Enregistrement : `games.drinks { [joueur]: [instants] }`, facultatif (absent sans verre), aussi dans la
  sauvegarde ; un joueur supprimé passe à `~rang` comme dans `config.players`. Scènes `verres`, `verres-jeu`,
  `fin-verres`.
- **Données conservées** : aucune migration (base toujours en version 2, sauvegarde au format 1) ; les nouveaux champs
  sont facultatifs avec une valeur par défaut, les parties d'avant se relisent à l'identique.
- Tests : `tests/voyelles.test.js`, `tests/classement.test.js`, `tests/alcool.test.js`, `tests/soiree.test.js` (vraie
  appli : tirage, en tête, nul, jusqu'au bout avec rechargement, verres, classement, tournée, REVANCHE).
  `tools/lib/app.mjs` › `newGame` choisit DANS CET ORDRE par défaut (option `shuffle`) et `playOn`.

## Lot 7.1 : célébrations acquittées, verres dans l'historique, fiche de score

- **Célébrations** : plus de minuterie. Le bandeau reste jusqu'à ce qu'on l'acquitte ; le premier appui, n'importe où,
  le ferme et ne fait rien d'autre (avalé de l'appui au relâcher, phase de capture sur window, game.js). Entrée,
  Espace ou Échap aussi. Ligne « TOUCHER POUR CONTINUER » (cachée sur le 180 en paysage bas). Quitter l'écran
  (Réglages…) vaut acquittement. Aides de test : `ack(page)` dans tools/lib/app.mjs, appelée par `throwDarts`,
  `validate`, `undo` ; après une fin de partie, `ack` avant REVANCHE ou ACCUEIL.
- **Verres dans l'historique** : un verre est `{ t, at }` (`at` = fléchettes jouées dans la partie à ce moment ; les
  verres de la v0.7.0, simples instants, restent lus et vont à la dernière volée du joueur). `drinksTimeline`
  (alcohol.js) range chaque verre dans la volée du joueur en cours ou suivante ; chaque case du tableau montre, en bas à
  gauche, les verres du joueur jusque-là (verre + nombre), encadré s'il en a pris un pendant ce tour. Le joueur qui
  lance voit ses verres dans la ligne au-dessus du reste (« [verre] 2 · ≈ 0,44 G/L · MOY. »), dès qu'un joueur de
  la partie a bu (0 compris). Scènes `verres-histo`, `verres-huit`.
- **Fiche de score** (`src/ui/sheet.js`, `screens/printsheet.js`) : bloc « Fiche de score » (IMAGE · PDF) en fin de
  partie et au détail d'une partie de l'historique. Noir sur blanc, Martian Mono, 1240 px de large (A4 à 150 points par
  pouce) : en-tête (jeu, date, vainqueur), classement (place, manches, moyenne, fléchettes, meilleure volée, plus grosse
  finition, verres), tournée du dernier, puis un tableau par manche (fléchettes, total, reste, verres ; finition
  encadrée, bust en rouge). IMAGE : une seule longue page PNG. PDF : pages A4 (images JPEG, PDF écrit à la main,
  `pdfFromJpegs`), l'en-tête du tableau est répété en haut d'une page qui le coupe. Nom
  `strela-fiche-AAAAMMJJ-HHMM.png|pdf` (début de la partie). APK : `strelaNative.saveFile(nom, base64, type, partage)`
  → Téléchargements/Strela puis menu de partage (Imprimer, Drive…) ; navigateur : partage du fichier ou
  téléchargement. Tests : `tests/fiche.test.js`, passerelle simulée (`saveFile`).

## Lot 7.2 : des verres, pas d'équivalent en alcool

- Demande de Guillaume : afficher des verres (« [verre] x3 »), plus l'alcoolémie estimée. `glassCount(n)` (game.js) :
  icône verre + « x3 », dans la ligne au-dessus du reste du joueur qui lance (dès qu'un joueur de la partie a bu) et
  dans la liste « Verres » du menu pause et de la fin de partie (les mentions g/L, « NE CONDUIS PAS » et la note sur
  l'estimation sont retirées ; reste une phrase : « Qui a bu ne conduit pas. »). Historique et fiche de score :
  « [verre] x2 ». `bac()` reste dans alcohol.js (testé) mais n'est plus affiché.
- Célébrations : Guillaume les voit partir seules sur son téléphone ; rien ne les efface sans appui dans la v0.7.1
  (vérifié au doigt simulé, avec et sans passerelle). Piste : téléphone resté en 0.7.0 (la recherche automatique de mise à
  jour passe au plus une fois par 24 h). tests/annonces.test.js vérifie qu'un 180 est encore là après 6 s.

## Lot 7.3 : fiche de score allégée, demi-page paysage

- Demande de Guillaume (à l'oral) : seulement le vainqueur, le classement avec les verres, celui qui paie la tournée et
  les scores de chaque manche ; plus de titre STRELA, de légendes (« Man. = … », « Chaque case : … ») ni de pied de page ;
  tout sur une page, et une demi-page en paysage quand la partie est courte (moins de papier). IMAGE et PDF gardés.
- `drawSheet` (src/ui/sheet.js) choisit la forme : 1. **demi-feuille A4 paysage** (A5, 1240 × 874 px) en deux colonnes
  (à gauche vainqueur, jeu, date, classement — place, joueur, manches s'il y en a plusieurs, verres « [verre] x3 » —,
  tournée ; à droite les tableaux de manches, lignes de 50 px) si tout tient et s'il y a 6 joueurs ou moins ; 2. sinon
  **une page A4** en une colonne (lignes de 62 px), réduite jusqu'à 62 % s'il le faut ; 3. sinon des **pages A4**
  (en-tête du tableau répété, « 1 / 2 » en bas à droite). L'image prend la demi-page si elle suffit, sinon une seule
  colonne aussi haute qu'il faut. Le PDF a des pages à la taille de l'image (A5 paysage 595,28 × 419,53 pt ou A4).
- Pour imprimer deux fiches par feuille A4 : régler « 2 pages par feuille » dans l'appli d'impression, ou imprimer
  sur du papier A5.

## Lot 7.4 : animations de tour

- Demande de Guillaume : une animation propre à certains joueurs au début de leur tour, « comme Tsia quand il perd les
  voyelles » — ours de Gilles qui se balade, bonhomme en costume-cravate pour HPV (humour beauf), carabine de Patrick
  qui touche la cible, planète d'Angelina qui fait des tours dans les étoiles, étoile rouge de Guillaume qui brille ; et
  une cravate dans la banque d'avatars.
- Choix de Guillaume : **réglage dans la fiche joueur** (section « Animation de tour » : AUCUNE, OURS, CRAVATE,
  CARABINE, PLANÈTE, ÉTOILE ROUGE, VOYELLES ; un appui choisit et montre un aperçu) ; **à chaque volée** ; **par-dessus
  le jeu, sans bloquer** ; cravate variante A (cravate seule, rayée).
- Données : champ facultatif `turnAnim` du joueur (`TURN_ANIM_VALUES`, db.js) gardé par `playerRecord`, donc par la base
  et la sauvegarde ; **aucune migration**. Absent = défaut : « voyelles » pour le pseudo Tsia (comportement du lot 7),
  « aucune » sinon. La fiche n'écrit le champ que si l'on a choisi (le défaut suit le pseudo).
- `src/ui/turnfx.js` : `turnAnimOf(joueur)`, `syncTurnFx(info, animate)` appelé après chaque rendu de l'écran de jeu
  (app.js) et à la fermeture d'une célébration (game.js › `endCele`) ; `turnFx()` (game.js) donne la volée qui commence
  (aucune fléchette, pas de célébration, pas de volée en attente). Une fois par volée (clé `partie:rang`), arrêtée (fondu
  de 160 ms) à la première fléchette, retirée en quittant l'écran de jeu, rien si Animations est sur NON ou si le
  téléphone demande moins d'animations. Calque `#tfx` fixe hors de `#app`, `pointer-events: none`, sous le mode nuit.
  Web Animations API ; pictogrammes au texte de l'écran avec un liseré du fond (lisibles sur la cible).
- Les cinq : **ours** (5 saynètes tirées au sort sans répéter : balade, renifle et tapote la cible, se gratte, fait
  dodo avec des Z, attrape une fléchette au vol ; ~3,5 s) ; **cravate** (bonhomme qui entre, ajuste sa cravate, bulle
  avec une réplique de `TIE_LINES`, lue par la voix de l'appli à 1,25 s si les annonces vocales sont sur OUI) ;
  **carabine** (vient du bord opposé à la cible, viseur qui se cale sur le centre de la cible de saisie ou de la petite
  cible, coup à 1,2 s avec le son `shot`, trou et fêlures aux couleurs de la cible, « MOUCHE ! ») ; **planète** (deux
  tours d'orbite en ellipse, étoiles qui scintillent, étoile filante) ; **étoile rouge** (voyant qui s'allume trois
  fois, halos, reflet, éclats aux pointes). Exception à la DA : l'étoile prend `--red` en jeu (demande de Guillaume).
- Sommaire : « 2 · Fiche : animation de tour ». Captures : `node tools/animations.mjs [--taille=914x410] [--clair]`
  (partie à cinq joueurs, chaque animation figée à 0,5 / 1,3 / 2,1 s → `captures/anim-*.png`).
- Tests : tests/animations.test.js (choix, défaut Tsia, base et sauvegarde ; vraie appli : jouée pour le bon joueur,
  on lance pendant, arrêt à la première fléchette, pas de reprise, choix relu après rechargement, rien quand les
  animations sont coupées).

## Lot 7.5 : sons des animations, voix des personnages, moqueries

- Demandes de Guillaume : un son pour la planète d'Angelina (comme la carabine de Patrick) ; des répliques plus beauf et
  une voix d'homme pour HPV ; des grognements pour l'ours de Gilles (quand il se balade ou mange) ; rien pour l'étoile ;
  Tsia qui marmonne des mots incompréhensibles « comme s'il avait trop bu » ; moqueries dès une volée sous 20.
- Sons (feedback.js, réglage « Sons ») : outils `noise` (bruit blanc filtré), `growl` (dent de scie roulée à ~26 Hz,
  passe-bas à 900 Hz pour passer sur un haut-parleur de téléphone), `ping`. L'ours : `bear-growl`, `bear-grunt`,
  `bear-sniff`, `bear-scratch`, `bear-snore`, `bear-chomp` (mastication puis « mmmh »), calés sur chaque saynète
  (turnfx.js › `bear`). La planète : `planet-orbit` (glissando qui chevrote pendant l'orbite), `planet-twinkle`
  (tintements des étoiles), `planet-shoot` (souffle de l'étoile filante). Comme toute l'animation, ils s'arrêtent à la
  première fléchette (minuteries annulées).
- Voix (réglage « Annonces vocales ») : `say(texte, { style })`, styles `homme` et `ivre` (`VOICE_STYLES`), dits
  **après** l'annonce en cours (ils ne la coupent pas). Web : voix française au nom d'homme si le téléphone en a une
  (`MALE`), sinon la voix habituelle plus grave. APK : `Bridge.speakAs(texte, style)` → `Speech.speakAs` (file
  d'attente `QUEUE_ADD`, voix Google `frb` / `frd` ou nom « male » / « -m00 » si présente, sinon hauteur 0,6 ; la voix
  par défaut est remise à l'annonce suivante).
- HPV : `TIE_LINES` réécrites (humour beauf : pétanque, barbecue, tournée, tongs…), voix `homme`.
- Tsia : au début de chacune de ses volées (clé des voyelles), `SPEECH.drunk()` — 3 à 5 syllabes pâteuses
  prononçables (jamais de consonne seule, que la voix épellerait) et une bribe compréhensible (« la cible elle
  bouge »…) — voix `ivre` (lente, grave). Aussi à l'aperçu VOYELLES de la fiche.
- Aperçu de la fiche joueur : avec sons et voix, selon les réglages.
- Moqueries : `FLOP_LOW` passe de 10 à 20 (une volée de 10 à 19 points est moquée aussi) ; `FLOP_LINES` : 3 à 6 phrases
  par cas (0, bas, bust, série), tirées au sort (`SPEECH.flop(kind, nom, valeur, r)`).
- Tests : tests/animations.test.js (moqueries, voix pâteuse, styles ; chaque son rendu hors ligne et non muet ; vraie
  appli avec voix simulée : l'ours grogne, la planète sonne, HPV parle grave, Tsia lentement), classement (sous 20),
  annonces (moquerie du bust parmi les variantes), passerelle (`speakAs`).

## Lot 7.6 : tirage revu, bande du tour, soirée, bouton des verres

- Demandes de Guillaume (12/11/2026) : vérifier le tirage au sort des joueurs ; afficher le numéro de « manche » en cours
  (compris comme le **tour** : la manche était déjà au bandeau) ; voir où en est le tour par rapport au premier qui
  commence ; un **mode soirée** (joueurs de la soirée, verres qui continuent d'une partie à l'autre, joueurs ajoutés en
  cours de soirée) ; un moyen d'ajouter un verre en partie sans passer par la pause. Plus tard : une animation par
  pictogramme d'avatar, toutes différentes (pas faite, notée au plan).
- **Tirage** : `shuffled()` (Fisher-Yates, hasard du téléphone) était juste et déjà testé (soiree.test.js). Ce qui
  clochait : la REVANCHE ne retirait jamais au sort (elle décalait l'ordre tiré d'un cran). La partie note maintenant
  `shuffled: true` ; la REVANCHE d'une partie tirée tire de nouveau (« ORDRE TIRÉ AU SORT » sous le bouton). À la
  Nouvelle partie, en « Tiré au sort », la liste montre « ? » au lieu des rangs et n'a plus les flèches (l'ordre ne
  compte pas). L'ordre tiré se voit dans la bande du tour.
- **Bande du tour** (game.js › `roundStrip`, portrait et paysage, entre les cases et la bande des autres) : « TOUR n »
  (n = ligne du tableau de la partie, `roundOf`), puis tous les joueurs dans l'ordre du tour à partir du premier de la
  manche (`legStarter`) : plein = a lancé ce tour-ci, encadré = lance, filet = à lancer, barré = a fini (jouer jusqu'au
  bout). « A lancé » = autant de volées dans la manche que le numéro du tour (juste même quand des joueurs sont sautés).
  « ENCORE n » / « DERNIER ». Paliers fit1…fit4 (`+n`, puis rien, puis le bouton verre sans « +1 », puis « T5 »).
  Solo : « TOUR n » et le bouton verre seulement. Petit écran (≤ 680 px de haut) : plus basse ; ≤ 380 px de large,
  cachée pendant qu'une volée attend VALIDER (le pavé garde sa place).
- **Bouton verre** (au bout de la bande du tour, « [verre] +1 ») : panneau « Verres » (`ui.drinks`, `drinksSheet`) avec
  − / + VERRE pour chaque joueur, le joueur qui lance en premier ; fermé par ✕, RETOUR AU JEU ou le retour d'Android
  (`drinks-close` dans `CLOSERS`). Le pavé ne réagit pas tant qu'il est ouvert. Les verres restent aussi au menu pause.
- **Soirée** (`#/soiree`, screens/soiree.js ; accueil : DÉBUTER UNE SOIRÉE, puis SOIRÉE EN COURS) :
  - Enregistrée dans les réglages, clé `soiree` : `{ id, startedAt, players, drinks }` (`drinks` : verres pris hors
    partie, `{ t }`). Effacée à TERMINER LA SOIRÉE. Pas dans la sauvegarde JSON (état passager) ; les parties, elles,
    y gardent leurs champs.
  - Chaque partie lancée pendant la soirée reçoit `soiree` (identifiant) et `drinksBefore` (`{ joueur: verres de la
    soirée avant la partie }`, entiers > 0). Tout ce qui montre les verres d'une partie compte `drinksBefore` +
    verres de la partie (`gameDrinks`, `gameDrinking` ; `drinksTimeline(…, before)` pour l'historique et la fiche de
    score) : le cumul reste juste même après la fin de la soirée. Aucune migration.
  - Total de la soirée d'un joueur (`soireeDrinks`) = verres hors partie + verres de chaque partie de la soirée.
  - Joueurs : choisis au début (proposés : ceux de la dernière partie) ; ajoutés à l'écran Soirée, ou en les mettant
    dans une nouvelle partie (`startGame` › `joinSoiree`) ; ✕ retire de la soirée (les verres restent comptés).
    Nouvelle partie : les joueurs de la soirée sont proposés d'office.
  - Écran Soirée : − / + VERRE par joueur. Le + va dans la partie en cours si elle est de la soirée et que le joueur y
    joue, sinon hors partie. Le − retire le dernier verre : de la partie en cours, sinon hors partie, sinon de sa
    dernière partie de la soirée (correction d'un oubli).
  - Partie sans fléchette rangée (donc effacée) : ses verres passent hors partie, rien n'est perdu. SUPPRIMER LA
    PARTIE (partie d'essai) efface ses verres avec elle.
- **Volée classée** (2e message de Guillaume) : au résultat d'une volée (en attente de VALIDER, bust compris), un
  bandeau sous le reste dit si elle est parmi les 3 meilleures (vidéo inverse, ▲) ou les 3 pires (filet, ▼) de la
  soirée — toutes les volées des parties de la soirée — ou de la partie hors soirée. `ranking.js › visitStanding` :
  rang = 1 + volées strictement meilleures (ou pires), donc partagé à égalité ; points = `scored` (bust = 0) ; rien
  avant 9 volées en tout (`VISIT_RANK_MIN`) ni si la volée est à la fois parmi les 3 meilleures et les 3 pires.
  Paliers : « VOLÉE » retiré, puis « · SOIRÉE ». Le grand reste rapetisse d'autant (`.rest.ranked`).
- **Pavé S / D / T** (même message : on ne distinguait le triple du double que par la lettre) : DOUBLE armé = touches
  sur fond gris moyen (`color-mix` du texte à 24 %) et 2 traits sous le nombre ; TRIPLE armé = vidéo inverse et 3
  traits ; le sélecteur S / D / T prend le même fond. Aussi au pavé de correction. Plus de trame hachurée (elle reste
  pour la volée en attente).
- Sommaire : volee-meilleure, volee-troisieme, volee-pire, volee-pire-bust, verres-panneau, soiree-debut, soiree, soiree-partie, accueil-soiree, nouvelle-soiree, verres-soiree,
  verres-soiree-jeu, verres-soiree-histo.
- Tests : tests/tour-soiree.test.js (champs enregistrés, sauvegarde, soirée relue, cumul de l'historique, case à jouer ;
  vraie appli : bande du tour, REVANCHE retirée au sort, soirée de bout en bout avec rechargement).

## Lot 7.7 : stats des volées, moqueries plus cyniques, HPV plus beauf

- Demandes de Guillaume (12/11/2026, soir) : dans les stats, meilleure volée, pire volée et « pires scores de chaque
  partie » (compris comme la pire volée du joueur dans chaque partie) ; moqueries plus cyniques ; plus de répliques
  pour HPV, encore plus beauf, dont « Les carottes râpées, ça rentre tout seul. »
- Stats (engine/stats.js › `playerStats` : `bestVisit`, `worstVisit`, `perGame`) : deux cases MEILLEURE VOLÉE et
  PIRE VOLÉE ; section « Pire volée de chaque partie » (date, jeu, PIRE, MEILL., un appui ouvre la partie).
  Définitions : docs/statistiques.md. Vérifié à la main dans tests/chiffres.test.js.
- `FLOP_LINES` (feedback.js) : 6 à 11 phrases par cas, plus cyniques, sans pronom genré. `TIE_LINES` (turnfx.js) :
  40 répliques.

## Lot 7.8 : maquette de la refonte (13/11/2026)

Demandes de Guillaume, « tout en mode maquette pour l'instant » : seule la maquette (`?maquette`, scènes « v78-… » en
tête du sommaire) montre ces écrans ; l'appli installée garde les écrans actuels. Drapeau `store.preview`.

- **Courbe des stats** (stats2.js › `chartBlock`) : n'importe quel chiffre partie par partie (`METRICS` avec `game` :
  moyenne, 9 premières, meilleure et pire volée, finition, doubles, 100+, verres). Une partie = un point, dans l'ordre
  où elles ont été jouées (plus d'entassement sur une date) ; jours séparés par un filet et une bande grisée, date en
  tête si elle tient (« MER. 11/11 ·4 » = 4 parties ce jour-là). Zoom ×1 (tout tient) à ×8, défilement horizontal
  (`data-hscroll` : position gardée d'un rendu à l'autre, sinon calée sur les parties récentes) ; axe des valeurs fixe
  à gauche ; à ×4 et plus, valeur sur chaque point. Un point touché : date, jeu, valeur, lien vers la partie.
- **Explications** derrière une icône (i) (`v2-info`) : stats, classement, réglages. **Volées repliées** (`v2-fold`) :
  10 meilleures volées, pire volée de chaque partie (30 au plus), carte de la cible.
- **Classement global** (`#/classement`, onglet des Stats) : palmarès (pour chaque chiffre, le meilleur et le pire ;
  verres : « le plus » / « le moins » ; carte masquée si tout le monde est à égalité), puis classement complet du
  chiffre choisi (EN TÊTE, LANTERNE ROUGE). Au classement, « pire volée » = moyenne de la pire volée de chaque partie
  (la pire de toutes vaut 0 pour presque tous), 100+ et verres = par partie.
- **Nouveautés** (`#/nouveautes`, src/ui/changelog.js) : versions, dates des APK, en clair. Liens : accueil (repère
  NOUVEAU), Réglages › À propos.
- **Réglages** (settings.js › `settings2Screen`) : mêmes options, en cartes (Affichage, Son et voix, Vibrations,
  Sauvegarde, Appli Android, À propos), descriptions courtes, explications longues derrière (i), diagnostic replié.
- **Historique** (history2.js) : filtres joueur (pastilles), résultat (toutes, terminées, abandons), mois (avec le
  nombre de parties) ; parties groupées par soirée, sinon par jour (avant 6 h = la veille), titres de mois collants,
  groupes repliables (les deux plus récents ouverts ; TOUT DÉPLIER / REPLIER) ; lignes compactes. Appui long : la
  sélection et la suppression actuelles.
- **Accueil** (home2.js), deux variantes : A « tableau de bord » (bande rouge, action principale, soirée, cartes
  « dernière partie » et « en tête sur 30 jours », 6 raccourcis) ; B « console » (titre rouge, menu numéroté façon
  pupitre, actions en bas sous le pouce).
- Données de maquette : `mockSeason` (14 soirées de 3 à 6 parties, verres, abandons, parties isolées).
- **Retouches du 13/11 (2e message)** :
  - Pire volée **sans les bust** (un bust n'est pas une volée à 0) ni les finitions — dans le moteur (`playerStats`),
    donc aussi dans les Stats actuelles ; « BUST » ne s'affiche plus comme pire volée.
  - Stats v2 : taux de finition retiré ; **taux de triples** (`tripleRate` = triples ÷ fléchettes) ; bust par partie
    (classement : moins = mieux, `dir: -1`) ; groupes Score, Précision, Finition, Volées.
  - **Cible chiffrée** (`boardSvg({ counts })`) : nombre d'impacts de chaque secteur sur une plaquette, bull au centre ;
    tableau des 8 secteurs les plus touchés (S, D, T, total) sous la cible.
  - **Parties liées à une soirée** (store.js › `setGamesSoiree`, `newSoireeId` ; verres d'avant recalculés) : dans
    l'historique v2, appui long → sélection → REGROUPER EN SOIRÉE, AJOUTER À UNE SOIRÉE (8 dernières), SORTIR DE LA
    SOIRÉE, SUPPRIMER ; un jour hors soirée déplié propose EN FAIRE UNE SOIRÉE.
  - **Tableau de bord d'une soirée** (`#/soiree/<id>`, v2/soireedash.js ; modèle pur engine/soiree.js) : podium
    (victoires puis moyenne), faits marquants (meilleure et pire volée, meilleure moyenne, plus de 180, de bust, de
    verres), tableau des joueurs (défilant, pseudo figé), parties. Accès : groupe de soirée de l'historique, écran
    Soirée en cours.
  - **Rapport de soirée en 3 feuilles A4** (13/11, choix de Guillaume sur 3 propositions en images : il garde les trois ;
    src/ui/soireereport.js, données `soireeModel` › timeline, drinkTimes, versus, together, sectors, spread, trophies) :
    - A « podium et cartes » : podium, une carte par joueur (courbe de ses moyennes à son échelle, moyenne + barre,
      meilleure / pire volée, 100+, verres dessinés, cible colorée en racine carrée, taux de triples ; cartes réduites
      au-delà de 6 joueurs), tournée de chaque partie (au-delà de 10 parties : nombre de tournées par joueur).
    - B « chronologie » : en-têtes de parties (vainqueur, ↓ dernier), une ligne par joueur avec ses verres à leur heure
      et le cumul en escalier ; si la « soirée » dure plus de 14 h (parties regroupées à la main), une case par partie au
      lieu de l'heure. Puis moyenne de chaque partie (une courbe par joueur, à sa couleur d'avatar), trophées (roi de la
      soirée, meilleure / pire volée, roi du bust, le plus assoiffé, le plus régulier = plus petit écart type des
      moyennes), liste des parties s'il reste de la place.
    - C « duels et cibles » : qui bat qui (parties où la ligne a fini devant la colonne, sur les parties jouées ensemble,
      abandons exclus), barres comparées (moyenne, 100+, triples, bust, verres), une cible chiffrée par joueur et ses 3
      secteurs fétiches.
    - Dessin dans une page logique 794 × 1123 agrandie à 1240 × 1754 ; avatars réels (pictogramme en SVG chargé comme
      image, photo, sinon initiales). Écran : VOIR LES 3 FEUILLES (aperçu), IMAGE (les 3 empilées), PDF (3 pages) ;
      livraison `deliverFile` de printsheet.js. Test : tests/rapport-soiree.test.js.

## Version 0.8.0 : la refonte dans l'appli (13/11/2026)

- Guillaume retient l'**accueil A « tableau de bord »** et demande de publier toute la refonte : plus de drapeau
  `store.preview`, les écrans de screens/v2/ sont ceux de l'appli (app.js : routes directes ; `/classement`,
  `/nouveautes`, `/soiree/<id>` ouvertes à tous).
- Retirés : accueil des lots 4–7.8 (variantes « bande » / « filet ») et accueil B « console » ; ancien écran des Stats
  (`statsScreen`, courbe de moyenne) ; anciens Réglages (`settingsScreen`) ; ancienne liste de l'historique et sa
  sélection (`pick-*`). Gardés et partagés : home.js (`resumeButtonHtml`, `welcomeHtml` — premier lancement et import
  de l'APK —, `savedLabel`), stats.js (période, cible, face-à-face), history.js (détail, écran vide `historyEmpty`).
- Accueil : repère NOUVEAU sur Nouveautés tant que la page de la version installée n'a pas été ouverte (localStorage
  `strela.news`). Historique v2 : sélection oubliée en quittant l'écran (`leaveHistory2`).
- Réglages : diagnostic replié (bouton « Diagnostic », `s2-diag`) ; tools/android-check.mjs attend `.settings2`.
- Tests adaptés : chiffres (historique v2 `.hrow`, stats : triples, bust, verres ; plus de taux de finition),
  suppression (sélection v2 : `h2-ask` delete, `h2-delete`), parcours, passerelle (`.t-main`, diagnostic à déplier).
- Aucune migration (rien de nouveau n'est enregistré, sauf la clé locale `strela.news`).

## Version 0.8.1 : corrections de la refonte (13/11/2026)

- **Export du rapport de soirée** refusé dans l'APK (« nom de fichier refusé ») : Bridge.saveFile n'acceptait que
  `strela-fiche-…` ; il accepte aussi `strela-soiree-AAAAMMJJ-HHMM.png|pdf` (`reportFileBase`, soireereport.js) et le
  titre du partage suit. Test : tests/verres-soiree.test.js lit le motif dans Bridge.java et y passe les noms produits.
- **Verres** : Guillaume a resaisi dans chaque partie les verres des parties d'avant (soirée du 12/11). Deux outils :
  - détail d'une partie, section Verres : − et + par joueur (`editGameDrinks` : un verre ajouté compte à la fin de la
    partie ; cumuls de la soirée recalculés) ;
  - tableau de bord d'une soirée, section Verres : « VERRES RESAISIS À CHAQUE PARTIE ? » → aperçu des totaux avant /
    après → CORRIGER (`cumulativeDrinksFix` / `applyCumulativeFix` : pour chaque joueur, verres de la partie = saisis −
    saisis dans sa partie précédente, on garde les derniers ; s'il en a saisi moins, tous comptent). Annulable : les
    verres d'avant restent dans `drinksRaw` (champ facultatif de la partie, enregistré et sauvegardé ; aucune migration),
    ANNULER LA CORRECTION DES VERRES (`undoCumulativeFix`). Des parties jouées hors soirée se regroupent d'abord en
    soirée depuis l'historique (EN FAIRE UNE SOIRÉE).
- **Retour** : `backFrom(défaut)` (nav.js) — pile des écrans par famille (premier mot de l'adresse ; classement = stats) ;
  le lien Retour d'un écran de détail (stats, classement, face-à-face, détail de partie, soirée, nouveautés, à propos)
  mène à l'écran d'où sa famille a été ouverte (jamais le jeu), sinon au défaut.
- **(i)** : src/ui/info.js (`infoSec`, `infoBox`, action `info`) — tableau de bord d'une soirée (faits marquants,
  joueurs, verres, parties, rapport), détail d'une partie (tour par tour, verres, fiche de score).
- **Valeurs sur les courbes** : Stats (au-dessus des points, une sur `every` quand ils sont serrés, liseré du fond) ;
  rapport A (courbe de chaque carte) et B (moyenne de chaque partie : à droite des points, décalées pour ne pas se
  chevaucher, liseré blanc).
- Animations de tour par pictogramme (lot 7.9) : pas encore faites, à venir.

## Version 0.8.2 : pintes, défilements gardés, liens sans bleu (13/11/2026)

- **Verre ou pinte** (demande de Guillaume : « distinguer un verre 0,25 et une pinte 0,5 l ») :
  - donnée : un verre enregistré porte `v: 0.5` si c'est une pinte (sinon 25 cl, comme tous les verres d'avant ;
    aucune migration ; `cleanDrinks` garde `v`) ;
  - **tous les comptes sont en verres de 25 cl, une pinte compte pour 2** (`drinkUnits`, `unitsOf`, alcohol.js) : cumul
    en jeu et dans l'historique, `drinksBefore`, stats, classement, soirée, rapport ; le détail se lit avec `drinkTally`
    ({ units, glasses, pints, liters }) et s'écrit « 1 verre + 2 pintes » (`tallyText`), les litres avec `litersText` ;
  - saisie : src/ui/drinks.js — choix « VERRE 25 CL · PINTE 50 CL » au-dessus de chaque liste de verres (panneau des
    verres et pause du jeu, écran Soirée, détail d'une partie) ; les boutons + ajoutent la taille choisie (icône verre
    ou chope `pint`) ; − retire le dernier verre saisi, quelle que soit sa taille ;
  - rapport de soirée : pinte dessinée en chope (cartes de la feuille A, chronologie de la feuille B, dont le cumul
    monte de 2), total en litres dans le bandeau ; tableau de bord : détail et litres par joueur.
- **Rien ne se remet à zéro** (app.js › draw) : d'un rendu à l'autre du même écran (même entrée de ROUTES : une action,
  un autre joueur dans les Stats), la page et tout bloc qui défile (rangée de pastilles, tableau, panneau ; clé = balise
  + classes + rang) gardent leur position ; en revenant à un écran déjà ouvert (`noteRoute` renvoie vrai : pile de
  nav.js), la page reprend sa position (`pageY`) ; en avançant, elle part du haut. La courbe des Stats
  (`data-hscroll="courbe:<joueur>"`) garde le même endroit au centre quand sa largeur change (zoom) ; jamais vue ou pas
  encore défilante : calée à droite. Test : tests/defilement.test.js.
- **Liens** : `:where(#app) a { color: inherit; text-decoration: none }` — plus aucun lien au bleu souligné du
  navigateur (les noms du tableau et des verres du tableau de bord l'étaient) ; styles de `.dlist2` et `.fixlist`.

## Version 0.9.0 : lot 9, première partie (13/11/2026)

Guillaume a retenu dans docs/idees.md : 1 (tournée, « la tournée à payer est indicative »), 2 (important), 3, 4,
Cricket, 7, 8, 10, 11. Fait ici (choix techniques clairs) ; le reste attend son choix sur des propositions en images.
- **1 · Tournée** : panneau des verres et pause : « UN VERRE (UNE PINTE) POUR TOUS » (`drink-all`) ; fin de partie : le
  dernier qui paie reste une indication ; TOURNÉE SERVIE (`tournee-serve`, une fois, taille choisie) ajoute un verre ou
  une pinte à chaque joueur.
- **2 · Au fil des verres** : `averageByDrinks` (alcohol.js) — chaque volée close au niveau de verres du joueur à ce
  moment (drinksTimeline : soirée d'avant comprise, pinte = 2), niveaux 0…4 et « 5 et + », meilleur niveau (9 fléchettes
  au moins), moyenne à jeun. Stats (section « Au fil des verres », barres + écart), tableau de bord (tableau joueurs ×
  niveaux), rapport feuille B (tableau, meilleur niveau teinté).
- **7 · Handicap** : `config.starts` (x01.js, facultatif, gardé seulement s'il diffère de `startScore`) ; Nouvelle
  partie › Handicap OUI : le score à côté de chaque joueur se touche (301 → 501 → 701) ; `lastSetup.handicap/starts` ;
  la revanche le garde ; en jeu « DÉPART 701 ».
- **8 · Records** (première partie) : src/engine/records.js (`playerRecords`, `isVisitRecord`, `gameRecords`) ; en jeu,
  « RECORD PERSO » à la place du rang de la volée + voix ; fin de partie : « Records battus ». Les badges attendent le
  choix (images).
- **10 · Comparer** : Stats › courbe › « Comparer avec » : le joueur comparé en pointillé, carrés creux, valeurs sous
  les points (`ui.compare`, `series(…, cmp)` : parties de l'un ou de l'autre).
- **11 · Sauvegarde automatique** : src/ui/autobackup.js — APK seulement, réglage `autoBackup` (OUI) ; fin de soirée et
  au lancement si la dernière a plus de 7 jours, seulement si les parties ont changé (empreinte) ; même fichier
  qu'EXPORTER, sans partage ; dernière date dans les Réglages.
- **Choix de Guillaume sur images (13/11) : « B, A, AB, AB »** — défis B, résumé A, badges A et B, Cricket A et B.
- **3 · Défis (B, tirage plein écran)** : src/engine/defis.js — option de la partie `defis` ('parfois' ≈ 1 volée sur 8,
  'souvent' ≈ 1 sur 4 ; Nouvelle partie › Défis de soirée ; gardée par la revanche et `lastSetup`). Tirage
  **déterministe** (FNV de `id:rang de la volée`) : rien d'enregistré, la reprise et les stats retrouvent les mêmes
  défis ; jamais la 1re volée ; `minRest` évite un défi injouable près de la fin. 8 défis (triple, double, le 20 ×3,
  60+, pas de 1, bull → les autres boivent, mieux que ta moyenne, sous 20 = ta tournée). En jeu : carte plein écran
  (`.defi-card`, voix une fois, fermée par l'appui ou la 1re fléchette), rappel dans la bande du tour (`.dfi`), au
  résultat RÉUSSI / RATÉ et bouton du gage (`defi-gage` : verre, pinte, tournée = un verre pour tous). Tableau de bord :
  trophée « Roi des défis ».
- **4 · Résumé à partager (A, affiche sombre)** : src/ui/soireesummary.js — PNG 1080 × 1920 (thème sombre de la DA :
  bande rouge, podium, 6 cases `summaryTiles` : meilleure / pire volée, roi du bust, le plus assoiffé, tournées,
  record battu pendant la soirée, puis roi des défis, le plus régulier, roi de la soirée). Tableau de bord › « Résumé à
  partager » : APERÇU, PARTAGER (`strela-resume-AAAAMMJJ-HHMM.png`, accepté par `Bridge.saveFile`).
- **8 · Badges (A vitrine + B tableau d'honneur)** : src/engine/badges.js — `honours(games)` recalcule tout depuis les
  parties closes : 16 badges (`BADGES`, gagnés à la première partie qui remplit la condition ; champion et roi du bust du
  mois : mois finis seulement, 3 au moins, comptés ×n), événements (badges et records battus dès la 2e partie),
  `recordsAt` (date du record actuel). src/ui/honours.js : vitrine dans les Stats du joueur (records datés, grille de
  badges, non gagnés en discret avec ce qu'il faut faire), `#/honneur` (3e onglet des Stats : le plus de badges, puis
  mois par mois, filtre Tout / Badges / Records, 30 premiers puis VOIR TOUT), fin de partie « Badges gagnés » + voix.
- **Cricket (A face à face pour 2 joueurs + B grille de 2 à 8)** : lot 10, dans une session neuve (voir CLAUDE.md).

## Version 0.10.0 : lot 10, Cricket (13/11/2026)

Choix de Guillaume sur images : A face à face (2 joueurs) + B grille (2 à 8) ; règles avec points (défaut), sans points,
cut-throat. Moteur : docs/moteur-cricket.md.
- **Nouvelle partie** : « Jeu » 301 · 501 · 701 / Cricket (`d.game`) ; pour le Cricket : Règles (`ckMode`), manches,
  ordre ; pas de départ, sortie, handicap, défis ni jusqu'au bout. `lastSetup.game` / `ckMode` gardent le choix.
- **Jeu** `#/cricket` (src/ui/screens/cricket.js) : bandeau (CRICKET · M n · TOUR n, À PSEUDO, verres de la soirée si une
  soirée est en cours, pause) ; tableau face à face (`.ckface`, 2 joueurs par défaut) ou grille (`.ckgrid`, une colonne
  par joueur, le lanceur en vidéo inverse ; au menu pause pour 2 joueurs : `ui.layout`) ; marques / ✕ ✕ cerclé (SVG
  `markSvg`) ; cible fermée par tous barrée ; volée (3 cases + ANNULER) ; pavé 20…15, BULL, RATÉ + SIMPLE / DOUBLE /
  TRIPLE (au relâcher du clic ; revient à simple après chaque fléchette). Après 3 fléchettes : VALIDER (`validated`
  comme en X01) ; manche gagnée : MANCHE SUIVANTE. Paysage : tableau à gauche, volée et pavé à droite (CSS seul).
- **Fin** `#/cricket/fin` : vainqueur, classement (points, MPR, meilleure volée en marques), tableau final, REVANCHE (le
  premier lanceur tourne, ou nouveau tirage), ACCUEIL (range la partie), ANNULER LA DERNIÈRE FLÉCHETTE.
- **Historique** : lignes « CRIC. » mêlées aux autres (pas de sélection ni de soirée) ; détail `#/cricket/partie/<id>`
  (classement, tableau final, volées, supprimer). **Stats** du joueur : section « Cricket » (MPR, victoires, meilleure
  volée, fléchettes) sur la période, à part. Accueil : REPRENDRE un Cricket en cours. Retour Android : en jeu, ouvre la
  pause (`ck-pause`).
- Hors du Cricket pour l'instant : verres dans la partie (on les note à l'écran Soirée), défis, badges, records,
  classement global, rapport de soirée.
- Sommaire : scènes `ck-…` (section Version 0.8.0). Tests : tests/cricket.test.js (moteur, rangement à part,
  sauvegarde, suppression d'un joueur), tests/cricket-parcours.test.js (vraie appli).

## Lot 7.9 : une animation de tour par pictogramme (13/11/2026, publié avec la 0.10.0)

Demande de Guillaume (12/11) : « une animation de tour par pictogramme d'avatar, toutes différentes ».
- **src/ui/pictofx.js** : 37 saynètes (`PICTO_FX`, une fonction par pictogramme) ; avec l'ours, la cravate, la carabine
  et la planète de turnfx.js, les 41 pictogrammes de la banque ont chacun la leur. Chaque saynète part de l'avatar, dure
  3 à 4 s, n'utilise que le pictogramme (`hero`, agrandi sur grand écran), de petits dessins d'appoint (`bit`, `pop`,
  `fly`), une étiquette (`ctx.label`) et de petits bruits (`fx-…`, 22 sons Web Audio dans feedback.js). Mêmes règles que
  le lot 7.4 (calque `#tfx` sans appui, arrêt à la première fléchette, jamais pendant une célébration, réglage
  Animations). Aucun rouge (l'étoile du pictogramme n'est pas l'ÉTOILE ROUGE de Guillaume, qui reste un choix à part).
- **Cadrage** (question laissée ouverte au lot 7.6) : l'animation du pictogramme **ne remplace pas** le choix de la
  fiche. Nouveau choix « SON PICTO » (`turnAnim: 'picto'`, ajouté à `TURN_ANIM_VALUES`, aucune migration) ; **sans
  choix enregistré**, un joueur qui a un pictogramme pour avatar l'a d'office (avant : rien), Tsia garde ses voyelles,
  initiales et photo : rien. `turnAnimOf` = bouton allumé de la fiche ; `turnFxKind` = ce qui se joue (`picto:<clé>`,
  ou l'une des quatre animations d'origine pour leur pictogramme).
- **Cricket** : `cricketTurnFx` (screens/cricket.js) — la même animation au début de chaque volée (pas les voyelles).
- Outil : `node tools/pictos.mjs [--taille=…] [--seul=renard,loup] [--instants=700,1500,2300]` fige chaque saynète à
  plusieurs instants → captures/picto-…png. Tests : tests/animations.test.js (« lot 7.9 »).
- À voir avec Guillaume sur le Pixel : la taille, la durée, les bruits ; une saynète à changer se réécrit seule.

## Version 0.11.0 : retours de la soirée du 20/11 (20/11/2026)

Demandes de Guillaume après une soirée (« lot 7.8, retours de soirée du 20/11 »), toutes regroupées dans la 0.11.0.
Aucune migration : champs facultatifs `defiSet` et `defiDecl` des parties (db.js › withDrinks, gardés à la sauvegarde).
- **VALIDER + bandeau** (game.js, écouteur `pointerdown` en capture) : un appui sur VALIDER (`.validate.go`) ferme le
  bandeau ouvert (moquerie, 100+, 140+, 180, place) et laisse l'appui valider la volée ; ailleurs, l'appui ne fait que
  fermer le bandeau (règle du lot 7.1). Le bandeau dit « VALIDER, OU TOUCHER POUR FERMER » quand une volée attend.
- **Bandeau du défi** (`defiBand`) : sous le bandeau du joueur, dans `.toparea` (portrait et paysage), du début de la
  volée (avant la 1re fléchette) jusqu'à VALIDER ; vidéo inverse, « ⚑ DÉFI » + texte en grand (`data-shrink`) +
  précision (`hint`) ; puis le résultat (étoile rouge pleine : réussi, exception au rouge voulue ; grise vide : raté),
  le gage à noter (`defi-gage`). La carte plein écran du lot 9 et le rappel dans la bande du tour sont retirés ; le défi
  est toujours annoncé à voix haute. Écran bas (portrait ≤ 800 px, paysage) : bandeau serré, le reste du joueur
  rapetisse pendant la volée du défi ; paysage ≤ 380 px : il prend la place de la bande du tour.
- **Défis** (engine/defis.js) : six de plus — `gauche` (main gauche, déclaré : FAIT / PAS FAIT à la fin de la volée,
  `defi-decl`, non déclaré = raté ; ANNULER efface la déclaration d'une volée rouverte), `pair`, `voisin` (récompense :
  les autres boivent), `pasvingt`, `escalier`, `ecart` (haut : 12 5 20 1 18 ; bas : 2 17 3 19 7). **Jeux de défis**
  (`DEFI_SETS`) : une partie sans `defiSet` tire dans les 8 du lot 9 (ses défis ne changent pas) ; les nouvelles parties
  ont `defiSet: 2` (14 défis). `defiOf(game, index, rest)` pour tout tirage.
- **Tableau tour par tour** (table.js, history.js › `defiMap`) : chaque case d'une volée à défi montre l'étoile et le
  texte court (`.df.ok` / `.ko`) ; le détail de la case donne le texte entier et le résultat.
- **Pastille de rang** (`placesOf`, `withRank`) : place de `standings` (ranking.js) sur l'avatar du bandeau, de la bande
  des autres et de la bande du tour ; rien tant que tous sont à égalité ; `data-layer` (superposition voulue).
- **Tsia** (vowels.js) : voyelles seulement sur l'écran de jeu — `.sheet-bg` (pause, verres, panneau), `.fixer`,
  `.loupe` et `[data-vkeep]` gardent les leurs ; le calque `#vfall` est vidé en quittant le jeu. DÉGRISEMENT EXPRESS
  (pictogramme `kombucha`, action `degrise`) dans le bandeau du défi : `data-vkeep` sur le texte du défi pour la volée.
- **Moqueries** : `uns` (ranking.js › `kingOfOnes` : sous 20, deux 1 simples ou un double / triple 1, passe avant la
  série) → bandeau « ATILA, LE ROI DES UNS » (couronne qui tombe sur un 1) ; Angelina (pseudo, `isAngelina`), volée
  sous 20 hors bust → `moto` (game.js › `motoFlop`) : « MOTO DANS LE FOSSÉ », la moto roule puis bascule dans le fossé
  (`MOTO_SCENE`, CSS `moto-ride`). Sons `uns` et `moto`, phrases `FLOP_LINES.uns` / `.moto`. HPV : 9 répliques
  (`TIE_LINES`).
- **Badges** (engine/badges.js) : chaque badge garde `visit` (rang de la volée dans la partie, ou null) ; **badges à
  rangs** (`tiers`, `tierCounts`, totaux cumulés `h.totals`, rang gagné à la volée qui franchit le seuil, un événement
  par rang) ; `badgeWhere`, `badgeLabel`. **Fenêtre d'un badge** (honours.js › `badgeSheetHtml`, ajoutée par app.js à
  l'écran affiché ; `badge-open` / `badge-close`, fermée en changeant d'écran et par le retour d'Android) : signification,
  rangs, partie (date, départ, joueurs), volée (manche, tour, fléchettes), VOIR LA PARTIE (`badge-game` : détail avec la
  case ouverte et amenée à l'écran, `selectLogCell(clé, true)`). Ouverte depuis le tableau d'honneur, la vitrine des
  stats, la fin de partie et le tableau de bord d'une soirée.
- **Soirée** (soireedash.js) : section « Badges de la soirée » (joueur, badge, ce qu'il a fait) ; fait marquant « Le
  plus de 1 » (soiree.js › `onesOf`). **Stats** : chiffre `ones` « Le plus de 1 » au classement (en tête : ROI DES UNS)
  et cases « Fléchettes dans le 1 » / « Roi des uns » dans les stats du joueur (vidéo inverse si c'est lui).
- **Tirage au sort** (engine/shuffle.js) : Fisher-Yates, hasard du téléphone (`crypto.getRandomValues`), tirage sans
  biais de modulo ; aucune graine. Vérifié (tests/tirage.test.js : les n! permutations, 1 chance sur n d'être premier,
  khi-deux). Le code d'avant était déjà juste (biais de l'ordre de 10⁻⁹) : « Guillaume sort souvent premier » tient du
  hasard, ou d'une partie lancée « Dans cet ordre » (le choix est gardé d'une partie à l'autre).
- Sommaire : `jeu-defi…`, `jeu-rangs`, `nul-uns`, `nul-moto`, `v78-badge-rangs`, `v78-badge-180` ; joueur d'appoint
  Angelina (`p12`). Tests : tests/retours-soiree.test.js, tests/tirage.test.js.
- Pas pour le Cricket : défis, badges, pastilles (le Cricket n'a ni défis ni badges).

## Version 0.11.1 : chiffres, défis et badges de la soirée (20/11/2026)

Demande de Guillaume après la 0.11.0 : badges et défis dans les feuilles de chiffres, chiffres enrichis, affichage des
badges et du tableau de bord de soirée qui dépassait de l'écran, sections repliables.
- **Tableau de bord** (soireedash.js) : sections repliables (`fsec`, action `dash-fold`, état pour la session ; ouvertes
  d'office : faits marquants, joueurs, défis, badges) ; totaux (`.dtot`) ; une carte par joueur (`.pcards`, 18 chiffres
  sur 3 colonnes) au lieu du tableau large ; « Défis de la soirée » (bilan de chacun + liste, `m.defiList`) ; badges en
  blocs par joueur (`.bgroup`, `soireeBadges`, `badgeShort`) ; « au fil des verres » en tableau à largeur fixe
  (`.lvt2`, avatar seul). Plus aucun `.dtable` (défilement de côté) sur cet écran.
- **Modèle** (engine/soiree.js) : par joueur first9, ton40 (140+, 180 compris), doubleRate, bestFinish, shortestLeg,
  darts, misses, bulls, triples, t20 ; `defiList` (partie, joueur, défi, résultat, gage) ; `totals` ; faits marquants en
  plus (tons, bestFinish, defisOk, bulls, misses, tripleRate sur 30 fléchettes au moins).
- **Rapport** (soireereport.js) : feuille **D** « Chiffres, défis et badges » (tableau de tous les chiffres, meilleur de
  chaque ligne grisé ; défis : bilan et liste en deux colonnes ; badges : `extra.badges`) ; `drawSoireeReport(m, who, mk,
  extra)` rend 4 feuilles ; IMAGE empile les 4, PDF 4 pages. **Résumé** : bande « défis réussis · badges · 180 ».
- **Stats** (stats2.js) : section « Défis et badges » (`defisOf`, rangs or · argent · bronze, dernier badge), triples
  20, bulls, hors cible ; chiffre `defis` au classement ; vitrine : les badges dans un pli (`fold('badges')`).
- Maquette : les deux dernières soirées fictives ont des défis ; scène `v78-soiree-dash-tout` (tout déplié).

## Version 0.11.2 : verres et pintes, sans tournées (20/11/2026)

Retour de Guillaume après la soirée du 20/11 : « personne ne paie sa tournée », retirer les gages des défis, compter
verres et pintes à part. Choix de Guillaume : tout retirer ; aucun gage noté ; verres de 25 cl et pintes comptés à part ;
soirées passées : bouton à confirmer.
- **Tournées retirées** : fin de partie (plus de bloc « le dernier paie sa tournée » ni TOURNÉE SERVIE, plus d'annonce),
  fiche de score (`payers: []`), rapport (page A : « QUI A GAGNÉ CHAQUE PARTIE » à la place, page B : plus de ↓ ni de
  « tournée : »), résumé (plus de case « Tournées »). `lastPlaces` reste dans ranking.js (classement).
- **Défis** : plus de bouton de gage (action `defi-gage` retirée) ; `DEFIS.tournee` garde sa clé (parties d'avant) mais
  dit « MOINS DE 20, SINON UN VERRE ». Stats : « Défis ratés » à la place des gages.
- **Comptage** : `drinksText` / `addTally` (alcohol.js), `drinkPair` (drinks.js, `.dpair`) : verres de 25 cl et pintes
  à part partout ; `drinksTimeline` donne `glasses` / `pints` par case ; `sheetModel(g, s, players, beforeTally)` et
  `beforeTallies(g)` (store.js) pour le cumul d'une soirée en détail. Pour un seul nombre (courbe, classement, « le plus
  assoiffé ») : le volume (cl). `unitsOf` (pinte = 2) reste pour `drinksBefore`, la moyenne au fil des verres et le
  badge « Bu et gagné ».
- **Verres hors partie** (écran Soirée) : versés dans la partie suivante du joueur à son lancement (`claimSoireeDrinks`,
  `at: 0`), ou dans sa dernière partie de la soirée à `endSoiree()` : ils ne se perdent plus.
- **Tournées notées** (soirées passées) : `tourneeDrinks(sid)` repère les verres notés au même instant (à la ms) à au
  moins deux joueurs d'une partie ; `applyTourneeFix` les range dans `g.drinksTournee` (db.js › withDrinks, aucune
  migration), `undoTourneeFix` les remet. Tableau de bord, section Verres : RETIRER LES TOURNÉES NOTÉES (liste par
  partie, avant → après par joueur, confirmation), puis REMETTRE LES TOURNÉES. « UN VERRE POUR TOUS » (gardé) donne
  depuis la 0.11.2 un instant différent à chacun (`now + i`) pour ne pas être pris pour une tournée. Les gages d'un seul
  joueur ne se distinguent pas d'un verre ordinaire : à corriger à la main (détail de la partie, − / +).

## Pour le lot 4

- Les écrans Historique et Stats lisent `store.games` (parties closes) ; la partie en cours est à part (`store.current`).
  Une partie abandonnée a `abandoned: true` et un `endedAt`.
- Base en **version 2** depuis le lot 4 ; pour un index (par date, par joueur) : ajouter une migration (version 3) à
  `MIGRATIONS` de `src/data/db.js`.
- Le format de sauvegarde (`src/data/backup.js`, version 1) servira au passage vers l'APK (lot 5) : exporter dans la
  page web, importer dans l'appli Android.
- Tout nouvel écran ou état : l'ajouter au sommaire (`SCENES`) pour le test de chevauchement ; tout état de jeu : aussi à
  `SCENES` de `tests/couleurs.test.js` ; un texte qui peut s'allonger prend `.ell`, `data-shrink` ou un palier `data-fit`.

## Lot 8 : entraînement solo (version 0.12.0)

Tout est dans [entrainement.md](entrainement.md) : écrans `#/entrainement…`, `#/armurerie…`, `#/conseils…`, saisie
(pavé avec S INT. / S EXT., cible au doigt en paysage), analyse, coach, stats, armurerie, conseils, base v3. Accueil :
bouton ENTRAÎNEMENT SOLO sous la soirée (ENTRAÎNEMENT EN COURS en vidéo inverse quand une séance est ouverte). Stats d'un
joueur : bouton STATS D'ENTRAÎNEMENT s'il a des séances. La saisie au doigt sur la cible est passée dans
`src/ui/boardinput.js` (même comportement en partie).

## Version 0.24.0 (25/11 : profils des joueurs, tableau des badges)

Demande de Guillaume : « clarifier la lecture du profil de chaque joueur… de vrais profils et pas de stats éparpillées »,
savoir si un profil est local ou synchronisé, « un vrai tableau de badges », fenêtre d'un badge plus large que l'écran.
Choisi sur maquettes (images hors dépôt) : **profil A** (quatre onglets) avec les records, **badges A** (vitrine par
familles) avec la **chronologie de B**.

- **Profil** (`src/ui/screens/profile.js`) : `#/joueur/<id>` (Résumé), `/badges` (les onglets `/parties` et `/entrainement` ont été retirés aux lots C4b et D3) ;
  `#/joueur/<id>/modifier` = le formulaire d'avant (`playerForm`), `#/joueur/nouveau` inchangé. En-tête : avatar, sous-titre
  (parties, séances, présence d'un ami), pastille de statut (`playerStatus`, `statusChip`), MODIFIER (jamais pour un ami).
  Onglets en haut, collés en défilant (`.ptabs`).
- **Statut** : mon profil « synchronisé » (cloudSupport ok) ou « ce téléphone » (raison : maquette, coupé, version Play) ;
  « Joueur local · ce téléphone » ; « Ami · vient de son téléphone » ; « Adversaire en ligne ». Aussi dans la liste des
  joueurs (version courte). Bas du résumé : ce qui part en ligne (pseudo, avatar, animation, jeux ; parties et séances
  créées ici) et ce qui reste (finition), dernière synchronisation ; pour un ami, le bloc de son ancienne fiche
  (`friendBlock` : ses jeux, rattacher, annuler la fusion, retirer).
- **Résumé** : chiffres clés depuis toujours (moyenne, parties, victoires, meilleure volée, niveau d'entraînement, badges),
  records datés, 5 meilleures volées, 3 derniers badges, 3 rivaux (face-à-face), liens Classement et Tableau d'honneur.
- **Parties** : `stats2.js › playerGamesHtml(pid)` — période, chiffres clés (moyenne, 9 premières, victoires) toujours
  visibles, puis blocs repliables `pp-…` (score et volées + le plus de 1, précision, finition, défis s'il y en a, courbe
  ouverte d'office, meilleures et pires volées, face-à-face, au fil des verres, Cricket, carte de la cible). Plus de
  pastilles de joueur ni de bandeau Multijoueur / Entraînement : les onglets du profil les remplacent.
- **Entraînement** (remplacé au lot D3 par Stats › Entraînement ; `trainstats.js` supprimé) : `trainstats.js › trainStatsHtml(pid)` — niveau (`training.js › levelCard`), période, filtres, chiffres,
  courbes, séances ; les badges d'entraînement sont dans l'onglet Badges.
- **Badges** : médailles (gagnés / total, or, argent, bronze), « Presque » (3 badges les plus proches du palier suivant),
  familles (Victoires, Volées, Collections à rangs, Soirée et mois, En ligne, Entraînement ; un badge oublié dans
  `FAMILIES` va dans « Autres »), chaque tuile pleine si gagnée, grisée sinon, avec sa barre de progression (rangs : total
  / palier suivant ; 10 victoires, Habitué, Casse-cou : compte / objectif ; entraînement : valeur / seuil, dans le bon
  sens). Bascule **Chronologie** : badges, rangs, records battus et badges d'entraînement, du plus récent au plus ancien,
  par mois ; un badge ouvre sa fenêtre. Badges d'entraînement montrés si le joueur s'entraîne ou si le mode est allumé.
- **Anciennes adresses** : `#/stats` et `#/stats/<id>` → profil, onglet Parties (le mien sans joueur) ;
  `#/entrainement/stats` → onglet Entraînement (dernier joueur vu, sinon celui de la séance) ; même famille d'écrans
  pour le retour (`nav.js › FAMILY_ALIAS`). Classement et Tableau d'honneur : onglets « Profil · Classement · Honneur ».
- **Fenêtre d'un badge** : `.sheet .body` en `minmax(0, 1fr)` et ligne Joueurs qui va à la ligne. Cause : une partie à
  4 joueurs ou plus, leurs noms sur une ligne (nowrap) élargissaient toute la grille de la fenêtre (jusqu'à 530 px sur un
  écran de 412).
- Aucune migration. Tests : tests/profil-parcours.test.js ; tests adaptés aux nouvelles adresses (formulaire sous
  `/modifier`, blocs à déplier). Sommaire : scènes `v24-…`.

## Version 0.20.1 (24/11 : la connexion en ligne)

Aucun changement d'écran. Messages de signalisation PeerJS à la forme exigée par le serveur public (il coupait l'invité,
l'hôte ne recevait rien) ; invité qui passe au service suivant dès une coupure. Détail : docs/enligne.md « 0.20.1 ».

## Version 0.20.0 (24/11 : lot 9.5, retours du 24/11)

Cahier : docs/lot-9-5.md ; avancement : docs/lot-9-5-avancement.md.

- **A3, historique d'un X01 solo** : la carte d'une séance (liste) et le résumé tirent leur grille de
  `sessionVolleys(rec)` (engine/training.js), les volées du moteur. Cause du bug (séance du 23/11, 21:57) : `volleysOf`
  regroupait les fléchettes 3 par 3 (`i % 3`), alors qu'un bust à la 1re fléchette ferme la volée (T20 depuis 40) et
  que la victoire peut venir à la 2e (20, 20). Les 36 fléchettes enregistrées étaient justes (501 points, 41,8 de
  moyenne = 501 / 36 × 3) : il y avait 13 volées, pas 12. Aucune migration (tout se recalcule) ; une séance qui ne se
  rejoue plus est déjà gardée dans la base sans être affichée (journal : « séance(s) illisible(s) ») ; `sessionVolleysSafe`
  marque « Historique incomplet » au lieu de planter. Grille : `volleyGrid(r)` (screens/training.js), colonnes V, 3
  fléchettes, total (reste après la volée en X01, marques au Cricket) ; bust barré, BUST, 0 ; GAGNÉ en vidéo inverse ;
  volée en cours en pointillés ; MANCHE n entre les manches. Tests : tests/lot95-historique.test.js.
- **C2** : résumé X01 / Cricket solo : « 13 VOLÉES · 36 fléchettes · 2 bust » en tête (`.trsum`), grille sous la
  carte de chaleur (section Volées, (i)).
- **C3** : exercices et jeux à cibles successives (horloge, serpent, rebours, golf, Shanghai, moitié, roulette, killer) :
  les cases du tableau qui correspondent à un secteur visé sont des boutons (`tr-focus`) ; la cible n'affiche que les
  fléchettes des séries visant ce secteur (`dartsAimedAt`), secteur surligné (`aim`) ; TOUS LES SECTEURS. Choix gardé
  par séance le temps de la session (`focusOf`). Haut-bas, gauche-droite… avaient déjà une cible par cible visée.
- **C1** : `modeBand(kind, { tabs, pid })` (modeband.js) : sur Stats (joueur, classement) et Stats d'entraînement, deux
  moitiés Soirée / Entraînement collées sous la barre du haut, la choisie à la teinte de son mode ; `stats-mode`
  (statsentrainement.js depuis le lot D3, ex trainstats.js) remplace l'adresse (le retour ramène à l'écran d'origine), garde le joueur, note `statsMode`. Un seul
  mode allumé : le bandeau d'avant. Le bouton STATS D'ENTRAÎNEMENT du milieu de la page n'apparaît plus que dans ce cas.
- **A1, en ligne** : étapes (`STEPS` de net/link.js : signal, host, ice, channel) à l'écran pendant la connexion
  (`.onsteps`, ✓ … ✗), erreur propre à l'étape (`signalError`), RÉESSAYER (`on-retry`, refait la dernière action),
  ANNULER (`cancelJoin`). Hôte : services de mise en relation et leur état (`.onsvc`). Détail : docs/enligne.md.
- **A2, clavier** : coquille (MainActivity) : la place du clavier (`WindowInsets.Type.ime()`) est laissée en bas, car en
  bord à bord `adjustResize` n'agit plus ; page : src/ui/keyboard.js ramène le champ actif dans la zone visible
  (focus, `visualViewport` resize). Champ du code : `autocorrect="off"`, majuscules à la frappe, lien collé → code,
  Entrée = REJOINDRE.
- **B, journal** : src/ui/journal.js (`log(cat, msg, data)`), localStorage `strela.journal`, 7 jours et 1 Mo au plus,
  écrit au plus une fois par seconde (tout de suite pour une erreur). Notés : erreurs JS et promesses rejetées, étapes en
  ligne (types de candidats seulement, jamais d'adresse), saisie (X01, Cricket, entraînement : fléchette, ANNULER,
  VALIDER, volée close avec bust et reste), mises à jour (état envoyé par Updater), migrations et données illisibles,
  démarrage. Réglages › Développement › Journal de débogage : OUI / NON (`journal`, OUI par défaut), joindre à la
  sauvegarde (`journalInBackup`, OUI par défaut : champ texte `journal` du fichier, ignoré à l'import), VOIR (300
  dernières lignes), EXPORTER (`strela-journal-AAAAMMJJ-HHMM.txt`, Bridge.saveFile), VIDER.
- Sommaire : scènes `l95-…` (section « Lot 9.5 »).

## Version 0.19.1 (23/11 : saisie verticale, secteur entier / secteur touché)

Demande de Guillaume : le réglage de la saisie au pavé « ne change rien », retrouver la saisie ultra rapide d'avant.

- **Cause** : depuis la 0.15.0, le pavé de l'entraînement passait **toujours** par deux étapes (le nombre, puis sa zone) ;
  le réglage `padRing` (« Simple intérieur / extérieur ») ne changeait que les choix de la seconde étape. En
  présentation « Secteur » (0.17.1), le simple restait même dessiné en deux bandes (intérieure, extérieure) réglage
  éteint : rien ne changeait à l'écran. La valeur était bien lue et enregistrée ; c'est la saisie qui ne la suivait pas.
- **Moteur** : src/engine/padinput.js (pur, tests/saisie-pave.test.js) — `padModeOf(settings)` ('entier' sauf
  `padRing === true`), `padPress(mode, touche, { zone })`, `zonePress(n, zone)`, `fastDefault`, `fastToggle`. La valeur
  reste dans `padRing` (aucune migration ; une installation qui l'avait activé garde la saisie précise).
- **Secteur entier** (défaut) : barre `S · D · T` puis 4 rangées de nombres, comme le pavé de la 0.14.0 et des parties ;
  zone armée d'office = celle de la cible visée (D, T ; sinon S), D ou T touché de nouveau → S, retour au défaut après
  chaque fléchette ou ANNULER ; nombres préfixés D / T et traits quand D ou T est armé ; 25 barré avec T, 50 avec D.
  Le simple est enregistré `{ segment, multiplier: 1 }` sans `ring` : point au milieu de sa case (même rayon que les
  simples sans couronne d'avant, training.js › `ZONE_R.s`), `approxPoint` vrai, mention ≈ dans les stats ; carte de
  chaleur : moitié dans chaque couronne. Libre visant « 20 INT. / EXT. » : un simple sans couronne n'y compte pas.
- **Secteur touché** : inchangé, mais la couronne est toujours demandée (zonePick sans variante « SIMPLE » seul) ;
  Rangées / Secteur (`zonePad`) ne concerne que ce mode.
- **Sur le pavé même** : ligne du haut, l'étape (SAISIE RAPIDE ; NOMBRE, PUIS ZONE ; 20 · SA ZONE) et `SECTEUR
  [ENTIER | TOUCHÉ]` (`tr-padmode`, enregistré comme dans les réglages). Réglages › Saisie : choix « Secteur entier /
  Secteur touché » (commande `pad-ring` 0 / 1, comme avant), explication derrière (i).
- **Traits de la barre** (`.tb1`–`.tb3`, app.css) : 1, 2, 3 traits sous S, D, T, même dessin que les traits des nombres
  armés (lot 7.6, 18 × 2 px, écart 4 px) ; le simple n'en avait pas jusqu'ici (demande de Guillaume). En partie X01, au
  Cricket et à l'entraînement.
- **Partie** : le pavé reste S / D / T puis le nombre (la couronne ne sert à aucun chiffre des parties).
- Sommaire : `tr-jeu` (rapide), `tr-jeu-triple`, `tr-jeu-double` (D / T armés), `tr-jeu-ext`, `tr-jeu-couronne`,
  `tr-jeu-secteur`, `tr-jeu-secteur-triple` (précis).

## Version 0.19.0 (lot 9.2 : partie en ligne)

Détail technique : docs/enligne.md ; cahier : docs/lot-9.md (9.2). **Aucune migration**.

- **Accueil** : EN LIGNE (ou PARTIE EN LIGNE · SALON CODE pendant une partie), réglage Réglages › Modes › En ligne
  (`modes.online`, OUI par défaut ; absent de la variante play et sans WebRTC).
- **`#/enligne`** (screens/online.js) : sans salon, choix du joueur du téléphone, CRÉER UN SALON, REJOINDRE (code) ;
  dans un salon, code en grand, QR code (qr.js, couleurs de la cible), PARTAGER LE LIEN, téléphones (statut en
  direct), réglages (modifiables chez l'hôte seulement), LANCER LA PARTIE / EN ATTENTE DE L'HÔTE / REPRENDRE LA
  PARTIE, FERMER ou QUITTER LE SALON, (i) « Comment ça marche ». `#/enligne/rejoindre/CODE` préremplit le code.
- **Jeu** (game.js, cricket.js) : `enter()` / `onlineInput()` envoient la saisie à l'hôte ; `registerOnlineGame`
  applique ses opérations ; `onlineCover()` couvre le pavé (ou la cible, en paysage) quand ce téléphone n'a pas la
  main : « À <joueur> », PAUSE (hôte : PASSER SON TOUR, EXCLURE), RECONNEXION. Message bref (`.ontoast`) quand une
  saisie est refusée. Pause : ARRÊTER LA PARTIE POUR TOUS (hôte) ou QUITTER LA PARTIE EN LIGNE ; pas de suppression.
  Fin de manche : MANCHE SUIVANTE sur le téléphone du gagnant ; fin de partie : RETOUR AU SALON.
- **Joueurs** : section « Adversaires en ligne » (AJOUTER). **Stats et classement** : TOUTES / LOCALES / EN LIGNE.
- Sommaire : `enligne`, `enligne-erreur`, `enligne-hote`, `enligne-invite`, `enligne-attente`, `enligne-pause`,
  `enligne-reconnexion`, `enligne-cricket`.

## Version 0.18.0 (lot 9.3 : saisie à la voix)

Cahier : docs/lot-9.md (9.3) ; avancement : docs/lot-9-avancement.md. **Aucune migration** : réglages d'affichage
nouveaux `voiceInput` (OUI par défaut) et `voiceAsked` (explication du micro déjà vue).

- **Analyse** (src/engine/voice.js, pur, tests/voix.test.js) : `parse(phrase)` → actions `{ dart }` / `{ cmd: 'undo' |
  'validate' }` dans l'ordre de la phrase ; `interpret(propositions)` prend la première si elle est comprise, sinon les
  suivantes seulement si elles disent toutes la même chose (sinon `AMBIGUOUS`). Vocabulaire : simple / double / triple
  (+ variantes « tripe », « doublé »…), nombres en lettres (« vin », « vain » = 20 ; « dix sept » = 17, « vingt cinq » =
  25, « vingt et un » = 21 refusé) ou en chiffres, notation T20 / D16 ; « intérieur » / « extérieur » juste après un
  simple de 1 à 20 (ou entre « simple » et le nombre) ; bull / bulle / centre / cinquante / double bull = 50 ; 25 /
  demi-bull / simple bull = 25 ; dehors / raté / zéro / à côté / hors cible = 0 ; mots de liaison ignorés (et, puis,
  euh, le, dans…). Tout autre mot (« de » pris pour « deux ») fait refuser la phrase ; 4 fléchettes ou plus aussi.
- **Écran** (src/ui/voiceinput.js) : chaque écran de saisie s'inscrit (`registerVoice(route, { ready, play, undo,
  validate })`) — X01 (`#/jeu`), Cricket, entraînement. Fléchettes posées une à une comme au pavé (mêmes sons,
  annonces, célébrations) ; refusées pendant une volée en attente de VALIDER (« N fléchettes en trop, ignorées ») ou
  après une fin de manche (l'écran a changé). « valider » = VALIDER ; à l'entraînement (pas de VALIDER), rien. X01 : la
  couronne est oubliée (comme le pavé de partie) ; entraînement : gardée (`ring`). Pas de position : stats comme le pavé
  (centre de la case, mention d'approximation).
- **Micro** : X01, touche VOIX dans la rangée S / D / T (portrait ; le bandeau du joueur n'avait plus la place, test de
  chevauchement) et entre ANNULER et VALIDER (paysage) ; Cricket et entraînement, bouton dans le bandeau à côté de la
  pause. En portrait, pendant l'attente de VALIDER, le bouton VALIDER couvre le pavé (et la touche VOIX) : « valider »
  se dit alors dans la même phrase, ou on touche VALIDER. Vidéo inverse et pictogramme qui clignote pendant l'écoute ;
  nouvel appui = fin de l'écoute. Absent si le réglage est NON, sans moteur (navigateur sans SpeechRecognition, APK sans
  service vocal) ou si `blockVoice` est posé (prévu pour 9.4, appel audio).
- **Phrase entendue** (`.vline`, calque en haut à gauche, sans prendre les appuis) : « J'ÉCOUTE… » et la phrase
  partielle, puis les fléchettes prises (T20 · D16 · 20 INT. · ANNULÉ · VALIDÉ) et la phrase entre guillemets, ou le
  message d'erreur ; 7 s. **Confirmation dite** (si les annonces sont actives) : « triple 20, double 16 », sauf si
  l'écran a déjà annoncé quelque chose (total de la volée, bust) : elle le couperait.
- **Explication** (APK, première fois, micro pas encore accordé) : fenêtre « Saisie à la voix » (ce qui est écouté,
  quand, par qui ; rien d'enregistré) avec AUTORISER LE MICRO, puis Android demande. Micro refusé : message vers les
  réglages d'Android.
- Moteur : APK → passerelle (docs/android.md « Saisie à la voix ») ; navigateur → `SpeechRecognition` /
  `webkitSpeechRecognition` (`fr-FR`, 5 propositions), pour la future version web.
- Sommaire : scènes `voix-ecoute`, `voix-entendu`, `voix-trop`, `voix-erreur`, `voix-explication`, `voix-cricket`,
  `voix-entrainement`. Tests : tests/voix.test.js (analyse), tests/voix-parcours.test.js (moteur simulé, navigateur et
  APK).

## Version 0.17.1 (23/11 : choix de la zone au pavé)

Demande de Guillaume sur maquettes (A, B, C proposées en images ; « je prends B et C, sélectionnable dans les
réglages »). Après le nombre, le choix de la zone (training.js › `zonePick`) a deux présentations, réglage `zonePad`
(Réglages › Saisie › Choix de la zone ; défaut `'rangees'`, aucune migration) :

- **Rangées** (B) : une touche par zone dans l'ordre de la cible, du bord vers le bull — DOUBLE, SIMPLE EXT. (côté
  double), TRIPLE, SIMPLE INT. (côté bull) ; trois rangées (DOUBLE, SIMPLE, TRIPLE) si « Simple intérieur / extérieur »
  est désactivé. À gauche, la tranche du secteur aux couleurs de la cible (`zoneTone` : noir et rouge, ou crème et vert,
  classe `zcream`). Double : fond gris, 2 barres ; triple : fond noir de la cible (`--board-black`, les deux thèmes),
  3 barres ; barres à la couleur des doubles et triples du secteur.
- **Secteur** (C) : la part de cible dessinée en grand (SVG, pointe vers le bull sous l'écran, `slice`), aux vraies
  couleurs ; chaque bande est la commande (`path[data-act="tr-zonepick"]`, appui au relâcher comme les touches) ; 2 et
  3 barres blanches sur le double et le triple. Sans intérieur / extérieur, les deux bandes du simple donnent SIMPLE.

Les commandes restent `tr-zonepick` (`in`, `out`, `s`, `d`, `t`) ; zone visée en tirets (`aimz`). Sommaire :
`tr-jeu-secteur`, `tr-jeu-secteur-simple`. Test : tests/lot8-appli-parcours.test.js.

## Version 0.17.0 (lot 8 du 23/11 : modes, bienvenue, réglages, exports, installation)

Cahier des charges du 23/11, sections 6 à 9 ; avancement : docs/lot-8-avancement.md. **Aucune migration** : réglages
d'affichage nouveaux (`modes`, `setup`, `profile`, `updSnooze`, `heatScale`), champs facultatifs de la sauvegarde
(`settings.soiree`, `settings.training`).

- **Modes** (6.1, store.js › `appModes`, `setMode`) : `{ train, soiree }`, jamais les deux éteints. Sans réglage
  enregistré : l'entraînement, et la soirée si le téléphone a déjà des parties, plusieurs joueurs ou une soirée (une
  installation d'avant garde tout). Soirée éteinte : accueil « entraînement » (S'ENTRAÎNER, Stats d'entraînement,
  Armurerie, Conseils, Tutoriel, Réglages, Nouveautés), entraînement au nom du profil (`profilePlayer`, réglage
  `profile`), sans choix de joueur. Rien n'est effacé.
- **Bienvenue** (6.2, screens/welcome.js) : premier lancement (`firstRun`) → carte de bienvenue à l'accueil (choix des
  modes, COMMENCER LA MISE EN PLACE, TUTORIEL, PLUS TARD ; APK : IMPORTER UNE SAUVEGARDE). `#/bienvenue/<étape>` :
  modes, nom, avatar (icône et fond), jeu de fléchettes (ou CRÉER MON JEU), fin ; PASSER à chaque étape. Réglage
  `setup` `{ started, step, done }` ; tant que `done` manque, carte « Terminer la mise en place » à l'accueil et dans
  Réglages › Profil. Une installation d'avant (joueurs, parties ou séances) est considérée comme mise en place.
- **Saisie au pavé** (demande de Guillaume du 23/11, après le cahier) : réglage `padRing` (Réglages › Saisie, désactivé par
  défaut). Désactivé : après le nombre, SIMPLE (sans anneau : point au milieu du secteur pour les distances), DOUBLE,
  TRIPLE ; activé : SIMPLE INT., SIMPLE EXT., DOUBLE, TRIPLE (comme la 0.15.0). Remplacé en 0.19.1 (secteur entier / touché).
- **Tutoriel** (6.3) : `#/tutoriel`, six pages à faire défiler (scroll-snap) ; Réglages › À propos, accueil entraînement.
- **Réglages** (7.1) : Mises à jour (en tête), Profil, Modes de l'application, Matériel, Affichage (thème, mode nuit,
  cartes de chaleur), Son et animations, Données et sauvegarde, À propos (nouveautés, tutoriel, installer, à propos),
  puis « Développement » replié (`s2-diag`) : tests de la voix, des sons, de la vibration, sommaire de maquette,
  diagnostic. Sauvegarde, import et export restent dans « Données et sauvegarde ».
- **Mise à jour** (7.2) : coquille (Updater.java) : recherche à chaque ouverture, au plus une fois par 10 min
  (`MIN_GAP`) ; release dont les notes contiennent « [important] » : `important`. Accueil : carte `.updcard`
  (METTRE À JOUR en rouge, battement léger sauf animations coupées ; PLUS TARD = `updSnooze` 3 jours, absent si
  importante). Réglages : carte Mises à jour en tête, bouton INSTALLER rouge.
- **Exports** (8.2, 8.3 ; depuis le lot D3 : `trainexport.js › exportData`, bloc « Exporter » de Stats › Entraînement › Exercices) : FEUILLE À PARTAGER (src/ui/trainreport.js, A4 image ou PDF,
  `strela-entrainement-…`) et EXPORT POUR UNE IA (src/engine/aiexport.js, `strela-analyse-….md`, partager ou copier),
  côte à côte, sur les filtres de l'écran. Bridge.saveFile accepte ces deux noms (.md en text/plain).
- **Installer** (9.1, 9.2) : lien stable `releases/latest/download/strela.apk` ; page installer.html (Pages, version
  remplie au build) et écran `#/installer` (PARTAGER / COPIER LE LIEN) avec le même guide (src/ui/installguide.js).

## Version 0.24.1 (26/11 : lot 9.6 A, séances d'entraînement des amis)

- Profil d'un ami › Résumé, bloc « Ami » : section **Synchronisation** (`.frsync`) — ce téléphone (dernière
  synchronisation), son téléphone (vu…), séances et parties reçues de chez lui, note sur quand une séance part, bouton
  **RESYNCHRONISER** (`fr-resync` : tout renvoyer, tout recevoir de nouveau, sans doublon ; message dans le bloc).
- Jeu de fléchettes d'une séance inconnu ici : « Jeu inconnu » (avant : « ? ») au détail, aux stats, à l'export.
- Le reste est côté synchronisation : docs/cloud.md « Séances d'un ami (0.24.1) ».

## Version 0.25.0 (26/11 : lot 9.6 B et C, stats contextuelles et sons contextuels)

### B. Stats contextuelles
- Calculs purs : src/engine/evolution.js (tests/evolution.test.js, chiffres faits à la main) ; affichage :
  src/ui/evolution.js. Chaque chiffre : libellé en clair, explication (i), sens (`dir`), forme courte pour le résumé.
- **Résumé en clair** (`.evsum`) en tête du profil › Parties et › Entraînement : `summaryLine` sur les tendances de la
  période (trends.js › trend, il faut 4 parties ou séances), au plus deux progrès et deux reculs.
- **X01 en solo** : fiche « Évolution » au détail et à la fin d'une partie (`x01EvolutionHtml`) — chaque chiffre de
  `X01_METRICS` comparé à la moyenne des parties précédentes du même joueur dans la période des stats (▲ vert
  `--good-text`, ▼ rouge `--red-text`, = pareil sous un écart `eps`), régularité, coût des busts, fin de partie
  (au-dessus / à 100 restants ou moins), répartition des volées par paliers `TIERS` (moins de 20, 20–39, 40–59, 60+).
  Stats filtrées sur X01 : bloc « Évolution · X01 en solo » (moyennes de la période et tendances) et chaque chiffre en
  courbe (`ev_<clé>` dans METRICS de trainstats.js). Pas de précision ni de dérive en X01 solo.
- **Exercices à cible** (`targetCompareHtml`) : score comparé aux séances précédentes du même exercice (période), chaque
  secteur visé comparé à la séance précédente, plus réussi / plus raté, dérive (biais moyen ≥ 9 mm, phrase
  `driftOf` et flèche sur une petite cible ; mention d'approximation pour les saisies au pavé), hors cible. Pas de
  stats X01 dans un exercice.
- **Multijoueur** (profil › Parties) : forme du soir (`formOf` : dernière soirée, sinon dernier jour de jeu, contre les
  autres parties de la période), « Face à mes amis » / « Face à moi » (`VERSUS_METRICS` : moyenne, meilleure volée,
  busts par partie, taux de victoire ; meilleur de la ligne souligné). Tableau de bord de soirée : « forme ▲ +3,2 »
  sur chaque carte.
- Libellés : « Moyenne des 9 premières fléchettes » (puce de courbe : « 9 premières fléchettes ») ; en-têtes des
  tableaux d'entraînement en toutes lettres (ils passent à la ligne, `.trtab thead th`).
- Scènes : `v96-profil-face`, `v96-stats-x01-busts`, `v96-cible-comparee` (et `tr-seance-x01`). Test :
  tests/stats-contexte.test.js.

### C. Sons contextuels
- Verdict de chaque fléchette : src/engine/verdict.js (tests/verdict.test.js : table par mode). `x01Verdict` (scoring :
  triple réussi, riche dès le T15 ; zone de finition : réussie si elle laisse une finition ; finition ; bust),
  `cricketVerdict` (marques comptées), `targetVerdict` (cible visée : dedans, bon secteur, à côté). Un nouveau mode
  n'a qu'à fournir son verdict ; `verdictSoundKey` → son.
- feedback.js : sons `v-hit`, `v-rich`, `v-neutral`, `v-miss`, `v-off` (série : `verdictSound` monte d'un demi-ton par
  réussite de suite, 7 au plus ; remise à zéro au changement de joueur), `visit-good` (60 et plus), `end-win` /
  `end-ok` / `end-meh` (fin d'exercice : objectif tenu, pas tenu, incomplet), `record`, `badge`, `badge-gold`
  (rang en or), `defi-in` (arrivée, en partie et en X01 solo), `defi-ok`, `defi-ko`. Gardés : touches (`undo`,
  `validate`), bust, 180, nuls, sons des animations de tour.
- Priorités (`PRIO`) : record > badge > défi > fléchette — un son plus bas est sauté pendant qu'un plus haut joue.
- Réglages › Son et animations (sons à OUI) : volume (`soundVolume` : 25, 50, 75, 100 %, gain commun) et familles
  (`soundFamilies` : touches, verdicts, evenements, fins). `store.audioCall` (à poser par un futur audio en ligne)
  coupe ces familles. Aucune migration (réglages d'affichage).
- Branché : game.js (`x01DartVerdict`), cricket.js (`ckDartVerdict`), training.js (`trVerdict`, `endSound`).
  Test : tests/sons-parcours.test.js ; tests/annonces.test.js suit les nouveaux sons.

## Version 0.26.0 (26/11 : refonte des infos, proposition A « deux espaces » ; partie comptée dès la dernière fléchette)

Demande de Guillaume : parties et entraînement séparés, mêmes indicateurs des deux côtés, d'une stat au déroulé, accès et
listes identiques, tuiles plutôt que défilement. Inventaire, organisation et indicateurs : docs/refonte-infos.md. Choisi
sur maquettes : **A « deux espaces »**, avec « un menu d'accueil clair avec le minimum d'infos ».

- **Espace** : `currentSpace()` (src/ui/screens/infos.js) = 'p' (parties) ou 'e' (entraînement), d'après les modes
  allumés et le réglage existant `statsMode` ('soiree' | 'train') ; bascule `spaceSwitch` (rien si un seul mode).
- **Accueil** (v2/home2.js) : bande STRELA, bascule, REPRENDRE ou bienvenue, action principale de l'espace (NOUVELLE
  PARTIE + SOIRÉE / EN LIGNE, ou S'ENTRAÎNER), six tuiles `.tile3` (pictogramme et nom seulement) :
  Parties = Historique, Stats, Records, Badges, Joueurs, Classement ; Entraînement = Séances, Stats, Records, Badges,
  Armurerie, Conseils. Réglages et version en pied de page. Plus de cartes « dernière partie » ni « en tête ».
- **Stats en tuiles** `#/tableau/<p|e>/<joueur>/<famille>` : joueur, période (7 J / 30 J / TOUT, TOUT par défaut),
  familles en grille 3 × 2 (Score, Volées, Finition, Précision, Cricket, Résultats | Exercices). Chaque tuile : valeur,
  tendance (3 dernières contre celles d'avant, pas sur un record), mini-courbe, source ou précision ; elle ouvre sa fiche.
  « TOUT LE DÉTAIL » mène aux anciens onglets du profil (au fil des verres, carte de la cible, exports… restent là).
- **Fiche** `#/indicateur/<p|e>/<joueur>/<clé>` (ou `ex-<exercice>`) : valeur, VOIR LA VOLÉE / PARTIE / SÉANCE, courbe
  (un point = une partie ou séance, lien), explication, meilleures et pires (volées) ou meilleures et dernières.
- **Records** `#/records/p/<joueur>` (depuis toujours ; ceux de l'entraînement : lot D3, blocs de Stats › Entraînement) : meilleure volée, meilleure moyenne, plus grosse finition,
  manche la plus courte, meilleur départ, le plus de 100+, Cricket, meilleur score de chaque exercice ; chacun ouvre sa
  volée ou sa partie / séance.
- **Séances** `#/seances` : historique des séances, même rangement que celui des parties (classes `hlist`, `hgroup`) :
  par jour, filtres joueur, type, mois ; une ligne ouvre la séance.
- **Déroulé ouvert sur une volée** : `#/partie/<id>/v<n>` (case n-1 du tour par tour ouverte et montrée, une seule fois
  en arrivant), `#/entrainement/seance/<id>/v<n>` (volée surlignée, panneau sur la cible sous sa ligne) ;
  `#/cricket/partie/<id>/v<n>` ouvre la partie. Dans une séance, un appui sur une volée l'ouvre (`tr-vsel`).
- **Moteur commun** src/engine/indicators.js : `asGame` (séance X01 / Cricket → partie à un joueur), `x01Indicators`,
  `cricketIndicators`, `exerciseBests` ; chaque meilleure ou pire valeur garde `ref` { kind, id, visit } (+ tour, manche).
  « Doubles touchés » (part des fléchettes dans un double, 50 compris) et « Réussite au double de fin » sont deux chiffres.
  Test : tests/indicateurs.test.js (une partie et une séance aux mêmes fléchettes : mêmes chiffres).
- **En ligne** (demande de Guillaume, même version) : `#/enligne` montre en haut les amis connectés (présence en direct,
  pastille) et hors ligne (« vu il y a… »), en bas les profils locaux du téléphone (moi d'abord) ; un appui ouvre le
  profil. La présence redessine aussi cet écran (presence.js › redraw).
- Sommaire : section 0.26.0 (scènes `v26-…`). Aucune migration.

## Version 0.26.1 (08/12 : lot A « Identité »)

- **Règle** : l'entraînement est toujours au nom du profil principal. `trSetup()` (training.js) renvoie `profilePlayer()`
  quel que soit le mode soirée ; `startTraining` (store.js) force le profil ; la rangée de joueurs et l'action `tr-player`
  sont supprimées ; `tr-again` relance au nom du profil. Le `player` mémorisé dans le réglage `training` est ignoré et
  purgé au chargement (`cleanTrSetup`).
- **Détail d'une séance** : « Autres actions » (replié) contient METTRE DE CÔTÉ, CHANGER DE PROFIL (profils locaux
  seulement, choix puis CONFIRMER) et SUPPRIMER.
- **Séances à trier** (`#/entrainement/tri`, trainsort.js, actions `tri-…`) : cartes à cases à cocher (date, exercice,
  résultat clé, profil), RATTACHER À MOI et SUPPRIMER par séance et en bloc, TOUT COCHER, (i) explicatif, suppression
  confirmée. Bandeau `.tsbanner` sous l'action principale de l'espace Entraînement de l'accueil, tant qu'il reste des
  séances (`trainingsToSort()` : non reçues, d'un autre profil local, ni ami ni distant).
- Sommaire : scènes `v261-…`. Tests : tests/identite-entrainement.test.js, tests/identite-parcours.test.js.

## Version 0.27.1 : départs 101 et 201

Sélecteur de départ à 5 valeurs (Nouvelle partie `.seg`, En ligne, puces de l'entraînement X01) ; libellé du jeu
« 101 à 701 » ; le handicap par joueur fait le tour des 5 départs. Rien d'autre ne change à l'écran.

## Version 0.27.3 (09/12 : lot C2, résumé d'une partie)

- **Où** : en haut du détail d'une partie X01 (`#/partie/<id>`, src/ui/screens/history.js) et de Cricket
  (`#/cricket/partie/<id>`, cricket.js). Bloc : src/ui/screens/resume.js ; calculs purs : src/engine/resume.js
  (tests/resume-partie-parcours.test.js). Maquette : docs/maquettes-refonte-stats/04-resume-partie.html.
- **Contenu** : en-tête (avatar, étoile si victoire, date, « Victoire contre … · n volées » / défaite / abandon), sélecteur de
  joueur s'ils sont plusieurs (profil principal par défaut, sinon le gagnant), six tuiles X01 (Moyenne / 3 fl., Meilleure
  volée, Fléchettes dans un double, Fléchettes dans un triple, Fléchettes pour finir, Réussite au double de fin) ou cinq au
  Cricket (MPR, Marques, Meilleure volée de marques, Fléchettes pour finir, Victoires). Chaque tuile : valeur, flèche, écart,
  « habitude X » (engine/habit.js : moyenne des parties précédentes du joueur, hors la soirée en cours et les parties
  postérieures ; « Fléchettes pour finir » ne compte que les parties du même départ), fiche indicateur au toucher (sauf
  « Fléchettes pour finir », sans fiche). Sans habitude : « pas encore d'habitude », pas de flèche. Phrase de progression
  (evolution.js › summaryLine), (i) « Habitude : c'est quoi ? » replié, carte de chaleur de la partie.
- **Dessous, repliés** (detailFold) : Tour par tour (s'ouvre d'office pour `/v<n>` et la fenêtre d'un badge), Les joueurs
  (ancien tableau), Verres ; Fiche de score et suppression restent visibles. Une partie reçue d'un ami : ni suppression ni
  correction des verres. Cricket : Classement, Tableau final, Volées repliés.
- **Un chiffre une fois** : l'ancien en-tête (date, nombre de fléchettes, tableau des joueurs) a disparu du haut ; le nombre de
  fléchettes est dans la légende de la carte, les joueurs sont dans un bloc replié. Libellés : glossaire (clé nouvelle
  `dartsToFinish`).
- **Chemin d'un ami** : Stats › PARTIES › sélecteur › ami › ligne de la dernière séance › résumé = 4 appuis après l'accueil de
  Stats. Séance d'entraînement d'un ami : détail en lecture seule (mention « vient du téléphone de … »), aucune action.
- Sommaire : scènes `resume-partie`, `resume-partie-cricket`. Aucune migration.

## Version 0.27.4 (09/12 : lot C3, clôture automatique et bandeau « séance en cours »)

- **Règle** (moteur pur src/engine/autoclose.js, tests/cloture-auto.test.js) : une soirée (mode soirée) ou une séance
  d'entraînement ouverte est close après **6 h d'inactivité** (6 h 00 pile compte ; une horloge qui recule ne clôt rien),
  constatée à l'ouverture de l'appli (app.js, après `openStorage`) et à chaque `visibilitychange` visible
  (store.js › `autoCloseSweep`, `watchAutoClose`) ; **jamais par minuterie**. Fin enregistrée = dernière activité.
- **Activité** : début, dernier verre (hors partie et dans les parties), fin / dernière fléchette (`finishedAt`) et
  `activeAt` (dernière écriture, posée par `stampFinish` à chaque fléchette, ANNULER, VALIDER d'une partie, d'un Cricket ou
  d'une séance) des parties de la soirée, des parties de Cricket jouées depuis son début, et `activeAt` de la soirée
  (`saveSoiree` : verre, joueur ajouté ou retiré). Les fléchettes n'ont pas d'horodatage : d'où `activeAt`.
- **Champs facultatifs, aucune migration** : `activeAt` (partie ouverte, séance ouverte, soirée), `autoClosed: true` (séance
  rangée par la clôture automatique), réglage `autoclose` (avis à montrer : { kind, id, closedAt, at, soiree?, claims? }, 3 jours
  au plus). Un enregistrement ouvert d'avant la 0.27.4 n'a pas d'`activeAt` : à la première ouverture on le note à
  « maintenant » (jamais de clôture à l'aveugle), il ne peut donc se clore qu'au lancement suivant, 6 h plus tard.
  Sauvegarde : `activeAt` (partie ouverte, séance ouverte, soirée) et `autoClosed` voyagent ; l'avis, lui, n'est pas exporté.
- **Soirée close** : l'état de la soirée disparaît comme à TERMINER LA SOIRÉE (même code : `endSoireeCore`, désormais en une
  seule transaction), les verres pris hors partie vont dans la dernière partie de chacun. **Décision non destructive** : une
  partie à moitié jouée de la soirée n'est ni supprimée ni abandonnée, elle reste « en cours » et se reprend par REPRENDRE ;
  elle garde son identifiant de soirée (elle reste rangée dans la soirée close). La soirée n'a pas de champ « fin » durable
  (comme à la fin manuelle : elle se lit dans ses parties) ; la fin automatique est dans l'avis et au journal.
- **Séance close** : `closeTraining({ auto: true }, dernièreActivité)` : fin = dernière activité, `stopped` si elle n'était pas
  finie, `autoClosed: true` ; une séance sans fléchette est supprimée sans message (comme TERMINER).
- **ROUVRIR** (`reopenAuto`) : séance : redevient la séance en cours (fin effacée, `finishedAt` = l'ancienne fin si elle était
  finie, `activeAt` = maintenant) ; soirée : la copie gardée dans l'avis revient, et les verres déplacés dans les parties à la
  clôture leur sont repris (un pour un, par instant). Impossible (bouton absent) si une autre soirée / séance est ouverte entre
  temps. Une seule transaction avec la mise à jour des avis. Journal (catégorie APPLI) : clôture, réouverture.
- **Bandeau** (src/ui/session-banner.js, maquette 07) : « SÉANCE EN COURS · durée · n parties (ou exercices) · Soirée /
  Entraînement · depuis hh:mm », TERMINER (52 px) puis « Terminer la soirée ? NON / OUI » sur une ligne (retour d'Android :
  `sess-end-no`). Même fin que les écrans (`endSoiree` + sauvegarde automatique ; `closeTraining`), fin = maintenant. Sur
  l'accueil (les deux espaces), Stats (#/stats) et Stats › Parties. **Revue du 09/12** : le bandeau REMPLACE les boutons « SOIRÉE EN COURS » /
  « ENTRAÎNEMENT EN COURS » de l'accueil (plus de doublon) ; il porte un lien OUVRIR (soirée ou séance) à côté de TERMINER ; dans
  Stats il n'affiche pas le nombre de parties (durée et heure de début seulement : il contredirait « Dernier événement » / la
  carte Dernière séance). Compte : séance de jeu « 1 partie solo », exercices : nombre de séries.
  Avis : bandeau inverse « … du 07/12 terminée automatiquement (6 h d'inactivité) », ROUVRIR, fermer.
- **Aucune perte de données** (revue du 09/12, tests/cloture-donnees.test.js) : à la clôture automatique les verres hors partie
  ET ceux d'une partie en cours encore vide vont dans la dernière partie close de la soirée (celle du joueur, sinon la dernière
  partie X01 ou Cricket de la soirée : spectateur, soirée de Cricket) ; sans partie pour les accueillir, la soirée n'est PAS
  clôturée (jamais de verre seulement dans l'avis). `archiveCurrent` d'une partie vide d'une soirée déjà close rend aussi ses verres
  à la dernière partie de la soirée. Avant d'écrire, la base est relue (`verifyAgainstDb`) : si `activeAt`, les fléchettes, les
  verres ou les parties de la soirée ont changé (autre onglet), rien n'est clos ni écrit (la mémoire n'est jamais remplacée par la base) ; la
  clôture est asynchrone (`autoCloseSweep` rend { notices, changed }). `resaveAll` retire les clés `soiree` / `autoclose` vides ;
  REMPLACER TOUT vide les avis ; une soirée sans `activeAt` reçoit « maintenant » à la première ouverture comme une séance ;
  les parties de Cricket reçues d'un ami ne comptent pas dans l'activité ; ROUVRIR une séance restitue `setId` / `setChanges`
  d'avant le rangement (gardés dans l'avis) et rend les verres d'une partie vide à cette partie (pintes comprises).
- Sommaire : scènes `seance-en-cours`, `seance-en-cours-stats`, `seance-en-cours-terminer`, `seance-cloturee`. Tests :
  tests/cloture-auto.test.js (moteur, champs, sauvegarde, synchro), tests/cloture-parcours.test.js (vraie appli).

## Version 0.28.0 (09/12 : lot C4a, la soirée alignée sur le glossaire)

- **Chiffres** : `soireeModel` lit `x01Indicators` / `cricketIndicators` (via `x01Sources` / `cricketSources`) ; plus de calcul à part. Libellés
  et définitions viennent de `glossary.js` (`label`, `shortLabel`, `defOf`) : tableau de bord, rapport (feuilles A à D) et résumé à partager.
  Nouvelle entrée `form` (Forme du soir) ; `x01Indicators.misses` ajouté.
- **Cricket** : les parties de Cricket n'ont pas d'identifiant de soirée (aucune migration) ; `soireeCricketGames` (engine/soiree.js) les
  rattache par le temps (depuis le début de la première partie X01, jusqu'à 6 h d'inactivité, avant le début d'une autre soirée ; parties
  d'amis exclues). Classement = `rankPlayers` (victoires X01 + Cricket) : podium, ordre des cartes ; bloc « Cricket » (MPR, Marques,
  Meilleure volée de marques) ; parties listées (« CK ») et dans la chronologie du rapport ; « qui bat qui » : le gagnant d'un Cricket passe
  devant les autres. Numéro de partie (« P2 ») = rang dans l'ordre du soir, X01 et Cricket ensemble.
- **Forme du soir** : `formOfEvening`, avec l'habitude (`habit`) affichée à côté.
- **Mise en page** : podium (victoires seulement), puis blocs `detailFold` (clés `dash-…`, états dans statsui.js) fermés d'office avec une ligne de
  résumé, sauf « Joueurs ». Carte d'un joueur : six chiffres (Moyenne, Meilleure volée, Volées à 100+, Busts, Fléchettes dans un triple,
  Réussite au double de fin), le reste dans « Tous les chiffres » replié (Moyenne des 9 premières, Pire volée, 140+, 180, Fléchettes dans un
  double, Plus grosse finition, Manche la plus courte, Dans le 1, Bulls, Fléchettes hors cible) ; défis, badges et verres ont leur bloc. Les (i)
  du tableau de bord sont devenus une note en pied de chaque bloc. Hauteur de la page de la soirée de maquette : ~4300 px → ~2700 px (blocs fermés).
- **Un chiffre une fois** : chaque case porte `data-ind` (clé du glossaire) et `data-who` (joueur, `ck:` + joueur, ou « soirée ») ; le test
  tests/soiree-glossaire.test.js vérifie les libellés et l'absence de doublon écran ouvert.

## Version 0.28.0 (09/12 : lot C4b, le ménage de la refonte Parties)
- Accueil des Parties : plus d'Historique (5 tuiles). Profil = identité (voir docs/decisions-refonte-stats.md « Lot C4b »), onglet Parties retiré.
- Stats › Parties : nouveaux blocs repliés « Courbe partie par partie », « Face à mes amis », « Toutes les parties » (→ `#/historique`), lien
  « Tableau de bord de la soirée » dans une séance de soirée, « Classement par chiffre » dans le bloc Classement.
- Routes : `src/ui/redirects.js` (table pure), `#/stats/parties/<joueur>` (lien direct). Fichier `screens/statsblocks.js` (ex `v2/stats2.js`).
- Scènes du sommaire « Stats joueur » : maintenant Stats › Parties (`v78-stats-*`, `ck-stats`, `v96-profil-face`) ; retirées : `v24-profil-parties*`, `v26-tableau*`.

## Version 0.29.0 (09/12 : lot D1, Stats › Entraînement : entrée et Exercices)
- **Routes** : `#/stats/entrainement` (entrée : deux cartes EXERCICES et PARTIES SOLO, dernière séance et deux chiffres chacune),
  `#/stats/entrainement/exercices` (maquette 05a), `#/stats/entrainement/parties` (page minimale : dernière séance, chiffres existants,
  renvoi vers `#/seances` et `#/tableau/e` ; le lot D2 la remplit), `#/stats/entrainement/<joueur>` (le choisit puis ouvre l'entrée).
  La redirection `#/stats/entrainement` → `#/tableau/e` est supprimée. Fiche d'un chiffre : `#/indicateur/e/<joueur>/<clé>/stats` (retour vers Exercices).
- **Fichiers** : `src/engine/statsentrainement.js` (calculs, pur, tests/stats-entrainement.test.js), `src/ui/screens/statsentrainement.js`
  (écrans, état `se`, actions `se-*`, scènes du sommaire `stats-entrainement*`, `stats-exercices*`, `stats-parties-solo`) ; `statsui.js` :
  `statsFilterBar({ train })`, `filtersSheet({ train })` (période, exercice, jeu de fléchettes), `pickedTrainPlayer()`, `playerPicker / playerSheet({ train })`.
- **Écran Exercices** : dernière séance (tableau exercice / résultat clé / objectif tenu), séances précédentes par jour, 4 chiffres clés
  (Précision cm, Dans la cible, Groupement cm, Séances ; flèche « dernière séance ▲ / ▼ » contre l'habitude, habitude écrite), courbe de
  précision par séance, détails repliés : tendances par exercice (+ précision et groupement sur 10 séances), dernier et meilleur (avec
  objectif), par jeu de fléchettes, niveau et séances tenues, badges et petits défis, impacts (hors cible, simples int. / ext., bulls,
  approximations du pavé), carte de chaleur, courbe d'un chiffre (zoom, tous les chiffres), toutes les séances.
- **Rien n'est supprimé** : `trainstats.js`, `#/tableau/e`, l'onglet Entraînement du profil, `#/seances` restent jusqu'à D3. Liens redirigés vers
  le nouvel écran : tuile Stats et « toutes les séances » de l'accueil Entraînement, « Voir ses stats d'entraînement » du profil, bascule Soirée /
  Entraînement des anciens écrans.

## Version 0.29.0 — lot D2 (Parties solo, fiche d'une partie solo)
`#/stats/entrainement/parties` : sélecteur X01 | CRICKET, filtres période / départ / jeu de fléchettes, dernière séance (une journée de parties solo, une
ligne par partie vers sa fiche), chiffres clés contre l'habitude, courbe, blocs repliés (évolution, triples et doubles, parties par départ, carte de
chaleur, jeux de cible et badges, toutes les séances) ; sélecteur de source SOLO | PARTIES | LES DEUX. Fiche `#/entrainement/seance/<id>` d'un X01 /
Cricket solo : résumé de partie (10 tuiles en X01), carte, tour par tour replié, « Note et autres actions ». Décisions : docs/decisions-refonte-stats.md « Lot D2 ».
Sommaire : scènes `stats-parties-solo`, `-ouvert`, `-cricket`, `-filtre`, `-vide`. Tests : tests/stats-entrainement-parties-parcours.test.js.

## Version 0.29.0 — lot D3 (le ménage de l'entraînement)
Liste complète des routes redirigées, fichiers supprimés et informations déplacées : docs/decisions-refonte-stats.md « Lot D3 ».
- **Routes** : `#/tableau/e…`, `#/entrainement/stats`, `#/joueur/<id>/entrainement`, `#/records/e…` → `#/stats/entrainement` (`src/ui/redirects.js`).
  Gardés : `#/seances`, `#/indicateur/…`, `#/records/p`, `#/entrainement/seance/<id>`, `#/entrainement/tri`, Armurerie, Conseils.
- **Supprimés** : `src/ui/screens/trainstats.js`, tableau en tuiles (`infos.js › dashboardScreen`), Records d'entraînement, onglet Entraînement du profil.
- **Ajoutés** (blocs repliés) : « Exporter » (Exercices ; `src/ui/trainexport.js`, FEUILLE À PARTAGER et EXPORT POUR UNE IA, actions `tx-…`),
  « Records » et « Par jeu de fléchettes » (Parties solo) ; la colonne « Meilleure » de « Dernier et meilleur » porte la date et ouvre la séance.
- **Accueil Entraînement** : S'ENTRAÎNER, bandeaux (séance en cours, tri), quatre tuiles Stats, Badges, Armurerie, Conseils. **Profil** : onglets Résumé et
  Badges ; « Voir ses stats d'entraînement » aussi pour un ami.
- Tests : `routes-redirections` (table, retour, pas de boucle), `indicateur-unique` (accueil Entraînement, profil, Exercices avec Exporter, Parties solo avec
  Records), `stats-entrainement-parties-parcours` et `stats-entrainement-parcours` (blocs, exports) ; anciens parcours de l'onglet réécrits sur Stats › Entraînement.

## Écarts en pastille (après 0.35.0)

Les tuiles de chiffres clés (Stats › Parties, Stats › Entraînement › Exercices et Parties solo, résumé d'une partie) montrent l'écart à l'habitude
en pastille ; code commun : `src/ui/deltapill.js`.
- **Couleur = mieux / moins bien** d'après `dir` du glossaire (pas d'après le signe) : vert (`--board-green`) mieux, rouge (`--red`) moins bien, contour neutre « = égal ».
- **Triangle et signe = la vraie variation** : ▼ −0,9 bust est vert (moins de busts = mieux). Les mots « mieux » / « moins bien » restent dans `title` et `aria-label`.
- **Unité écrite et accordée** : pts, busts, volées, marques, bulls ; singulier sous 2 (« +1 bust », « +1,5 pt ») ; `%`, `mpr`, `fl.`, `cm`, `m.` invariables. Un écart de **taux** s'écrit en `%` (« −0,5 % »), jamais en « pts ».
- **Carré ↑ / ↓** près du libellé (`.sens`, `aria-label`) : ↑ plus haut = mieux, ↓ plus bas = mieux ; légende `sensKeyHtml` au-dessus du bloc, limitée aux sens présents.
- **Stats Parties / Entraînement** : étiquette « dernière séance » au-dessus de la pastille, puis « habitude … » ; le résumé de partie n'a pas l'étiquette.
- **Comparer** : l'écart du meilleur prend le signe − quand `dir` < 0 (« G. −0,8 », `gapText`).

## Version 0.33.0 (09/12 : menu Stats, couleurs, carte de chaleur et armurerie comparées)

Détail : docs/comparer.md « Retours du 09/12 ». La tuile Stats de l'espace Entraînement (home2.js, training.js) ouvre `#/stats` ; `statsBack` ne saute plus le menu.
Menu Stats : Parties (or), Entraînement (vert), Comparer (violet) ; Stats › Entraînement : Exercices (bleu, classe `ex`), Parties solo (cuivre, classe `solo`).
Comparer : couleur d'un joueur = avatar (photo : teinte dominante, asynchrone, `refresh()` à la lecture), en-tête de famille « ■ NOM A a – b NOM B ■ »,
blocs CARTE DE CHALEUR (`cmp-chaleur`) et ARMURERIE (`cmp-armurerie`, feuille de choix du jeu, réglage `compare.setA` / `setB`).

## Version 0.32.0 (09/12 : entraînement comparé)

Stats › Comparer : bascule PARTIES | ENTRAÎNEMENT sous les cases joueur (`compare.space`), filtre de période seul, familles en miroir (docs/comparer.md « Entraînement comparé »).

## Version 0.31.0 (09/12 : Stats › Comparer)

Écran `#/stats/comparer[/<a>/<b>]` (src/ui/screens/compare.js) : deux cases joueur et ⇄, filtres communs des Stats, bascule TOUTES / ENSEMBLE, verdict,
duel direct, sept familles de critères en blocs repliés (Score ouvert d'office, résumé « a – b », barres en miroir, écart sous chaque ligne), courbe à deux lignes.
Carte COMPARER sur `#/stats`. Spécification, critères et choix : docs/comparer.md. Remplace l'écran Face-à-face et le bloc « Face à mes amis » (supprimés ;
`#/face/<a>/<b>` redirigé). Actions préfixées `cmp-` (et `face-play`, déplacée). Styles `.cmp-*` en fin d'assets/app.css. Aucune migration.
## Version 0.30.1 (09/12 : retour dans les Stats)

- Demande de Guillaume : depuis Stats › Parties ou Stats › Entraînement, le retour ne doit plus ramener à l'accueil.
- nav.js : toutes les adresses `#/stats…` forment une seule famille, avec leur arbre (`statsKey`, `statsParent`) :
  `#/stats` → `/parties`, `/entrainement` → `/exercices`, `/parties`. `statsBack()` donne le lien Retour : l'écran par lequel on
  est entré dans les Stats revient d'où on l'a ouvert (classement, soirée, accueil de l'entraînement…), sauf depuis l'accueil ;
  sinon on remonte d'un cran. Un seul mode allumé : l'entrée des Stats (une seule carte) est sautée.
- app.js : chaque page des Stats compte comme un écran pour le défilement (avancer repart du haut, remonter reprend la position).
- Test : tests/retour-stats-parcours.test.js. Aucune migration.

## Version 0.37.0 (comptage automatique)

Touche AUTO (appareil photo) dans la saisie, à la place de la touche VOIX, et écran Réglages › Comptage auto (`#/reglages/comptage-auto`).
Aucun écran de jeu ne change. La touche VOIX est masquée par défaut (réglage `voiceKey`). Détail, réseau et limites : docs/comptage-auto.md.
Aucune migration (réglages `autoscore`, `autoscoreLog`, `voiceKey`). Tests : autoscore, autoscore-parcours, passerelle, android.
