# Killer et jeux de cible à plusieurs (0.34.0)

Demande de Guillaume du 10/12/2026 : le Killer avec ses règles maison, et les exercices de l'entraînement joués à
plusieurs en mode Partie (« un serpent, une volée chacun, à tour de rôle »). Maquettes (hors dépôt) :
/mnt/project-files/killer/maquettes/ (killer-1.png, killer-2.png, exercices.png) ; proposition A retenue pour le jeu
du Killer (une ligne par joueur, pavé réduit aux numéros en jeu).

## Le Killer (règles maison de Guillaume, confirmées le 10/12)

**Depuis la 0.38.0** : règles 2 et écran « tableau à la craie », voir docs/killer-craie.md. Ce qui suit décrit les
règles 1, toujours appliquées aux parties sans `config.rules`.

Moteur : `src/engine/killer.js`, JS pur. État recalculé depuis `config` + liste des fléchettes, comme x01.js et
cricket.js. Configuration : `{ game: 'killer', players: [ids] (2 à 8) }`.

1. **Tirage des numéros** (début de la liste des fléchettes) : une fléchette par essai, de la main gauche, dans l'ordre
   de passage. Un secteur 1 à 20 libre devient le numéro du joueur (le multiplicateur ne compte pas). Un secteur déjà
   pris, le bull (25 ou 50) ou hors cible (0) : le **même joueur relance**. On passe au joueur suivant quand il a son
   numéro. Une fois que tout le monde a un numéro, la partie commence avec le premier joueur.
2. **Vies** : tout le monde part de 0 vie. Pas de plafond.
3. **Pas killer** (moins de 3 vies) :
   - son propre numéro : + 1 / 2 / 3 vies (simple / double / triple) ;
   - le numéro d'un autre joueur encore en jeu : il **perd** 1 / 2 / 3 vies, et l'autre en **gagne** autant.
4. **Killer** = 3 vies ou plus, recalculé après chaque fléchette (sous 3 vies on redevient joueur normal) :
   - son propre numéro : il perd 1 / 2 / 3 vies ;
   - le numéro d'un autre joueur encore en jeu : l'autre perd 1 / 2 / 3 vies.
5. Un secteur sans propriétaire, le numéro d'un joueur éliminé, le bull, hors cible : rien.
6. **Éliminé** sous 0 (à −1 ou moins). Un joueur éliminé ne lance plus. Si le lanceur s'élimine, sa volée s'arrête.
7. **Fin** : quand il ne reste qu'un joueur en jeu, il gagne (même au milieu d'une volée).
8. Volée = 3 fléchettes ; les joueurs éliminés sont sautés. Une seule manche (REVANCHE pour rejouer).

Chiffres par joueur (fin de partie, détail) : vies retirées aux autres en killer (`taken`), vies perdues par sa faute
(`selfLost` : son numéro en killer, numéro d'un autre sans être killer), tour d'élimination et qui l'a éliminé
(`outBy` : id du joueur, ou lui-même), nombre de volées commencées en killer (`killerVisits`).
Classement : le gagnant, puis dans l'ordre inverse des éliminations.

## Jeux de cible à plusieurs (« Exercices » en mode Partie)

Moteur : `src/engine/cible.js`. Configuration : `{ game: 'cible', exercise: <clé de FUN sauf killer>, players: [ids]
(1 à 8), seed }`. Chaque joueur joue l'exercice **avec les règles du solo** (`funState` de fun.js sur ses propres
fléchettes) ; une volée chacun à tour de rôle, en sautant ceux qui ont fini.

- Jeux proposés : les jeux de cible de l'entraînement (serpent, rebours, golf, shanghai, moitie, roulette, mur60,
  plushaut, cent). Pas le Killer solo (le vrai Killer existe), pas les exercices du coach (pas de score à comparer).
- Une volée s'arrête après 3 fléchettes, dès que le jeu du joueur est fini (`fs.done`), ou au Pile 100 sur un dépassement (comme en solo).
- **Course** (serpent, rebours, cent) : dès qu'un joueur a fini, on termine le tour (chacun a lancé autant de volées),
  puis la partie s'arrête. Les autres jeux : la partie s'arrête quand tout le monde a fini.
- Roulette : même tirage pour tous (`seed` de la partie).
- Classement : ceux qui ont fini, au score du jeu (`FUN[k].dir`) ; puis, pour une course, ceux qui n'ont pas fini,
  à l'avancement (serpent / rebours : secteurs faits ; cent : reste le plus petit). Égalité = même place.

## Données (aucune migration)

Les parties Killer et jeux de cible vont dans le magasin `games` existant (champ `config.game` = 'killer' ou 'cible').
En mémoire elles sont rangées à part (`store.ptGames`, `store.pt` pour celle en cours) : tout le code qui lit
`store.games` (X01) et `store.ckGames` (Cricket) n'en voit jamais. Elles sont dans la sauvegarde. Elles ne partent pas
aux amis (pas de synchronisation dans cette version) et ne comptent dans aucune stat (X01, Cricket, entraînement).
Un vieux téléphone (≤ 0.33) garde ces parties dans sa base sans les afficher (partie illisible) ; il refuse une
sauvegarde qui en contient : il faut d'abord le mettre à jour.

## Écran de jeu lisible (11/12, maquette validée)

Demande de Guillaume : voir clairement à qui c'est le tour et quel secteur viser. Maquette retenue (hors dépôt) :
/mnt/project-files/serpent-multi/maquettes/retenu-*.png (cible de la proposition B + barres de progression de la C).
Vaut pour les 9 jeux de cible à plusieurs (même écran, party.js › ciblePlay) :
- bandeau `.cbhead` à la couleur d'avatar du lanceur : jeu, tour, fléchette k/3, « À NOM » ; verre de soirée et pause ;
- cible dessinée (board.js › `boardSvg({ focus: { s, next } })`) : secteur visé seul allumé et cerné à la couleur du
  joueur, les 2 suivants du parcours en pointillés ; à côté « VISE » + secteur en gros, « PUIS a · b » (jeux à parcours)
  ou la ligne d'état du joueur (autres jeux) ;
- « PROGRESSION · ORDRE DU TOUR » : une ligne `.ptrow` par joueur à partir du lanceur (« ▶ », puis 2, 3…), barre
  (20 cases serpent / rebours, 9 trous au golf, volées jouées sur `FUN[ex].volleys`, barre continue pour cent),
  secteur visé (« LIBRE » à Pile 100), valeur (nombre de fléchettes pour serpent / rebours) ; ligne du lanceur teintée ;
  joueurs finis en fin de liste, sans numéro ; barre des jeux à volées = volées complètes seulement ;
- touche visée du pavé à la couleur du joueur avec « VISE ». Plus de ligne `.ptinfo` pour ces jeux (le Killer la garde).
Scènes du sommaire : `cible-serpent-4`, `cible-serpent-8`, `cible-cent`, `cible-shanghai`. Test : tests/cible-lanceur-parcours.test.js. Aucune migration.
