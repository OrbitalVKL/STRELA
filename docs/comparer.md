# Comparer deux joueurs (0.31.0)

Demande de Guillaume du 09/12 : « une option dans les stats pour pouvoir comparer deux joueurs entre eux sur les critères
pertinents que je te laisse déterminer ». Maquettes : /mnt/project-files/comparer/maquettes/ (A miroir, B tableau, entrée,
choix). **Retenu** : A (barres en miroir) **regroupé en blocs repliables par famille, avec l'écart affiché comme en B**.

## Où

- Stats (`#/stats`, statsentry.js) : troisième carte **COMPARER** « Deux joueurs, chiffre par chiffre », pied « DERNIÈRE
  COMPARAISON : A ⇄ B » (+ « X devant sur n critères sur m » si calculable sans coût, sinon rien).
- Écran `#/stats/comparer` (joueurs mémorisés) et `#/stats/comparer/<a>/<b>` (lien direct). Retour : `#/stats`.
- Réglage `compare` dans `store.settings` (comme `statsFilters`, voyage avec « display », **aucune migration**) :
  `{ a, b, together: false }`. Par défaut a = profil principal (`profilePlayer()`), b = le joueur avec qui a le plus de
  parties en commun (sinon le premier autre de `statsPlayers()`).
- Joueurs proposés : `statsPlayers()` (moi, amis liés, joueurs du téléphone), sans le joueur déjà dans l'autre case.

## En-tête de l'écran (de haut en bas)

