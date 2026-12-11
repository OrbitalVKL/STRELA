# Glossaire des chiffres (lot B, 0.27.0)

Une notion = un nom, une formule, une source dans le code. Les écrans lisent leurs libellés dans `src/engine/glossary.js` (`label('clé')`) ; ce document en est la version lisible (tests/glossaire.test.js vérifie que chaque clé du glossaire y figure avec son nom). Définitions détaillées et cas limites : [statistiques.md](statistiques.md). Décisions de la refonte : [decisions-refonte-stats.md](decisions-refonte-stats.md).

Sens : ↑ plus haut = mieux, ↓ plus bas = mieux, · ni l'un ni l'autre.

| Clé | Nom à l'écran | Sens | Formule | Source dans le code |
|---|---|---|---|---|
| `average` | Moyenne / 3 fl. | ↑ | Points marqués pour 3 fléchettes : total des points (un bust compte 0) ÷ fléchettes lancées × 3. | `stats.js › playerStats.average` |
| `first9` | Moyenne des 9 premières | ↑ | Même calcul que la moyenne, sur les 3 premières volées du joueur dans chaque manche : le rythme du début, avant la finition. | `stats.js › playerStats.first9` |
| `bestAverage` | Meilleure moyenne | ↑ | La meilleure moyenne sur 3 fléchettes d'une partie (ou séance) terminée. | `indicators.js › x01Indicators.bestAverage` |
| `bestVisit` | Meilleure volée | ↑ | La volée de 3 fléchettes qui a rapporté le plus (bust exclus). À valeur égale, la première atteinte. | `indicators.js › x01Indicators.bestVisit` |
| `worstVisit` | Pire volée | ↑ | La volée la plus basse parmi les volées complètes de 3 fléchettes, hors volée de finition et hors bust. | `indicators.js › x01Indicators.worstVisit` |
| `won` | Victoires | ↑ | Parties terminées gagnées. Une partie abandonnée n'est jamais une victoire ; le taux de victoire se calcule sur les parties terminées. | `stats.js › playerStats.won` |
| `played` | Parties | · | Parties jouées, abandonnées comprises (dont terminées : `finished`, abandonnées : `abandoned`). | `stats.js › playerStats.played` |
| `winRate` | Taux de victoire | ↑ | Parties gagnées ÷ parties terminées. Les abandons ne comptent ni en victoire ni dans le total. | `stats.js › playerStats (won ÷ finished)` |
| `abandoned` | Abandons | · | Parties arrêtées avant la fin : leurs volées comptent dans les moyennes, mais pas dans les victoires ni les face-à-face. | `stats.js › playerStats.abandoned` |
| `checkoutRate` | Réussite au double de fin | ↑ | Volées commencées avec un reste qu'on pouvait finir en 3 fléchettes, et part de celles qui ont fini la manche. | `stats.js › playerStats.checkoutRate` |
| `doubleHitRate` | Fléchettes dans un double | ↑ | Fléchettes tombées dans un double (bull 50 compris) ÷ toutes les fléchettes lancées. | `stats.js › playerStats.doubleHitRate` |
| `tripleRate` | Fléchettes dans un triple | ↑ | Fléchettes tombées dans un triple ÷ toutes les fléchettes lancées. | `stats.js › playerStats.tripleRate` |
| `busts` | Busts | ↓ | Volées annulées pour avoir dépassé le reste (ou laissé 1 en sortie double) : elles comptent 0 point. | `stats.js › playerStats.busts` |
| `bustCost` | Coût des busts | ↓ | Points des fléchettes de toutes les volées annulées par un bust : ce que les busts ont fait perdre. | `indicators.js › x01Indicators.bustPoints` |
| `bustAvgLoss` | Moyenne perdue à cause des busts | ↓ | Points de moyenne sur 3 fléchettes perdus à cause des busts : la moyenne sans les volées annulées, moins la vraie moyenne. À ne pas confondre avec « Coût des busts », qui compte les points des fléchettes annulées. | `evolution.js › x01SoloMetrics.bustAvgLoss` |
| `gameDone` | Partie finie | · | Une partie solo menée jusqu'au bout (oui) ou arrêtée avant la fin (non). En solo il n'y a pas d'adversaire : on ne parle pas de victoire. | `resume.js › CRICKET_TILES (solo)` |
| `offRate` | Hors cible | ↓ | Part des fléchettes tombées hors de la cible (à côté, sur le bord ou par terre). | `indicators.js › x01Indicators.offRate` |
| `misses` | Fléchettes hors cible | ↓ | Nombre de fléchettes tombées hors de la cible (à côté, sur le bord ou par terre). | `indicators.js › x01Indicators.misses` |
| `bestFinish` | Plus grosse finition | ↑ | Le plus grand reste fini en une seule volée. | `indicators.js › x01Indicators.bestFinish` |
| `shortestLeg` | Manche la plus courte | ↓ | Le moins de fléchettes lancées par le joueur dans une manche qu'il a gagnée. | `indicators.js › x01Indicators.shortestLeg` |
| `dartsToFinish` | Fléchettes pour finir | ↓ | Fléchettes lancées par le joueur dans la manche qu'il a gagnée (moyenne par manche gagnée s'il y en a plusieurs ; au Cricket : toutes ses fléchettes de la partie gagnée). Comparé aux parties du même départ. | `resume.js › dartsToFinish` |
| `tons` | Volées à 100+ | ↑ | Volées de 100 points et plus, 140+ et 180 compris (ton + ton40 + max). | `indicators.js › x01Indicators.tons` |
| `ton` | 100+ | ↑ | Volées de 100 à 139 points. | `stats.js › playerStats.ton` |
| `ton40` | 140+ | ↑ | Volées de 140 à 179 points. | `stats.js › playerStats.ton40` |
| `max` | 180 | ↑ | Volées à 180 : le maximum. | `stats.js › playerStats.max` |
| `mpr` | MPR | ↑ | Marques par volée de 3 fléchettes au Cricket : marques posées ÷ fléchettes lancées × 3 (une volée pas finie ne compte pas). | `indicators.js › cricketIndicators.mpr` |
| `marks` | Marques | ↑ | Marques posées au Cricket : simple 1, double 2, triple 3 ; bull 25 = 1, 50 = 2 ; celles qui rapportent des points comptent aussi. | `indicators.js › cricketIndicators.marks` |
| `darts` | Fléchettes | · | Fléchettes lancées par le joueur (au Cricket : celles des volées finies). | `cricket.js › cricketPlayerStats.darts` |
| `ckBestVisit` | Meilleure volée de marques | ↑ | Le plus de marques posées en une volée de Cricket (9 au plus). | `indicators.js › cricketIndicators.bestVisit` |
| `tonsPerGame` | Volées à 100+ par partie | ↑ | Volées de 100 points et plus (140+ et 180 compris) en moyenne par partie X01 jouée : se compare entre joueurs qui n'ont pas le même nombre de parties. | `indicators.js › x01Indicators (tons ÷ played)` |
| `bustsPerGame` | Busts par partie | ↓ | Volées annulées par un bust en moyenne par partie X01 jouée. | `indicators.js › x01Indicators.bustsPerGame` |
| `ckWinRate` | Taux de victoire au Cricket | ↑ | Parties de Cricket gagnées ÷ parties de Cricket terminées. Les abandons ne comptent ni en victoire ni dans le total. | `cricket.js › cricketPlayerStats (won ÷ finished)` |
| `ones` | Le plus de 1 | · | Fléchettes tombées dans le 1 (simple, double ou triple) sur la période. Ni mieux ni pire… en théorie. | `soiree.js › onesOf` |
| `kingOfOnes` | Roi des uns (à vie) | · | Badge à rangs : fléchettes dans le 1 cumulées depuis toujours (le classement « Le plus de 1 », lui, suit la période affichée). | `badges.js › BADGES.uns` |
| `bulls` | Bulls | ↑ | Fléchettes tombées dans le bull (25 ou 50). | `indicators.js › x01Indicators.bulls` |
| `form` | Forme du soir | ↑ | Moyenne de la soirée comparée à l'habitude du joueur : ▲ au-dessus, ▼ en dessous (écart d'un point ou moins : égal). | `evolution.js › formOfEvening` |
| `precision` | Précision | ↓ | Écart moyen entre chaque fléchette d'un exercice et le point visé, en centimètres sur une vraie cible : plus c'est bas, plus c'est précis. Un hors cible posé sur la cible compte avec sa distance ; saisi au pavé, une fléchette est placée au centre de sa case (distance approchée). Exercices seulement : un jeu n'a pas de cible imposée. | `statsentrainement.js › aimOf.prec` |
| `hitRate` | Dans la cible | ↑ | Fléchettes d'un exercice tombées dans la cible visée ÷ fléchettes lancées (exercices seulement). | `statsentrainement.js › aimOf.rate` |
| `spread` | Groupement | ↓ | Distance moyenne des fléchettes d'un exercice à leur centre, en centimètres sur une vraie cible : plus c'est bas, plus elles sont groupées (au moins 3 fléchettes placées ; exercices seulement). | `statsentrainement.js › aimOf.spread` |
| `sessions` | Séances | · | Séances d'entraînement : les exercices (ou, sur Parties solo, les parties solo) faits dans une même journée ; une séance lancée avant 6 h compte pour la veille. Les séances mises de côté ne comptent pas. Un exercice ou une partie solo n'est pas une séance : c'est un élément d'une séance. | `statsentrainement.js › dayGroups` |
| `sessionsPerWeek` | Séances par semaine | ↑ | Rythme d'entraînement : séances (jours où l'on s'est entraîné) ÷ semaines de la période. Sur « tout », les semaines vont de la première séance du joueur à aujourd'hui ; toujours au moins une semaine. Un rythme, pas un total : deux joueurs qui n'ont pas commencé le même jour restent comparables. | `compare.js › sessionsPerWeek` |
| `rings` | Simples int. / ext. | · | Fléchettes dans le simple intérieur (entre le centre et le triple) et dans le simple extérieur (entre le triple et le double), quand l'anneau est connu. | `statsentrainement.js › exerciseFlags` |
| `habit` | Habitude | · | Moyenne de toutes les parties précédentes du joueur, hors soirée en cours (entraînement : toutes les séances précédentes du même type, hors celle affichée et hors séances mises de côté). Sans filtre de période, mais avec les filtres de départ et de source de l'écran. Les flèches comparent la dernière séance affichée à cette habitude (totaux et meilleures valeurs : moyenne par séance). | `habit.js › habit / habitOf` |

