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
