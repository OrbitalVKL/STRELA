# Statistiques — définitions exactes (lot 3)

Tout est **recalculé à partir des fléchettes** enregistrées (rien n'est stocké) : `playerStats()` et `faceToFace()`
de `src/engine/stats.js`, résumé d'une partie par `playerSummary()`. Vérifié de bout en bout par
`tests/chiffres.test.js` : parties scriptées jouées dans la vraie appli (bust, partie abandonnée, joueur supprimé),
chiffres lus à l'écran et comparés à des valeurs calculées à la main (le calcul est écrit en tête du test).

## Ce qui compte

- **Parties prises en compte** : les parties closes (terminées ou abandonnées) de la période choisie (7 jours,
  30 jours, tout), d'après leur date de début. La partie en cours ne compte pas tant qu'elle n'est pas rangée.
- **Volée** : une volée close (3 fléchettes, bust ou finition). Une volée commencée puis laissée en plan (partie
  abandonnée en pleine volée) ne compte nulle part.
- **Bust** : la volée compte ses fléchettes et **0 point**.
- **Partie abandonnée** : ses volées comptent dans les moyennes, les 100+ / 140+ / 180, la carte des segments ; elle
  compte dans « parties jouées » (`played`, avec `abandoned` et `finished`, lot B) ; aucune victoire, elle n'entre pas dans
  le total du taux de victoire (victoires ÷ parties terminées) et ne compte pas dans les face-à-face (listée à part).
- **Séance mise de côté** (lot B) : hors de tout chiffre, compte, niveau et record (`countedTrainings`).
- **Une seule porte, un seul nom** (lot B) : `engine/indicators.js` est l'entrée des écrans, `stats.js` le noyau de calcul ;
  noms et formules : [glossaire-stats.md](glossaire-stats.md) (`engine/glossary.js`).
- **Partie supprimée** (lot 3) : elle disparaît de tout, comme si elle n'avait pas été jouée.
- **Joueur supprimé** : ses parties avec d'autres restent et comptent pour les autres (moyennes, victoires) ; il
  n'est plus un adversaire dans les face-à-face.

## Chiffres

| Chiffre | Définition |
|---|---|
| Moyenne sur 3 fléchettes | total des points marqués (bust = 0) ÷ nombre de fléchettes lancées × 3 |
| 9 premières | même calcul, limité aux 3 premières volées du joueur dans chaque manche (moins si la manche finit avant) |
| Réussite au double de fin (`checkoutRate`, lot B : de nouveau affichée) | volées gagnées ÷ volées commencées sur une finition jouable (reste qu'on peut finir en 3 fléchettes selon la sortie : 170 au plus en sortie double, hors 169, 168, 166, 165, 163, 162, 159) |
| Fléchettes dans un double (`doubleHitRate`, lot B ; remplace l'ancien « Taux de doubles ») | fléchettes tombées dans un double, bull 50 compris ÷ toutes les fléchettes lancées |
| Fléchettes de finition (`doubleRate`, interne, déprécié) | fléchettes qui ont fini la manche ÷ fléchettes lancées quand **une seule** pouvait finir (en sortie double : reste pair de 2 à 40, ou 50 ; en sortie simple : reste jouable d'une fléchette) ; ne sert plus qu'à l'analyse d'une séance (training.js) |
| Meilleure finition | plus grand reste fini d'une seule volée |
| Manche la plus courte | moins de fléchettes lancées par le joueur dans une manche qu'il a gagnée |
| 100+ / 140+ / 180 | volées de 100 à 139, de 140 à 179, et de 180 (une volée en bust ne compte pas) |
| Meilleure volée (lot 7.7) | plus grand total d'une volée (bust = 0) |
| Pire volée (lot 7.7, revu au 7.8 puis au lot B) | plus petit total parmi les volées **complètes de 3 fléchettes** ; ni les bust (un bust n'est pas une volée à 0, c'est un bust) ni les volées de finition (une finition de 2 n'est pas une mauvaise volée) ne comptent ; « — » sans volée |
| Fléchettes dans un triple (lot 7.8, `tripleRate`) | fléchettes tombées dans un triple ÷ fléchettes lancées |
| Pire volée de chaque partie (lot 7.7) | même définition, partie par partie (de la plus récente, 12 au plus à l'écran), avec la meilleure volée de la partie à côté |
| Victoires | parties gagnées ÷ parties **terminées** (lot B : les abandons ne comptent pas, ils sont affichés à part) |
| MPR (Cricket, lot B) | marques ÷ fléchettes × 3 ; la volée ouverte (pas finie) n'est pas comptée |
| Habitude (lot B) | moyenne de toutes les parties précédentes du joueur, hors soirée en cours ; séances : toutes les séances précédentes du même exercice, hors celle affichée et hors mises de côté ; sans filtre de période |
| Forme du soir (lot B) | moyenne de la soirée comparée à l'habitude (même base aux Stats et au tableau de bord de soirée) |
| Record (lot B) | valeur, date et source d'une seule fonction (`recordsOfPlayer`) ; à valeur égale, la première partie qui l'a atteint |
| Moyenne d'une partie (évolution, face-à-face) | moyenne sur 3 fléchettes du joueur dans cette partie |
| Carte des segments | chaque fléchette lancée, par zone (simple, double, triple, 25, 50, à côté) |

## Face-à-face (lot 3)

Du point de vue du joueur dont on regarde les stats, contre un adversaire, sur la période choisie :

- **Bilan** : parties communes terminées gagnées par lui (VICTOIRES) et par l'adversaire (DÉFAITES) ; une partie
  gagnée par un troisième joueur est comptée à part (« gagnée par un autre joueur »).
- **Bilan des manches** : dans ces mêmes parties, manches gagnées par lui et par l'adversaire.
- **Liste** : les parties communes terminées, de la plus récente à la plus ancienne : date, jeu, GAGNÉ / PERDU /
  GAGNÉE PAR …, manches de l'un et de l'autre, moyenne de chacun. Puis les parties abandonnées, à part, qui ne
  comptent pas.
- Tout est écrit en toutes lettres : rien ne repose sur la couleur.

## Historique

Chaque case du tableau tour par tour donne les fléchettes de la volée, son total (« BUST » pour un bust) et le reste
après la volée (inchangé sur un bust) ; une finition est marquée « GAGNÉ ». Le résumé d'une partie donne, par joueur :
manches gagnées, moyenne sur 3 fléchettes, fléchettes lancées, meilleure volée (bust = 0).
Version 0.11.0 : une volée qui portait un défi le rappelle en bas de sa case (texte court), avec une étoile rouge pleine
s'il est réussi, grise et vide s'il est raté (« main gauche » non déclaré : raté).

## Le plus de 1 et badges à rangs (version 0.11.0)

- **Le plus de 1** : fléchettes tombées dans le 1 (simple, double ou triple) sur la période ; au classement, le premier
  est le **roi des uns** (classement qui suit la période affichée ; le badge « Roi des uns (à vie) » cumule tout ; à égalité, celui qui a joué le plus de parties est en tête ; chacun des ex æquo se voit roi
  dans ses propres stats). Soirée : même compte sur les parties de la soirée (« Le plus de 1 » des faits marquants).
- **Badges à rangs** (bronze, argent, or), cumulés sur toutes les parties X01 depuis toujours, parties abandonnées
  comprises (les fléchettes ont été lancées) ; un rang est gagné à la volée qui franchit son seuil :
  Roi des uns (à vie) (fléchettes dans le 1) 50 / 150 / 400 · Le Sniper (bulls, 25 ou 50) 25 / 100 / 250 · Le Fermier du 60
  (triples 20) 50 / 200 / 500 · Le Notaire (parties gagnées sur un double, bull 50 compris : la dernière fléchette de la
  partie) 10 / 50 / 150 · Le Feu d'Artifice (volées à 180) 1 / 5 / 20 · Décorateur de Murs (fléchettes hors cible :
  RATÉ ou 0) 20 / 75 / 200 · Monsieur Plus (bust) 25 / 100 / 300.
