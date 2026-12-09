# Décisions de la refonte des stats

Format : date — choix — raison. En cas de doute : l'option non destructive pour les données.

- 08/12/2026 — Fusion sans redemander dès CI verte (Guillaume, par écrit) — CLAUDE.md mis à jour.

## Lot B (0.27.0) — moteur de stats unique et glossaire

Relevé avant changement et non-régression : `tests/stats-reference.test.js` (jeu fixe `tests/stats-reference.fixtures.js` :
4 parties X01, 2 de Cricket, 4 séances solo). Tous les écarts de valeurs qui suivent sont dus à une règle ; aucune donnée
stockée ne change, aucune migration. Définitions : `docs/glossaire-stats.md`, `docs/statistiques.md`.

| # | Règle (08/12/2026) | Effet sur les valeurs |
|---|---|---|
| a | Pire volée = volées complètes de 3 fléchettes, hors volée de finition et hors bust, partout (stats.js, indicators.js, evolution.js, soiree.js). | Aucun écart sur les parties de référence (une volée close sans finition ni bust a toujours 3 fléchettes). `evolution.js › x01SoloMetrics.worst` exclut désormais une volée de finition à 3 fléchettes (elle comptait) ; soirée : même filtre pour « Pire volée ». `training.js:676` (exercice « score libre ») : volées complètes déjà seules en jeu, inchangé. |
| b | Abandons exclus des victoires et du dénominateur du taux de victoire ; `playerStats` ajoute `abandoned` et `finished` (et garde `played`) ; `cricketPlayerStats` aussi ; `headToHead` les ignorait déjà (aucun écart) ; `faceToFace` les liste à part. | Taux de victoire = victoires ÷ parties terminées : A passe de 2/4 à 2/3 sur les parties de référence ; tuile « Victoires » des Stats (« 2 / 3 · 1 abandon ») ; infos.js (Victoires, Victoires au Cricket) ; classement (« Victoires ») ; `versusOf.winRate`. |
| c | Cricket : la volée ouverte n'est pas comptée (`cricketSummary`, `cricketPlayerStats`). | Référence : B passe de 8 fl. / 5 marques / 2 parties / MPR 1,875 à 6 fl. / 3 marques / 1 partie / MPR 1,5 (ses 2 fl. de la volée ouverte de ck2 ne comptent plus) ; A inchangé. Une séance de Cricket arrêtée en pleine volée perd ses fléchettes ouvertes dans MPR et marques (`analyzeGame`), le détail par manche garde ses fléchettes. |
| d | Deux chiffres distincts : `checkoutRate` « Réussite au double de fin » (finitions ÷ occasions de finir en une volée) et `doubleHitRate` « Fléchettes dans un double » (bull compris, ÷ toutes les fléchettes). L'ancien « Doubles » ambigu disparaît des écrans. `doubleRate` reste dans `playerStats` comme alias interne déprécié (analyse d'une séance, training.js). | Stats d'un joueur : « Taux de doubles » devient « Fléchettes dans un double » (valeur A : 42,9 % → 9,4 %), plus une tuile « Réussite au double de fin » (42,9 % : même valeur sur la référence, formule différente en général) ; tableau de bord de soirée et rapport : « Doubles » → les deux chiffres ; courbe des Stats : deux courbes au lieu d'une ; export IA : « finition au double » = `checkoutRate`. |
| e | Séances mises de côté (`excluded`) exclues partout via `countedTrainings(list)` (engine/training.js). | Profil : le nombre de séances et « Niveau entr. » ne comptent plus les séances mises de côté ; `exerciseBests`, `x01Sources`, `cricketSources`, `levelOf` passent par la même aide. |
| f | Forme du soir : base unique = habitude (toutes les parties du joueur d'avant la soirée, hors soirée en cours, sans filtre de période) pour les Stats et le tableau de bord de soirée (`formOfEvening`). | Habitude = moyenne des moyennes des parties précédentes (et non plus la moyenne pondérée des fléchettes de « ses autres parties de la période ») : écart de l'ordre du point selon les parties ; une partie plus récente que la soirée n'entre plus. |
| g | « Roi des uns » : le classement suit la période affichée ; le badge reste à vie sous le nom « Roi des uns (à vie) ». | Libellés : badge « Le Roi des Uns » → « Roi des uns (à vie) » ; tuile du roi « Roi des uns (période) » ; classement « ROI DES UNS (PÉRIODE) ». Aucune valeur. |
| h | Période par défaut unique : « tout ». | Stats d'un joueur (screens/stats.js) : 30 jours → tout au premier affichage (infos.js, trainstats.js étaient déjà sur « tout »). |
| i | Un record = une date : `recordsOfPlayer` (engine/records.js) donne valeur + date + source ; profil, vitrine, page Records la lisent. À valeur égale : la première partie atteinte. | Référence : meilleure volée 180 → partie g1 (1000), plus g4 (4000) comme avant ; `bestVisit.ref` de `x01Indicators` (lien « voir la volée ») ouvre la première volée à égalité de valeur (plus la dernière). Dates des records du profil et de la vitrine = celles du tableau d'honneur. |
| — | Autres : 140+ du tableau de bord de soirée = volées de 140 à 179 (les 180 ont leur case) au lieu de 140+ 180 compris ; « Parties » du profil = séances comptées ; libellés pris au glossaire (« Bust » → « Busts », « Le plus de bust » → « Le plus de busts », etc.). | Valeur de « 140+ » de la soirée : −n 180. |

## Revue du lot B (08/12/2026)
- Séance X01 solo : la tuile « Réussite au double de fin » remplace « Finition au double » ; les lignes Moyenne, Meilleure volée,
  Busts et Réussite au double de fin de l'Évolution sont retirées du détail (déjà en tuiles). Les flèches de comparaison
  restent sur les autres lignes. Raison : un chiffre n'apparaît qu'une fois par écran.
- Doublons restants des écrans de Stats (résumés de blocs repliés, versusFold) : traités au lot C quand l'écran est refait.
- Cricket : un joueur dont seules les fléchettes sont dans la volée ouverte n'a pas « joué » (≠ X01) ; à noter au glossaire au lot C.

## Lot F (0.27.1) — départs 101 et 201 : décisions de la revue

- **Records** : « manche la plus courte », « meilleure moyenne » et « meilleur départ » (9 premières fléchettes) ne
  considèrent que les parties dont le départ de base est ≥ 301 (`countsForRecords`, engine/x01.js) ; au handicap, le départ du
  joueur doit l'être aussi (un joueur parti de 101 finirait en 3 fléchettes). Les 101 et 201 comptent dans toutes les autres
  stats (moyenne, volées, finitions, victoires). Valable pour indicators.js, records.js (fin de partie) et badges.js (événements).
- **Synchro** : un enregistrement dont un départ vaut 101 ou 201 part en `fmt: 2`, les autres en `fmt: 1` ; le client lit
  jusqu'à `CLOUD_FORMAT_MAX = 2`. Un ancien client répond « trop récent » et relit tout après sa mise à jour (`cloudSync.tooNew`).
- **En ligne** : `PROTO` passe à 2 (invité ancien refusé « mettez l'appli à jour »).
- **filterByStart** : au handicap, filtre sur le départ du joueur demandé (3e paramètre) sinon sur `config.startScore`.

## Lot C1 (Stats › Parties) — décisions de la revue (09/12/2026)

- **Flèche mieux / moins bien** : on compare la valeur de la **dernière séance affichée** à l'**habitude** (toutes les
  parties ou séances précédentes, hors celle-ci, mêmes filtres de départ et de source, sans filtre de période), jamais la
  valeur de la période (une « meilleure volée » de période dépasse toujours la moyenne des meilleures volées : toujours
  « mieux »). La tuile garde la valeur de la période en grand et écrit dessous « dernière séance ▲ +1,8 » puis
  « habitude 36,6 ». Habitude par partie pour les taux et la moyenne ; **par séance** pour les totaux et les meilleures
  valeurs (meilleure volée = valeur de la dernière séance contre la moyenne des meilleures volées par séance d'avant ;
  marques, fléchettes, parties : somme de la séance contre moyenne des sommes). Fléchettes et Parties n'ont pas de
  sens : pas de flèche. Test : `tests/stats-parties.test.js` (100 séances à 40, dernière à 60 → « mieux »).
- **Habitude et filtres** : l'habitude garde le départ et la source de l'écran (un 301 se compare aux 301), jamais la période.
- **Filtre de départ Cricket** : les six tuiles deviennent celles du Cricket (MPR, Victoires, Marques, Fléchettes, Parties,
  Meilleure volée de marques), la courbe porte sur le MPR par séance, le bloc Cricket des détails n'est pas répété (tout est
  en tuiles) et les blocs X01 disparaissent. Sans filtre de départ, la tuile Victoires compte X01 + Cricket (comme la carte
  d'entrée et le Classement) et sa fiche le dit ; avec un départ numérique : le X01 seul.
- **Filtres visibles seulement** : le jeu de fléchettes (et l'exercice) n'existent pas dans les filtres des parties ; la
  pastille, le compte de la feuille et RÉINITIALISER ne s'allument que pour période, départ et source (RÉINITIALISER laisse
  exercice et jeu intacts, ils sont à l'entraînement).
- **Un chiffre une seule fois par écran** : le résumé d'un bloc replié disparaît quand le bloc est ouvert ; Records ne
  garde que meilleure moyenne et meilleur départ (meilleure volée = tuile, plus grosse finition et manche la plus courte =
  bloc Finition, liens « voir SCORE / FINITION ») ; la liste « Meilleures volées » du bloc Score commence à la 2e ; le
  Face-à-face ne montre que le bilan contre chaque adversaire. Un seul comptage « Volées à 100+ » (`tons`, résumé et corps).
  Test : tous les blocs ouverts, aucune paire (libellé, valeur) en double.
- **Finition** : plus grosse finition et manche la plus courte viennent de `x01Indicators` (comme les Records et les fiches),
  jamais de `playerStats.shortestLeg` (qui comptait aussi les 101 et 201).
- **Séance** : l'entrée Stats regroupe comme l'écran (soirée, ou jour décalé de 6 h : `groupSessions`). Point de courbe :
  une soirée ouvre la soirée (un ami : la première partie, sa soirée n'est pas chez moi), un jour hors soirée ouvre la
  première partie de la séance.
- **Un seul format de date** dans l'écran : « jj/mm » (« 07/12 21:18 » quand l'heure compte, « Lun. 07/12 » pour une séance).
- Onglets des écrans de stats : « Stats · Classement · Honneur » (l'onglet « Profil » et « Joueur » devient « Stats »).

## Lot C2 (0.27.3) — résumé d'une partie : décisions de la revue (09/12/2026)
- **Cricket par manche** : « Marques » = marques ÷ manches jouées (au moins une volée du joueur) ; « Fléchettes pour finir » = moyenne
  des fléchettes du joueur dans les manches qu'il a gagnées (même sans gagner la partie, comme au X01). Les deux ne se comparent
  qu'aux parties de même mode et de même `legsToWin` : 42 marques en 2 manches ≠ « mieux » que 21 en une. MPR et meilleure volée
  n'en dépendent pas (déjà par fléchette ou par volée).
- **Chiffre une seule fois** : la légende de la carte de chaleur tait le nombre de fléchettes quand la tuile « Fléchettes pour
  finir » le montre (valeur = fléchettes lancées) ; dans « Les joueurs » (X01) et « Classement » (Cricket), le joueur des tuiles a
  « voir au-dessus » à la place de ses moyenne / meilleure volée / MPR (colonnes X01 : Man., Fl., Moy., Meil., pour fusionner Moy.
  et Meil.) ; en solo, « n volées » reste dans l'en-tête du résumé, pas dans le bloc replié ; un seul titre « Tour par tour »
  (l'explication du (i) devient une phrase sous le bloc ouvert).
- **Tuile sans fiche** : si le joueur n'est pas dans `statsPlayers()` (distant, supprimé, inconnu), la tuile est un `div`, sans lien.
- **Cache** : `engine/resume.js` garde un `playerStats` par (partie, joueur) dans un `WeakMap`, refait si les fléchettes, la
  config, l'abandon ou les volées validées changent ; mêmes valeurs qu'avant.
- **Joueur par défaut** : choix de l'écran (sélecteur) > joueur choisi dans Stats (ami compris) ou joueur du badge, s'il a joué la
  partie > profil principal > gagnant > premier. Limite : le joueur choisi dans Stats reste « le contexte » tant qu'on ne
  recharge pas l'appli.
- **Joueur autre que le profil principal** : phrase de progression à la 3e personne (« sa plus forte volée », « son habitude »).
- **Partie abandonnée** : valeurs et habitude affichées, jamais de flèche « mieux / moins bien ».
- Détails : « Fléchettes pour finir » sans décimale quand entier (8, pas 8,0) ; étoile de victoire hors de l'ellipse du nom ; date
  du Cricket « jj/mm HH:MM » ; nom du gagnant du Classement Cricket n'est plus échappé deux fois (« L'Ours »).

## Lot C3 (0.27.4) — clôture automatique : décisions des revues (09/12/2026)
- **Principe** : jamais de suppression ni d'adoption destructive. Sans endroit sûr pour des verres, l'action est refusée
  (clôture automatique : sautée, journal ; fin manuelle : bloquée avec un message d'une ligne, soirée et verres intacts).
- **Hôte d'un verre hors partie** (3e revue, 0.27.5) : dernière partie X01 de la soirée du joueur, sinon dernière partie X01 de
  la soirée (spectateur) ; **à défaut de X01, la dernière partie de Cricket de la soirée** (comme avant la 0.27.4 : rien ne se perd,
  même si le tableau de bord ne montre pas les verres d'un Cricket) ; puis la partie en cours (X01, sinon Cricket) qui les garde ;
  refus seulement s'il n'y a vraiment aucun hôte. Même repli pour la partie vide avec verres (`archiveCurrent`) et la clôture auto.
- **Partie en cours vide qui porte des verres** : à la clôture ils vont dans un hôte X01 s'il y en a un, sinon ils y restent ;
  `archiveCurrent` (soirée close ou sans soirée) les rend à un hôte, sinon la partie vide est rangée **abandonnée avec ses
  verres** au lieu d'être supprimée. **Partie-coquille (0 fléchette) : jamais comptée** (`isShell`, engine/stats.js : playerStats,
  faceToFace, séances des Stats › Parties) **ni envoyée aux amis** (`ownRecords`) ; elle reste visible dans l'historique (ABANDON)
  et ses verres restent comptés dans les verres. Une partie abandonnée AVEC fléchettes compte comme avant.
- **Deux onglets / écriture refusée** : on relit la base avant de clore ; si elle diffère de la mémoire (activeAt, fléchettes,
  verres, parties X01 et Cricket de la soirée), rien n'est clos ni écrit cette fois-ci, et la mémoire n'est JAMAIS remplacée par la
  base. Le marqueur `store.db.unsaved` (écriture refusée) n'est effacé que par RÉESSAYER (`resaveAll`), pas par une écriture
  réussie quelconque ; tant qu'il est posé, rien n'est clos. Une seule vérification à la fois (`autoCloseSweep` partage sa promesse).
- **Bandeau** : remplace les boutons « en cours » de l'accueil (lien OUVRIR) ; sans nombre de parties dans Stats ; compte d'une
  soirée = parties X01 + Cricket jouées depuis son début (hors amis) ; séance : « 1 partie solo » (jeu) ou nombre de séries ;
  pas de bandeau d'entraînement si le mode Entraînement est coupé.
- **Dates** : `activeAt` ou avis daté d'après maintenant (horloge qui a reculé) ramené à maintenant au contrôle suivant.
- Mineurs : resaveAll et REMPLACER TOUT nettoient `soiree` / `autoclose` ; soirée sans `activeAt` = maintenant ; Cricket d'ami
  ignoré ; séance vide supprimée = écran redessiné ; ROUVRIR restitue les changements de jeu (et rend les verres, pintes comprises).
- **Alerte d'enregistrement** (0.27.5) : `storageIssue()` reste active tant que `store.db.unsaved` est posé (pas seulement
  `writeFail`) : une petite écriture réussie n'enlève plus RÉESSAYER. Refus de fin de soirée (`blockedMsg`) effacé au rendu quand
  la cause est levée (`soireeEndBlocked`). La remise à « maintenant » d'une activité datée du futur n'est écrite qu'après
  relecture de la base (autre onglet).
- **Limite connue** : la partie-coquille (cas sans hôte) garde une ligne à 0 fléchette dans l'historique.

## Lot C4a (0.28.0) — la soirée alignée sur le glossaire (09/12/2026)
- **Un seul calcul** : les rangées du tableau de bord viennent de `x01Indicators` / `cricketIndicators`. Écarts de valeurs :
  1. « Manche la plus courte » ne compte plus les parties à départ 101 et 201 (règle du lot F, comme les Stats ; `playerStats.shortestLeg` les comptait).
  2. « Meilleure moyenne » des faits marquants = la meilleure moyenne d'**une partie terminée** de la soirée (glossaire `bestAverage`) et non plus la
     meilleure moyenne de soirée d'un joueur ; la moyenne de soirée reste dans la carte (« Moyenne / 3 fl. »).
  3. Victoires et parties d'un joueur = X01 + Cricket (`rankPlayers`) ; ordre des cartes et du podium : victoires, taux de victoire (abandons hors
     dénominateur), moyenne X01, MPR (avant : victoires puis moyenne). Un joueur seulement au Cricket a sa carte (chiffres X01 vides).
  4. Libellés : « Moyenne » → « Moyenne / 3 fl. », « Meill. / Pire » → « Meilleure volée / Pire volée », « 100+ » → « Volées à 100+ »,
     « Taux de triples » → « Fléchettes dans un triple », « Meilleure volée »/« Pire volée » des trophées et du résumé = glossaire.
- **Cricket par le temps** : pas d'identifiant de soirée sur un Cricket (aucune migration) ; `soireeCricketGames` les rattache (6 h d'inactivité
  au plus, avant une autre soirée). Limite : une soirée sans aucune partie X01 n'a pas de tableau de bord ; un Cricket joué plus de 6 h après la
  dernière partie n'y est pas.
- **Premier niveau** : 6 chiffres par joueur (au lieu de 19 cases) ; forme du soir et habitude en en-tête ; défis, badges, verres retirés de la
  carte (leurs blocs les donnent) ; moyenne retirée du podium (une fois par écran).

## Lot C4b (0.28.0) — le ménage de la refonte Parties (09/12/2026)
Liste à reprendre dans la description de la PR. Règle : on ne supprime que ce que Stats › Parties remplace vraiment ; tout ce qui
restait unique a été déplacé dans un bloc replié de Stats › Parties ou conservé.

**Routes redirigées** (table pure `src/ui/redirects.js`, appliquée par `app.js › draw`, testée par `tests/routes-redirections.test.js`) :
| Ancienne adresse | Nouvelle |
|---|---|
| `#/tableau` (espace Parties), `#/tableau/p`, `#/tableau/p/<joueur>[/<famille>]` | `#/stats/parties` (ce joueur) |
| `#/stats/<joueur>` | `#/stats/parties` (ce joueur) |
| `#/joueur/<joueur>/parties` (onglet Parties du profil) | `#/stats/parties` (ce joueur) |
| `#/stats/entrainement` | `#/tableau/e` (inchangé, jusqu'au lot D) |
Nouvelle adresse de lien direct : `#/stats/parties/<joueur>` (choisit le joueur puis ouvre `#/stats/parties`). Tous les liens internes
(soirée, classement, badges, face-à-face, fiches, profil, entraînement) l'utilisent ; plus aucun ne pointe une route supprimée.

**Écrans et fichiers supprimés** : `src/ui/screens/v2/stats2.js` (écran « Stats d'un joueur » = déjà une redirection, onglet Parties du
profil `playerGamesHtml`) ; l'onglet Parties du profil ; l'écran en tuiles des Parties (`#/tableau/p`, le code de `infos.js` ne sert plus
qu'à l'entraînement) ; l'entrée Historique de l'accueil des Parties. Ce qui restait utile de `stats2.js` (courbe d'un chiffre, face à mes amis,
classement par chiffre, blocs de volées, cible, défis, verres, Cricket) vit dans `src/ui/screens/statsblocks.js`.

**Conservés (non remplacés, donc pas supprimés)** :
- `#/historique` (history2.js) : seul écran qui regroupe les parties en soirée, ajoute à une soirée, sort d'une soirée et supprime plusieurs
  parties, avec les parties de **tous** les joueurs. Il n'est plus à l'accueil : accès par le bloc replié **Toutes les parties** de
  Stats › Parties (aussi quand le joueur n'a aucune partie) et par « Tableau de bord de la soirée » dans la dernière séance d'une soirée.
- `#/classement` (palmarès et classement complet par chiffre, ~20 chiffres) : Stats › Parties n'a que le classement des victoires ;
  accès par le bloc Classement (« CLASSEMENT PAR CHIFFRE ») et par le profil. Tuile Classement de l'accueil gardée.
- `#/face/<a>/<b>` (bilan, parties communes, abandonnées) : détail du bloc Face-à-face, qui ne donne que 3 chiffres par adversaire.
- Entraînement (lot D) : `trainstats.js`, `#/tableau/e`, onglet Entraînement du profil, `#/seances` (tuile Séances de l'accueil Entraînement).

**Informations déplacées dans Stats › Parties** (blocs repliés des détails) : « Courbe partie par partie » (courbe de n'importe quel
chiffre, zoom, comparaison avec un autre joueur, phrase de tendance) ; « Face à mes amis » (tableau comparatif). **Abandonnée** :
la ligne « Forme du soir » du profil (c'est la tuile « dernière séance ▲ / ▼ contre l'habitude », un chiffre une seule fois par écran).
Records, meilleures volées et rivaux du Résumé du profil : déjà dans les blocs Records, Score et Face-à-face.

**Profil = identité** : avatar, nom, statut, niveau d'entraînement, nombre de badges, derniers badges, jeux de fléchettes (les siens ; ceux de
son téléphone pour un ami), raccourcis « Voir ses stats » (Stats › Parties sur ce joueur) et « Voir ses stats d'entraînement » (profil principal) ;
onglets Résumé, Entraînement (inchangé jusqu'au lot D), Badges.

**Accueil des Parties** : 5 tuiles (Stats, Records, Badges, Joueurs, Classement), la dernière sur toute la largeur.
**Tests** : retirés ou réécrits sur Stats › Parties — voir la liste dans le compte rendu du lot ; nouveaux : `routes-redirections`, `indicateur-unique`.

## Lot C4 — corrections de la revue (0.28.0, 09/12/2026)

- **Cricket d'une soirée, une seule règle** (`engine/soiree.js` › `soireeCricketGames`, `cricketBySoiree`, `cricketSoireeMap`) : le tableau de
  bord, Stats › Parties (`groupSessions(…, soireeOf)`, `keyFigures({ soireeOf })`, résumé de l'entrée Stats) et l'Historique
  (`history2.js › groups`, nombre de parties du bloc « Ajouter à une soirée ») appellent la même fonction : même nombre de parties, même vainqueur.
  Une partie de Cricket va à une soirée si **un joueur de la soirée au moins** y a joué et si elle a **au moins une fléchette** ; une même partie
  ne va jamais à deux soirées (les soirées sont traitées dans l'ordre du temps).
- **Fenêtre** : après le début de la première partie X01, jusqu'à 6 h d'inactivité (les coquilles sans fléchette ne prolongent pas la fenêtre) ;
  **et, depuis cette correction, avant la première partie X01** : en remontant, tant que l'inactivité reste sous 6 h et après la fin de la soirée
  précédente. Limite restante : deux soirées dont les heures se mêlent (ou séparées de moins de 6 h) se disputent le Cricket intermédiaire, la plus
  ancienne le prend ; un Cricket joué plus de 6 h avant la première X01 reste hors soirée (séance du jour).
- **Parties sans fléchette** : exclues du rattachement, de la numérotation et du compte (`m.games`) ; elles restent listées dans le tableau de bord
  avec leur état (ABANDON) comme avant, et dans l'Historique.
- **Numéros** : « Retirer les tournées notées » (`store.js › tourneeDrinks`) donne le numéro du tableau de bord (X01 et Cricket ensemble).
- **Face à mes amis** : le tableau ne montre plus le joueur affiché (ses chiffres sont dans les tuiles) mais ses amis, avec l'écart au joueur
  affiché (« +3,6 », « +7 pts ») ; taux de victoire = celui des tuiles (`statsparties.js › winRate`, X01 et Cricket quand le départ est « tous »).
  La ligne « moyenne » de la courbe partie par partie (moyenne de moyennes, ≠ tuile) est retirée.
- **Profil** : « Voir ses stats » seulement pour un joueur du sélecteur (`statsPlayers()`) ; un adversaire en ligne garde ses stats dans un bloc
  replié « Ses stats » sous son profil (parties, victoires, taux, moyenne, meilleure volée, MPR : lecture seule) ; les jeux de fléchettes ne sont
  montrés que pour le profil principal et pour un ami (les siens) ; `statsHref(id)` (statsblocks.js) : lien du tableau de bord vers Stats ›
  Parties, vers le profil d'un adversaire en ligne, ou aucun lien pour un joueur supprimé (~rang).
- **Divers** : plage horaire écrite une seule fois (dans une séance précédente, le titre du bloc donne le jour) ; `noteRoute` est appelé après la
  redirection d'une ancienne adresse (elle ne s'empile plus dans « d'où l'on vient ») ; `legacyRoute` reçoit le chemin déjà décodé ; compteur
  « Toutes les parties » sans coquilles. Libellés du tableau de bord : « Le plus de volées à 100+ » (`tons`), « Le plus de fléchettes hors cible » (`misses`).
- Tests : `rattachement-soiree` (nouveau), `profil-liens` (nouveau), `indicateur-unique` (ami présent, tous blocs ouverts), `routes-redirections`,
  `soiree-glossaire` (Cricket d'avant la première partie).

## Lot D1 (0.29.0) — Stats › Entraînement : entrée et Exercices (09/12/2026)
- **Séance = une journée** d'exercices (jour décalé de 6 h, `sessionDayKey`) : « dernière séance » et habitude se comptent par séance ; « Séances » =
  nombre de journées de la période (sans flèche : un compte), avec le nombre d'exercices de la dernière en dessous.
- **Habitude** (`exerciseFigures`) : moyenne, par séance antérieure à la dernière, des mêmes chiffres, avec les filtres d'exercice et de jeu de
  l'écran mais jamais la période (comme Parties). Tendances par exercice : `habit.js › previousSessions` (séances précédentes du même exercice, hors
  mises de côté). Précision et groupement : plus bas = mieux (`dir` −1, écart « égal » ≤ 1 mm).
- **Exercices seulement** : précision, groupement, dans la cible ; les parties solo (mode « jeu », X01 et Cricket) n'y entrent jamais ; un filtre
  d'exercice de partie solo (reste d'un ancien réglage) vaut « tous ». Séances mises de côté exclues (`countedTrainings`).
- **Filtres** : période, exercice, jeu de fléchettes (feuille propre à l'entraînement) ; départ et source n'y existent pas (une séance n'a ni l'un
  ni l'autre : une source « en ligne » vide tout) et ne s'y affichent ni ne s'y réinitialisent ; RÉINITIALISER à l'entraînement laisse départ et source
  tels que Parties les a réglés. Mémorisés (`statsFilters`, aucune migration).
- **Joueur** : profil principal par défaut ; amis en lecture seule ; les joueurs du téléphone n'ont pas de stats d'entraînement (lot A) : un joueur
  du téléphone choisi dans Parties laisse la place au profil (`pickedTrainPlayer`).
- **Carte de chaleur des exercices** (maquette 05a) : on montre les fléchettes des exercices, avec une note (la cible est imposée). Triples et doubles
  des jeux : lot D2 (Parties solo). Ancienne règle de 0.14.0 (carte réservée aux jeux et aux parties) conservée pour les parties solo.
- **Reprise sans perte** : tout ce que montre `trainstats.js` pour les exercices (chiffres, hors cible, simples int. / ext., bulls, approximations
  du pavé, courbes, précision et groupement par exercice et par jeu, dernier et meilleur, niveau, objectifs, badges, carte) est dans un bloc.
  Pas encore repris (D2/D3) : exports FEUILLE À PARTAGER et EXPORT POUR UNE IA (restent dans le profil › Entraînement), fiche Évolution du X01 solo, triples et
  doubles des jeux, source « parties » / « les deux ».
- **Glossaire** : `precision`, `hitRate`, `spread`, `sessions`, `rings` ajoutés (docs/glossaire-stats.md).
- **Écarts de chiffres** : la précision, le groupement et « dans la cible » de la période sont ceux de l'ancien écran (`aimKpis`, mêmes séances, mêmes
  pondérations) ; nouveauté : valeurs par séance (journée) pour la dernière séance et l'habitude.

## Lot D2 (0.29.0) — Parties solo et fiche d'une partie solo (09/12/2026)
- **Correction D1** : la carte de chaleur est retirée de Stats › Entraînement › Exercices (règle 0.14.0 : cartes, triples et doubles pour les jeux et
  les parties seulement). Rien d'autre n'est perdu : le simple int. / ext. et les bulls restent dans « Impacts ». La carte est dans Parties solo.
- **Parties solo** (`#/stats/entrainement/parties`, src/engine/statssolo.js, screens/statsentrainement.js) : sélecteur X01 | CRICKET (le Cricket est le
  départ « cricket » des filtres, commun avec Stats › Parties) ; filtres période, départ (101…701) et jeu de fléchettes (feuille propre, mode `solo` de
  statsui.js ; la source locale / en ligne et l'exercice n'y existent pas) ; « séance » = une journée de parties solo ; dernière séance, séances
  précédentes, 6 tuiles X01 (moyenne, 9 premières, meilleure volée, busts, coût des busts, réussite au double de fin) ou 4 au Cricket (MPR, marques,
  meilleure volée, fléchettes), « dernière séance ▲▼ » contre l'habitude (moyenne des séances précédentes, mêmes filtres de jeu, de départ et de jeu
  de fléchettes, jamais la période), courbe moyenne ou MPR par séance. **Aucune précision en cm.** Tuiles = `x01Indicators` / `cricketIndicators` sur
  les mêmes séances (test). Parties finies et abandons à part (jamais dans une moyenne de victoire).
- **Nouveau chiffre** : « Coût des busts » = points des fléchettes des volées annulées (`x01Indicators.bustPoints`, glossaire `bustCost`).
- **Blocs repliés** : Évolution séance à séance (X01 ; chiffres déjà en tuile masqués), Triples et doubles, Parties par départ (raccourcis qui posent
  le départ), Carte de chaleur, Jeux de cible et badges (table des jeux de cible + vitrine : la vitrine reste aussi dans Exercices), Toutes les séances.
- **Source « parties / séances solo / les deux »** de l'ancienne page : conservée comme sélecteur SOLO | PARTIES | LES DEUX dans Triples et doubles et dans
  Carte de chaleur (parties X01 du profil, période et départ des filtres ; sans jeu de fléchettes, une partie n'en note pas).
- **Fiche d'une partie solo** (X01 / Cricket, maquette 05c) : navigation entre les parties de la séance, tableau Durée / Jeu / Départ / Sortie / Manches /
  Mode, résumé de partie (`resume.js`, 10 tuiles en X01 : + 9 premières, pire volée, busts avec coût, volées à 100+ ; liens `#/indicateur/e/…`),
  phrase de progression, carte de chaleur, tour par tour replié (ouvert sur la volée d'un lien `/v<n>`), impacts hors cible, détails repliés (évolution,
  coach, manches, jeux de fléchettes, défis), note, jeu, mettre de côté, reprise et suppression sous « Note et autres actions » (ouvert d'office pendant
  une confirmation). Le détail d'un exercice est inchangé. Aucune migration.
- Reste (D3) : exports FEUILLE À PARTAGER et EXPORT POUR UNE IA, ménage de trainstats.js, `#/tableau/e`, Records fusionnés.

## Lot D3 (0.29.0) — le ménage de l'entraînement (09/12/2026)
Liste à reprendre dans la description de la PR. Même règle qu'en C4b : on ne supprime que ce que Stats › Entraînement remplace vraiment ; tout ce qui
restait unique a été déplacé dans un bloc replié, ou conservé.

**Routes redirigées** (table pure `src/ui/redirects.js`, appliquée par `app.js › draw` avant `noteRoute`, testée par `tests/routes-redirections.test.js`,
retour compris : aucune adresse de remplacement n'est redirigée à son tour) :
| Ancienne adresse | Nouvelle |
|---|---|
| `#/tableau/e`, `#/tableau/e/<joueur>[/<famille>]` | `#/stats/entrainement` (ce joueur) |
| `#/tableau` quand l'espace de l'accueil est Entraînement | `#/stats/entrainement` |
| `#/entrainement/stats` | `#/stats/entrainement` |
| `#/joueur/<joueur>/entrainement` (onglet Entraînement du profil) | `#/stats/entrainement` (ce joueur) |
| `#/records/e[/<joueur>]`, `#/records` quand l'espace est Entraînement | `#/stats/entrainement` (ce joueur) |
`#/tableau/p…`, `#/stats/<joueur>`, `#/joueur/<joueur>/parties` : inchangés (lot C4b).

**Écrans et fichiers supprimés** : `src/ui/screens/trainstats.js` (écran « Stats d'entraînement » de l'onglet du profil : filtres source / jeu / exercice /
période, chiffres, courbe, carte de chaleur, tendances, comparaison par jeu, liste des séances, exports) ; le tableau en tuiles `#/tableau`
(`infos.js › dashboardScreen`, tuiles, familles, `exTile`, sélecteur de période) ; les Records d'entraînement (`#/records/e`) ; l'onglet Entraînement du
profil ; les tuiles Séances et Records de l'accueil Entraînement. Scènes du sommaire retirées : `tr-stats`, `tr-stats-info`, `tr-stats-groupement`,
`tr-stats-jeu`, `tr-stats-parties`, `tr-stats-deux`, `tr-stats-vide`, `tr-stats-x01`, `tr-stats-cricket`, `tr-stats-secteur`, `tr-stats-jeux-info`,
`v96-stats-x01-busts`, `v24-profil-entr`, `v26-tableau-entr`, `v26-tableau-exos`, `v26-records-entr` (équivalents : `stats-exercices*`,
`stats-parties-solo*`) ; `tr-stats-badges`, `tr-stats-badge-fenetre` et `l95-stats-train` pointent maintenant vers Stats › Entraînement.

**Conservés (non remplacés)** :
- `#/seances` (liste de **toutes** les séances de **tous** les joueurs, par jour, filtres joueur / type / mois, avec le même rangement que `#/historique`) :
  le bloc « Toutes les séances » de Stats › Entraînement n'est qu'un accès à cette liste, qui n'est donc pas supprimée. Elle n'est plus à l'accueil
  (accès : Stats › Entraînement, Exercices et Parties solo).
- `#/indicateur/e/<joueur>/<clé>` (fiche d'un chiffre ; plus de tuile de tableau qui y mène, mais Stats › Entraînement, le résumé d'une partie solo et la
  table « Dernier et meilleur » y mènent), `#/records/p`, `#/entrainement/seance/<id>` (détail d'une séance d'exercice), `#/entrainement/tri`,
  `#/armurerie`, `#/conseils`, vitrine des badges (`#/joueur/<id>/badges`, `#/honneur`).

**Informations déplacées dans Stats › Entraînement** (jamais perdues) :
- **Exports FEUILLE À PARTAGER et EXPORT POUR UNE IA** → bloc replié « Exporter » (Exercices et Parties solo : voir « Lot D, corrections de la revue ») (`src/ui/trainexport.js`, actions `tx-…`). Contenu
  inchangé (feuille A4 image ou PDF, fichier texte avec prompt) ; ils suivent les filtres de l'écran (période, exercice, jeu de fléchettes) et portent sur
  les séances d'exercice et les parties solo du joueur choisi. La source SOLO | PARTIES | LES DEUX de l'ancien écran est conservée (revue : la première
  version l'avait retirée à tort en disant qu'elle avait « son écran » dans Stats › Parties, ce qui n'était pas un export).
- **Records d'entraînement** : exercices → colonne « Meilleure » du bloc « Dernier et meilleur » (valeur, date, lien vers la séance ; le nom ouvre la fiche
  de l'exercice : cinq meilleures et cinq dernières) ; X01 / Cricket en solo → nouveau bloc replié « Records » de Parties solo (meilleure moyenne, meilleur
  départ, plus grosse finition, manche la plus courte, le plus de volées à 100+ en une séance ; meilleur MPR au Cricket ; la meilleure volée est une tuile),
  même règle que Stats › Parties (`records.js › recordsFromIndicators`, départs ≥ 301, un record = une date). `engine/statssolo.js › soloRecords`.
- **Comparaison des jeux de fléchettes sur les parties solo** (tableau « En jeu » de l'ancien écran) → bloc replié « Par jeu de fléchettes » de Parties solo
  (`bySetGameRows`) : fléchettes, moyenne ou MPR, part de triples et de doubles.
- Action `stats-mode` (sélecteur Soirée / Entraînement du haut de certains écrans) → `statsentrainement.js`.
- Profil : « Voir ses stats d'entraînement » aussi pour un ami (lecture seule), comme l'onglet qu'il remplace.

**Accueil Entraînement** : S'ENTRAÎNER (ou ENTRAÎNEMENT EN COURS), bandeau SÉANCE EN COURS, bandeau de tri ; quatre tuiles : Stats (ouvre directement
Stats › Entraînement), Badges, Armurerie, Conseils. **Aucune migration, aucune donnée touchée.**

## Lot D, corrections de la revue (0.29.0, 09/12/2026)
Cas de la revue (dont le script de reproduction des busts) transformés en tests : `tests/revue-lot-d.test.js` (moteur) et `tests/revue-lot-d-parcours.test.js`
(vraie appli) ; `tests/stats-ami-parcours.test.js` retrouve l'assertion du jeu de fléchettes laissé par un autre joueur.
- **Exports** : le bloc replié « Exporter » est dans Exercices (clé `se-export`, aussi à l'écran vide quand la période ou le profil n'a que des parties solo)
  et dans Parties solo (clé `ss-export`) ; il n'est absent que s'il n'y a vraiment rien à exporter avec les filtres. Source **SOLO | PARTIES | LES DEUX**
  revenue (affichée quand le joueur a des parties X01 de soirée sur la période ; aucune avec un jeu de fléchettes ou un exercice choisi : une partie n'en
  a pas) : PARTIES et LES DEUX ajoutent la section « Soirée : parties X01 » du fichier IA et les fléchettes de la carte de chaleur de la feuille
  (`engine/statsentrainement.js › exportGames, partiesExport`). Le départ des filtres s'applique aux parties de soirée, pas aux séances solo.
- **Un libellé = une définition.** « Coût des busts » (glossaire `bustCost`, tuile de Parties solo) = points des fléchettes des volées annulées. L'Évolution
  du X01 parlait de « Ce que coûtent les busts » = points de moyenne perdus : renommé « Moyenne perdue à cause des busts » (`bustAvgLoss`, clé
  `X01_METRICS`). Plus aucun masquage de l'un par l'autre : les deux se montrent, sous leur propre nom. « Séances » = les journées d'exercices (glossaire
  `sessions`) à l'écran **et** dans l'export (tuile de la feuille, fichier IA) ; les enregistrements (exercices et parties solo) s'écrivent « exercices
  et parties solo enregistrés » (fichier) ou « Faits » / « Exercices » (colonnes des tableaux d'Exercices) ; « Séances » n'apparaît qu'une fois sur Exercices.
- **Fiches des tuiles de Stats › Entraînement** : `#/indicateur/e/<joueur>/<clé>/exercices` ou `/solo` (l'ancien `/stats` vaut `/exercices`) : la fiche porte sur
  les séances des filtres de l'écran d'origine (période, jeu de fléchettes, exercice ; ou X01 / Cricket, départ, jeu), les rappelle en tête, et son retour
  mène à Exercices ou à Parties solo (avant : toujours Exercices). `infos.js › trainingPool`. Le résumé d'une partie solo garde sa fiche sans filtre.
- **Parties solo : X01 | CRICKET** est l'état de l'écran (`so.kind`), plus le départ « cricket » de Stats › Parties : le choisir ne change aucun filtre, ni pastille ni
  RÉINITIALISER ; un départ « cricket » laissé par Stats › Parties ne fait plus afficher le Cricket ici. La feuille FILTRES n'a plus de puce CRICKET sur cet
  écran ni de départ au Cricket.
- **Jeu de fléchettes laissé par un autre joueur** : repli sur TOUS (comme en 0.23.4) quand le joueur affiché n'a pas ce jeu, sans toucher au réglage
  mémorisé ; la feuille FILTRES met TOUS en avant.
- **Blocs qui répétaient une tuile** retirés : « Par jeu de fléchettes » avec un seul jeu ; la courbe de précision du bloc « Courbe d'un chiffre » (gardée
  seulement s'il y a plus de 7 séances à montrer) ; « Hors cible » une seule fois sur Parties solo (Triples et doubles ; la ligne de l'Évolution est masquée).
- **Courbes de l'ancien écran, sans perte** : Parties solo a un bloc « Courbe d'un chiffre » (une partie = un point) avec chaque chiffre de l'Évolution du X01
  (volées et fléchettes pour finir, régularité, moyenne au-dessus et en dessous de 100, busts, moyenne perdue, double de fin, meilleure et pire volée),
  puis triples, doubles et hors cible (Cricket : MPR et les trois parts). `engine/statssolo.js › soloMetricKeys, soloMetricCurve`. Texte d'aide de l'Évolution corrigé.
- **Divers** : « TOUTES LES SÉANCES » mène à `#/seances/<joueur>` (la liste s'ouvre sur le joueur affiché ; l'adresse suit ensuite le choix du joueur ; retour vers
  Stats › Entraînement) ; l'habitude du coût des busts s'écrit en points ; Cricket en solo : tuile « Partie finie » (glossaire `gameDone`) au lieu de « victoire ».
- **Note (mineur 9)** : « Séance » = une journée ; un exercice ou une partie solo en est un élément. Les adresses `#/seances/<joueur>` et `/exercices`, `/solo`
  de la fiche sont de nouvelles formes d'adresses publiques (les anciennes restent lues). Aucune migration.