1. Deux cases joueur (avatar, nom, « n parties » sur les filtres), mention CHANGER ; entre les deux ⇄ (inverse a et b).
   CHANGER ouvre une feuille « COMPARER <A> AVEC… » : sections AMIS puis JOUEURS DU TÉLÉPHONE (et MOI si on change a, ou si a n'est pas le profil principal),
   chaque ligne « n parties · m ensemble » (m = parties terminées ensemble, même base que le DUEL DIRECT : X01, même départ filtré) ; joueur sans partie sur la période : grisé, non choisissable.
2. Barre FILTRES commune des Stats (`statsFilterBar()` + `filtersSheet()` : période, départ, source), mêmes filtres
   mémorisés que Stats › Parties. Filtre de départ appliqué **à chaque joueur** (`applyFilters(…, pid)` par joueur, à
   cause du handicap).
3. Bascule « TOUTES LEURS PARTIES | ENSEMBLE SEULEMENT » (`together`) : ensemble = seulement les parties où les deux jouaient.
4. Verdict : « <NOM> DEVANT » (ou « ÉGALITÉ »), les deux nombres de critères gagnés, une bande aux deux couleurs, une phrase
   « Sur n critères où l'un fait mieux que l'autre. <A> devant : … ». Une égalité ou un critère sans sens (·) ne compte pas.
5. DUEL DIRECT (seulement s'ils ont une partie terminée ensemble, sur la période) : « 3 VICTOIRES 7 » avec les avatars,
   manches, dernière partie, abandons et parties gagnées par un tiers ; bloc replié « Les parties ensemble » (le nombre est déjà dans le titre) = la liste
   de l'ancien écran Face-à-face (`faceRow`, abandonnées à part) ; bouton JOUER UNE PARTIE ENTRE EUX (action `face-play`)
   quand ils n'ont jamais joué ensemble (comme l'ancien `faceEmpty`).

## Familles et critères (blocs repliés `detailFold`, résumé « a – b » = critères gagnés ; Score ouvert d'office)

Chaque ligne en miroir : libellé centré (+ « moins = mieux » si sens ↓), valeur de a à gauche, barre vers la gauche à la
couleur d'avatar de a, filet central, barre vers la droite à la couleur de b, valeur de b ; le meilleur en gras avec ▸ / ◂,
l'autre atténué ; **écart** sous la ligne, centré : « <Initiale ou nom court>. +6,1 » (pourcentages : « +9 pts »).
Barres : sens ↑ → longueur = valeur ÷ max des deux ; sens ↓ → longueur = min ÷ valeur. Valeur absente : « — », pas de barre,
pas de gagnant. Une ligne sans valeur des deux côtés n'est pas affichée ; une famille vide non plus.

| Famille | Critères (clé du glossaire) | Sens |
|---|---|---|
| SCORE | Moyenne / 3 fl. (`average`), Moyenne des 9 premières (`first9`), Volées à 100+ par partie (`tonsPerGame`, nouveau) | ↑ |
| FINITION | Réussite au double de fin (`checkoutRate`) ↑, Fléchettes pour finir (`dartsToFinish`) ↓ **seulement si un départ précis est filtré**, Plus grosse finition (`bestFinish`) ↑ | |
| PRÉCISION | Fléchettes dans un triple (`tripleRate`) ↑, Fléchettes dans un double (`doubleHitRate`) ↑, Hors cible (`offRate`) ↓ | |
| BUSTS | Busts par partie (`bustsPerGame`, nouveau) ↓, Moyenne perdue à cause des busts (`bustAvgLoss`) ↓ | |
| RECORDS | Meilleure volée (`bestVisit`) ↑, Meilleure moyenne (`bestAverage`) ↑, Manche la plus courte (`shortestLeg`) ↓ | |
| RÉSULTATS | Taux de victoire (`winRate`, X01 + Cricket, abandons exclus) ↑ (le nombre de parties est déjà dans les cases joueur) | |
| CRICKET (si l'un des deux en a joué) | MPR (`mpr`) ↑, Taux de victoire au Cricket (`ckWinRate`, nouveau) ↑, Meilleure volée de marques (`ckBestVisit`) ↑ | |

Jamais de totaux bruts (180, bulls, nombre de 100+) : les deux joueurs n'ont pas le même nombre de parties. Toutes les
valeurs viennent des fonctions existantes (stats.js › playerStats, indicators.js › x01Indicators / cricketIndicators,
statsparties.js › winRate, cricket.js) ; nouvelles clés ajoutées à glossary.js et docs/glossaire-stats.md.
Départ « cricket » filtré : seules RÉSULTATS et CRICKET restent.

## Courbe

« Moyenne / 3 fl. par séance », une ligne par joueur à sa couleur d'avatar (carrés pour a, ronds pour b ; si les deux
couleurs d'avatar sont identiques, b en `--dim`), dates sur l'axe, un point par séance (`groupSessions`/`sessionAverages`
de statsparties.js), un appui ouvre la séance (comme la courbe de Stats › Parties). Pas de courbe sous 2 séances au total.

## Ménage (lot qui remplace)

- Supprimés : l'écran Face-à-face (`faceScreen`, src/ui/screens/stats.js) et le bloc « Face à mes amis » de Stats › Parties
  (`versusBlock`, `versusBody`, `VERSUS_METRICS`, `versusOf` s'ils ne servent plus ailleurs).
- `#/face/<a>/<b>` → `#/stats/comparer/<a>/<b>` (src/ui/redirects.js, testé).
- Bloc Face-à-face de Stats › Parties : chaque adversaire ouvre `#/stats/comparer/<joueur>/<adversaire>`.

## Règles de calcul (relecture du 09/12)

- Égalité, gagnant et écart se décident sur la valeur **arrondie comme à l'affichage** (pourcentage entier, une décimale, entier).
- Duel direct : intersection des parties X01 filtrées par départ pour a et pour b ; départ « cricket » : pas de duel.
- Fléchettes pour finir : fléchettes de toutes les manches gagnées ÷ nombre de manches gagnées (pas une moyenne de moyennes par partie).
- Busts et volées à 100+ par partie : lus dans `x01Indicators` (`bustsPerGame`, `tons` ÷ `played`).
- Courbe d'un ami : le point ouvre la partie (`friendA` / `friendB` de `comparePlayers`), jamais une soirée.
- Scènes du sommaire : `comparer-feuille` (feuille de choix ouverte), `comparer-ouvert` (toutes les familles ouvertes), dans la grille de chevauchement.

## Entraînement comparé (0.32.0, demande du 09/12 : « publie-moi l'entraînement comparé aussi »)

Mêmes principes que les parties : barres en miroir, familles repliables avec résumé « a – b », écart chiffré sous chaque
ligne, verdict en haut, un chiffre une fois par écran, valeurs venues des fonctions existantes (statsentrainement.js,
statssolo.js, indicators.js), jamais de totaux bruts.

- **Bascule PARTIES | ENTRAÎNEMENT** sous les deux cases joueur (réglage `compare.space` = 'p' | 'e', défaut 'p' ;
  `#/stats/comparer` garde la dernière). Les deux joueurs restent les mêmes. En Entraînement, la bascule « ensemble
  seulement » et le DUEL DIRECT n'existent pas (l'entraînement est solo) ; la courbe montre la précision par séance
  (exercices) si les deux en ont, sinon la moyenne des parties solo X01.
- **Filtres** : la barre FILTRES de Stats › Entraînement (période ; le reste neutre) — même réglage `statsFilters`.
- **Joueurs** : l'entraînement appartient au profil principal et aux amis (`allTrainings()`, séances mises de côté
  exclues : `countedTrainings`). Dans la feuille de choix, en Entraînement, « n séances » ; un joueur sans séance est grisé.
- **Familles** :
  | Famille | Critères | Sens |
  |---|---|---|
  | EXERCICES (tous) | Précision (`precision`, cm) ↓, Dans la cible (`hitRate`) ↑, Groupement (`spread`, cm) ↓ | sur les exercices faits par **les deux** seulement (sinon on compare des exercices différents) |
  | Une famille par exercice commun (nom de l'exercice) | Précision ↓, Dans la cible ↑, Groupement ↓ | repliée d'office ; au plus 6, les plus pratiqués |
  | X01 SOLO | Moyenne / 3 fl. ↑, Moyenne des 9 premières ↑, Réussite au double de fin ↑, Fléchettes pour finir ↓ (départ précis seulement), Meilleure volée ↑, Busts par partie ↓ | |
  | CRICKET SOLO | MPR ↑, Meilleure volée de marques ↑ | |
  | RÉGULARITÉ | Séances par semaine sur la période (`sessionsPerWeek`, nouveau) ↑ | (un rythme, pas un total) |
- Cases joueur : « n séances » à la place de « n parties ».
- **Réalisé (0.32.0)** : `compareTraining` dans engine/compare.js. `sessionsPerWeek` = séances (jours, dayGroups : exercices et parties solo) ÷ semaines de la période
  (7 j : 1 ; 30 j : 30 ÷ 7 ; plage : sa durée ; « tout » : de la première séance du joueur à aujourd'hui) ; au moins 1 semaine. « Fléchettes pour finir » n'est montrée que si toutes
  les parties X01 solo des deux ont le même départ (les filtres de départ n'existent pas ici). Sans réglage, l'espace est Entraînement si seul ce mode est allumé.

### Corrections de relecture (0.32.0)

- Un seul exercice commun : pas de famille EXERCICES (seulement celle de l'exercice). Plusieurs : l'agrégat compte dans le verdict, les familles `ex-*` portent `detail: true` et ne comptent pas (leur résumé « a – b » reste).
- `compareTraining` remonte `x01Start` (départ unique des parties solo) : « Fléchettes pour finir (301) ».
- RÉGULARITÉ absente quand la durée retenue vaut une semaine (`weeksOf`) : elle répéterait le nombre de séances.
- Joueur b par défaut en Entraînement : le plus de séances. Sans deux joueurs en Entraînement : AJOUTER UN AMI (`#/amis`).
- Courbe de précision limitée aux exercices communs. Espace : `compareSpace()` (src/ui/comparespace.js), bascule seulement si les deux modes sont allumés.

## Retours du 09/12 sur la 0.32.0 (0.33.0, une seule livraison)

Maquettes : /mnt/project-files/comparer/maquettes-0.33/ (hors dépôt). Demande de Guillaume, dictée :

1. **Bug** : depuis l'accueil Entraînement (home2.js, tuiles de l'espace Entraînement, et l'accueil de l'entraînement
   training.js), « Stats » ouvrait `#/stats/entrainement` ; il ouvre `#/stats` (le menu). Le menu ne se saute plus
   jamais (il a toujours au moins deux cartes, avec Comparer) : `statsBack` ne renvoie plus à l'accueil depuis un écran
   de premier niveau quand un seul mode est allumé.
2. **Menu Stats** dans cet ordre : PARTIES (si le mode soirée est allumé), ENTRAÎNEMENT (si le mode entraînement est
   allumé), COMPARER en dernier. **Une couleur par entrée** (jetons de theme.css, mêlés au fond comme `--mode-*`) :
   Parties = or (`--mode-soiree`), Entraînement = vert (`--mode-train`), Comparer = violet (`--mode-compare`, nouveau,
   `--dart-violet` 34 %). Dans Stats › Entraînement : Exercices = bleu (`--mode-ex`, `--dart-bleu` 30 %), Parties solo =
   cuivre (`--mode-solo`, `--dart-cuivre` 30 %) — plus jamais la couleur des Parties ni de l'Entraînement.
3. **Couleur de chaque joueur dans Comparer** = celle de son avatar : fond de pictogramme ou d'initiales (`--av-N`), ou
   couleur dominante de sa photo (canvas, teinte la plus fréquente parmi les pixels assez saturés, mémorisée par photo).
   Couleur ramenée à une clarté lisible dans le thème (même teinte, saturation et clarté bornées). Deux couleurs trop
   proches (écart de teinte < 45°, ou deux gris) : le joueur b prend la teinte la plus éloignée d'une courte liste.
   Moteur pur : src/engine/playercolor.js (tests).
4. **Noms en tête de chaque bloc** : la ligne « Critères gagnés ■ a – b ● » devient « ■ NOM A   a – b   NOM B ■ »
   (le bouton (i) reste).
5. **Carte de chaleur** (bloc repliable CARTE DE CHALEUR, version B des maquettes) : une grande cible par joueur, l'une
   sous l'autre (chiffre de touches sur chaque secteur, échelle de chaleur du réglage), puis un tableau miroir des
   8 secteurs les plus touchés à eux deux et du bull (barres aux couleurs des joueurs). Parties : fléchettes des parties
   X01 filtrées (comme les autres blocs). Entraînement : fléchettes des séances comptées de la période. Ne compte pas
   dans le verdict.
6. **Armurerie** (bloc repliable ARMURERIE, dans les deux espaces) : le jeu de chacun (par défaut le plus utilisé :
   le plus de séances, sinon le plus récent ; choix par une feuille), dessiné à la même échelle (`dartSvg`, même
   `span`), puis pièce par pièce en miroir : poids, longueur montée, fût, pointe, tige, empennage, jeux dans
   l'armurerie, séances avec ce jeu, précision avec ce jeu. Ce qui diffère en gras, pas de gagnant, hors verdict. Jeux
   d'un ami : ceux reçus de son téléphone (`setsOfPlayer`). Aucun jeu : « Pas de jeu dans son armurerie ».
