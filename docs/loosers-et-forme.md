# Palmarès des loosers et forme selon les verres (demande du 11/12/2026, validée sur maquettes)

Maquettes validées par Guillaume : /mnt/project-files/kpi-soiree/maquettes/loosers-export.png,
loosers-appli-sombre.png, loosers-appli-clair.png (source : /mnt/project-files/kpi-soiree/source-maquettes/loosers.js,
loosers.html — les dessins SVG des visuels y sont, objet `ICO`). Suite du bilan de soirée 0.35.0 (docs/kpi-soiree.md).

## 1. Palmarès des loosers (remplace « palmarès des moqueries »)

- Partout : « palmarès des moqueries » devient **« palmarès des loosers »** (feuille 3 du rapport, textes d'aide du
  tableau de bord). Le chiffre MOQUERIES de la feuille 1 et du classement reste.
- Catégories, dans l'ordre, avec leur titre : moto → MOTO DANS LE FOSSÉ ; uns → ROI DES UNS ; bust → ROI DU BUST ;
  serie → SÉRIE NOIRE ; low → CHAMPION DU SOUS-20 ; zero → VOLÉE À ZÉRO.
- Une carte par catégorie : visuel, titre, le plus touché (« GUILLAUME ×2 », plusieurs ex æquo : « TSIA, JÉRÉMY »), une
  ligne de détail (les suivants « puis Jérémy, Angélina » ou « puis Tsia 3, Jérémy 2 », ou le fait marquant déjà
  calculé aujourd'hui), le nombre. Catégorie vide : carte grisée, « PERSONNE », « bravo à tous ».
- **Grand looser de la soirée** en tête, bandeau rouge plein : le joueur qui a le plus de moqueries (toutes catégories,
  `mockeries.byPlayer`). Détail : ses moqueries par sorte (« 4 sous 20, 2 busts ») et, s'il est aussi 1er du classement
  de la soirée, « · et pourtant roi de la soirée ». Ex æquo : tous les noms, ordre du classement. Aucune moquerie : pas de bandeau.
- Visuels : un seul module `src/ui/loserart.js` qui donne chaque dessin (moto renversée au fossé et couronne sur le 1 =
  mêmes tracés que MOTO_SCENE / CROWN_SCENE de screens/game.js ; bust, série noire, sous-20, zéro, coupe à l'envers,
  verre + courbe = nouveaux) en SVG (écran) et en tracé canvas (rapport, `Path2D` sur les mêmes chaînes). Trait fin,
  angles droits, couleur = jeton (`--red` / `--red-text` à l'écran ; rouge du papier dans le rapport).
- Où : feuille 3 du rapport (en bas, à la place de l'ancien palmarès) et **nouvelle section repliable du tableau de
  bord** « Palmarès des loosers » (après « Faits marquants », résumé « N moqueries »), cartes comme la maquette.

## 2. La forme selon les verres

- Source des verres : **le registre de la soirée** (`opts.drinks` de `soireeModel`, entrées `{ p, t, v?, g?, at? }`),
  plus `g.drinks` / `drinksBefore` (aujourd'hui `averageByDrinks` ne lit que ceux-là : les verres pris hors partie ne
  comptaient pas). Pour une volée d'un joueur dans une partie : verres (en verres de 25 cl, pinte = 2) de ce joueur
  datés avant le début de la partie, plus ceux de cette partie notés à une place ≤ celle de la volée (`g` + `at`), plus
  ceux sans place datés avant la volée quand on peut le savoir (sinon : comptés à partir de la partie suivante).
- Mesure : moyenne X01 (points par volée de 3) par niveau de verres (0, 1, 2, 3, 4, 5 et +), comme aujourd'hui ; et,
  à part, marques par volée au Cricket par niveau. Un niveau compte s'il a au moins 9 fléchettes ; « au top » = le
  niveau de la meilleure valeur parmi au moins deux niveaux qui comptent.
- Par joueur : « AU TOP À JEUN » / « AU TOP AU 1ER VERRE » / « AU 2E VERRE »…, barres de la moyenne X01 par niveau (le
  niveau au top en plein), phrase « 44,8 de moyenne, +7,1 sur l'à-jeun » (écart seulement si l'à-jeun compte), puis
  « Cricket : au top au 1er verre (1,42 marque / volée) » s'il y a de quoi. Sinon « Pas assez de fléchettes pour le dire
  (9 au moins par niveau) ».
- **Le verre de la forme** de la soirée, en tête : le niveau où le plus de joueurs sont au top (X01) ; ex æquo : celui qui a
  le plus de joueurs au top à un verre près, puis le plus haut (tops 0, 1, 2, 3 → le 2e verre, comme la maquette). Phrase « 3 joueurs sur 4 au top entre le 1er et le 3e verre » ou « 2 joueurs sur 3 au top au 2e verre »,
  et le cas à part (« Angélina joue mieux à jeun »). Personne de classable : pas de verdict.
- Où : section « Au fil des verres » du tableau de bord (refaite comme la maquette app2 ; résumé « au top : le 2e
  verre ») et nouveau bloc « LA FORME SELON LES VERRES » de la feuille 2 du rapport, sous VERRES. Rien si aucun verre.

## Réalisé (0.36.0, session du 11/12/2026)

Fichiers :
- moteur : `src/engine/moments.js` (`LOOSER_KINDS`, `loosersOf`, champ `loosers` { total, grand, cards } du résultat de `soireeMoments`),
  `src/engine/alcohol.js` (`drinksAtVisit`, `formByDrinks`, `formVerdict`, `atLevelText`), `src/engine/soiree.js` (`levels` lit le registre
  `opts.drinks`, nouveau champ `formVerdict`) ; `averageByDrinks` reste pour les Stats (`statsblocks.js`) et pour une soirée sans registre.
- visuels : `src/ui/loserart.js` (`LOSER_ART`, `loserSvg`, `drawLoserArt`, tracés de la maquette, SVG et canvas sur les mêmes chaînes).
- rapport : `src/ui/soireereport.js` (feuille 3 : `loosersBlock`, plus de `PALMARES` ; feuille 2 : `formBlock`) ; tableau de bord :
  `src/ui/screens/v2/soireedash.js` (section `dash-loosers` après « Faits marquants », « Au fil des verres » refaite) ; styles `.lo-*` dans
  `assets/app.css` ; sommaire : scènes `loosers-dash` et `forme-dash` (`mockFormDrinks` dans `src/ui/maquette.js`).
- tests : `tests/loosers-forme.test.js` (nouveau) ; `tests/moments.test.js` adapté (le résultat porte `loosers`).

Choix faits (écarts ou précisions) :
- Verdict : règle de la spécification suivie à la lettre (niveau où le plus de joueurs sont au top, ex æquo : le plus entouré à un verre près, puis le plus haut — réglé par l'intégrateur pour retrouver la maquette). La phrase ajoute la
  plage « entre le 2e et le 3e verre » quand des joueurs sont au top à un niveau d'écart du verre de la forme, et « X joue mieux à jeun » pour
  ceux qui sont au top à jeun hors de cette plage.
- Place d'un verre : un verre de la partie compte pour les volées dont le nombre de fléchettes déjà jouées est ≥ `at` ; sans `at`, il compte à partir
  de la partie suivante ; un verre sans partie compte pour les parties qui commencent après lui. Sans registre (soirée jamais migrée), l'ancien
  calcul (`g.drinks` + `drinksBefore`) sert, et le Cricket n'a pas de forme.
- Grand looser : ex æquo = tous les noms dans l'ordre du classement, détail « ex æquo à N moqueries » ; « et pourtant roi de la soirée » seulement
  s'il est seul et premier du classement avec au moins une victoire.
- Les cartes du palmarès ne sont pas cliquables (la maquette parlait d'ouvrir la partie et la volée : pas dans la spécification).
- Feuille 2 : la hauteur du bloc forme est budgétée exactement (`formHeight`) : barres, sinon lignes compactes (13 px par joueur), sinon le verdict
  seul (cadre, puis une ligne) ; la hauteur de ligne des tableaux ne passe jamais sous 13 px. Test : 8 joueurs, tous les jeux, rien sous le pied de page.
- Une soirée sans registre des verres (jamais migrée) n'a pas d'écart à l'à-jeun ni de forme au Cricket : seule la moyenne par niveau (ancien calcul).
- Forme au Cricket seule : « Cricket : au top … (1,42 marque / volée) » s'affiche même sans « au top » en X01 ; « Pas assez de fléchettes » seulement si les
  deux sont nuls ; la section est cachée si personne n'est classable. La phrase (écart à l'à-jeun, « −x au ne verre » pour qui est au top à jeun) est la
  même au tableau de bord et dans le rapport (`formText`, alcohol.js).
- Stats › « Au fil des verres » (`drinksLevels`, statsblocks.js) lit le registre de la soirée quand la partie en a une : mêmes chiffres que le bilan.
- Le trophée « Roi du bust » devient « Le plus de busts » (la carte ROI DU BUST du palmarès compte les moments de bust, pas le total).
- La classe `pk` des barres entrait en collision avec les cases de chiffres existantes : `lo-top`.