## Règles communes

- **Abandons** : une partie abandonnée compte dans « Parties » (`played`) et dans `abandoned`, jamais dans les victoires ni dans le total du taux de victoire (`finished`). Face-à-face : listée à part.
- **Volée ouverte** (Cricket) : une volée pas finie ne compte pas, ni dans les marques ni dans le MPR.
- **Séances mises de côté** (`excluded`) : exclues de tout chiffre, compte, niveau et record (`countedTrainings`, engine/training.js).
- **Habitude** (`habit`) : `habit(values)` = moyenne des valeurs connues ; `habitOf(kind, liste, joueur, options)` = moyenne de toutes les parties précédentes du joueur hors soirée en cours (séances : toutes les séances précédentes du même exercice, hors celle affichée) ; `compare(valeur, habitude, sens)` → { value, habit, delta, sense: 'mieux' | 'moins' | 'egal' | null }. Source : `src/engine/habit.js`.
- **Flèche de comparaison** (Stats › Parties, lot C1) : valeur de la dernière séance affichée contre l'habitude, jamais la valeur de la période ; l'habitude garde le départ et la source de l'écran. Totaux et meilleures valeurs : moyenne par séance.
- **Écart en pastille** : couleur d'après `dir` (↑ / ↓ du carré de la tuile), signe et triangle d'après la variation réelle, unité écrite et accordée, taux en `%` (docs/interface.md « Écarts en pastille », `src/ui/deltapill.js`).
- **Forme du soir** : moyenne de la soirée comparée à l'habitude (`formOfEvening`, engine/evolution.js), même base aux Stats et au tableau de bord de soirée.
- **Record** : valeur + date + source viennent d'une seule fonction (`recordsOfPlayer`, engine/records.js) ; à valeur égale, la première partie qui l'a atteint.
  Toutes les parties comptent, quel que soit le départ (101 à 701, handicap compris) depuis la 0.28.1.
- **Période par défaut** : « tout » partout (Stats, infos, entraînement, profil).
- **Roi des uns** : le classement « Le plus de 1 » suit la période affichée ; le badge « Roi des uns (à vie) » cumule toutes les parties.
