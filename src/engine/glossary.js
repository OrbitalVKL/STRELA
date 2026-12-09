// Strela — glossaire des chiffres (lot B, 0.27.0). JS pur, sans DOM. UNE notion = UN nom, UNE formule, UNE source dans le
// code : les écrans lisent leurs libellés ici (`label('average')`) au lieu de les réécrire, et les explications (i) viennent
// de `def`. Le même contenu, mis en page, est dans docs/glossaire-stats.md (tests/glossaire.test.js vérifie qu'ils concordent).
//   label : nom complet à l'écran ; short : forme courte (tuile, colonne étroite) ; unit : unité de la valeur ;
//   dir : sens (1 plus haut = mieux, -1 plus bas = mieux, 0 ni l'un ni l'autre) ; def : définition en une phrase ;
//   src : où la valeur se calcule dans le code.

export const GLOSSARY = Object.freeze({
  average: { label: 'Moyenne / 3 fl.', short: 'Moyenne', unit: 'pts', dir: 1, src: 'stats.js › playerStats.average',
    def: 'Points marqués pour 3 fléchettes : total des points (un bust compte 0) ÷ fléchettes lancées × 3.' },
  first9: { label: 'Moyenne des 9 premières', short: '9 premières', unit: 'pts', dir: 1, src: 'stats.js › playerStats.first9',
    def: 'Même calcul que la moyenne, sur les 3 premières volées du joueur dans chaque manche : le rythme du début, avant la finition.' },
  bestAverage: { label: 'Meilleure moyenne', short: 'Meill. moyenne', unit: 'pts', dir: 1, src: 'indicators.js › x01Indicators.bestAverage',
    def: 'La meilleure moyenne sur 3 fléchettes d\'une partie (ou séance) terminée.' },
  bestVisit: { label: 'Meilleure volée', short: 'Meill. volée', unit: 'pts', dir: 1, src: 'indicators.js › x01Indicators.bestVisit',
    def: 'La volée de 3 fléchettes qui a rapporté le plus (bust exclus). À valeur égale, la première atteinte.' },
  worstVisit: { label: 'Pire volée', short: 'Pire volée', unit: 'pts', dir: 1, src: 'indicators.js › x01Indicators.worstVisit',
    def: 'La volée la plus basse parmi les volées complètes de 3 fléchettes, hors volée de finition et hors bust.' },
  won: { label: 'Victoires', short: 'Victoires', unit: '', dir: 1, src: 'stats.js › playerStats.won',
    def: 'Parties terminées gagnées. Une partie abandonnée n\'est jamais une victoire ; le taux de victoire se calcule sur les parties terminées.' },
  played: { label: 'Parties', short: 'Parties', unit: '', dir: 0, src: 'stats.js › playerStats.played',
    def: 'Parties jouées, abandonnées comprises (dont terminées : `finished`, abandonnées : `abandoned`).' },
  winRate: { label: 'Taux de victoire', short: 'Victoires', unit: '%', dir: 1, src: 'stats.js › playerStats (won ÷ finished)',
    def: 'Parties gagnées ÷ parties terminées. Les abandons ne comptent ni en victoire ni dans le total.' },
  abandoned: { label: 'Abandons', short: 'Abandons', unit: '', dir: 0, src: 'stats.js › playerStats.abandoned',
    def: 'Parties arrêtées avant la fin : leurs volées comptent dans les moyennes, mais pas dans les victoires ni les face-à-face.' },
  checkoutRate: { label: 'Réussite au double de fin', short: 'Double de fin', unit: '%', dir: 1, src: 'stats.js › playerStats.checkoutRate',
    def: 'Volées commencées avec un reste qu\'on pouvait finir en 3 fléchettes, et part de celles qui ont fini la manche.' },
  doubleHitRate: { label: 'Fléchettes dans un double', short: 'Dans un double', unit: '%', dir: 1, src: 'stats.js › playerStats.doubleHitRate',
    def: 'Fléchettes tombées dans un double (bull 50 compris) ÷ toutes les fléchettes lancées.' },
  tripleRate: { label: 'Fléchettes dans un triple', short: 'Dans un triple', unit: '%', dir: 1, src: 'stats.js › playerStats.tripleRate',
    def: 'Fléchettes tombées dans un triple ÷ toutes les fléchettes lancées.' },
  busts: { label: 'Busts', short: 'Busts', unit: '', dir: -1, src: 'stats.js › playerStats.busts',
    def: 'Volées annulées pour avoir dépassé le reste (ou laissé 1 en sortie double) : elles comptent 0 point.' },
  bustCost: { label: 'Coût des busts', short: 'Coût des busts', unit: 'pts', dir: -1, src: 'indicators.js › x01Indicators.bustPoints',
    def: 'Points des fléchettes de toutes les volées annulées par un bust : ce que les busts ont fait perdre.' },
  bustAvgLoss: { label: 'Moyenne perdue à cause des busts', short: 'Moy. perdue (busts)', unit: 'pts', dir: -1, src: 'evolution.js › x01SoloMetrics.bustAvgLoss',
    def: 'Points de moyenne sur 3 fléchettes perdus à cause des busts : la moyenne sans les volées annulées, moins la vraie moyenne. À ne pas confondre avec « Coût des busts », qui compte les points des fléchettes annulées.' },
  gameDone: { label: 'Partie finie', short: 'Finie', unit: '', dir: 0, src: 'resume.js › CRICKET_TILES (solo)',
    def: 'Une partie solo menée jusqu\'au bout (oui) ou arrêtée avant la fin (non). En solo il n\'y a pas d\'adversaire : on ne parle pas de victoire.' },
  offRate: { label: 'Hors cible', short: 'Hors cible', unit: '%', dir: -1, src: 'indicators.js › x01Indicators.offRate',
    def: 'Part des fléchettes tombées hors de la cible (à côté, sur le bord ou par terre).' },
  misses: { label: 'Fléchettes hors cible', short: 'Hors cible', unit: 'fl.', dir: -1, src: 'indicators.js › x01Indicators.misses',
    def: 'Nombre de fléchettes tombées hors de la cible (à côté, sur le bord ou par terre).' },
  bestFinish: { label: 'Plus grosse finition', short: 'Plus grosse fin.', unit: 'pts', dir: 1, src: 'indicators.js › x01Indicators.bestFinish',
    def: 'Le plus grand reste fini en une seule volée.' },
  shortestLeg: { label: 'Manche la plus courte', short: 'Manche courte', unit: 'fl.', dir: -1, src: 'indicators.js › x01Indicators.shortestLeg',
    def: 'Le moins de fléchettes lancées par le joueur dans une manche qu\'il a gagnée.' },
  dartsToFinish: { label: 'Fléchettes pour finir', short: 'Pour finir', unit: 'fl.', dir: -1, src: 'resume.js › dartsToFinish',
    def: 'Fléchettes lancées par le joueur dans la manche qu\'il a gagnée (moyenne par manche gagnée s\'il y en a plusieurs ; au Cricket : toutes ses fléchettes de la partie gagnée). Comparé aux parties du même départ.' },
  tons: { label: 'Volées à 100+', short: '100+ au total', unit: '', dir: 1, src: 'indicators.js › x01Indicators.tons',
    def: 'Volées de 100 points et plus, 140+ et 180 compris (ton + ton40 + max).' },
  ton: { label: '100+', short: '100+', unit: '', dir: 1, src: 'stats.js › playerStats.ton',
    def: 'Volées de 100 à 139 points.' },
  ton40: { label: '140+', short: '140+', unit: '', dir: 1, src: 'stats.js › playerStats.ton40',
    def: 'Volées de 140 à 179 points.' },
  max: { label: '180', short: '180', unit: '', dir: 1, src: 'stats.js › playerStats.max',
    def: 'Volées à 180 : le maximum.' },
  mpr: { label: 'MPR', short: 'MPR', unit: 'marques', dir: 1, src: 'indicators.js › cricketIndicators.mpr',
    def: 'Marques par volée de 3 fléchettes au Cricket : marques posées ÷ fléchettes lancées × 3 (une volée pas finie ne compte pas).' },
  marks: { label: 'Marques', short: 'Marques', unit: '', dir: 1, src: 'indicators.js › cricketIndicators.marks',
    def: 'Marques posées au Cricket : simple 1, double 2, triple 3 ; bull 25 = 1, 50 = 2 ; celles qui rapportent des points comptent aussi.' },
  darts: { label: 'Fléchettes', short: 'Fléchettes', unit: '', dir: 0, src: 'cricket.js › cricketPlayerStats.darts',
    def: 'Fléchettes lancées par le joueur (au Cricket : celles des volées finies).' },
  ckBestVisit: { label: 'Meilleure volée de marques', short: 'Meill. volée', unit: 'marques', dir: 1, src: 'indicators.js › cricketIndicators.bestVisit',
    def: 'Le plus de marques posées en une volée de Cricket (9 au plus).' },
  ones: { label: 'Le plus de 1', short: 'Dans le 1', unit: '', dir: 0, src: 'soiree.js › onesOf',
    def: 'Fléchettes tombées dans le 1 (simple, double ou triple) sur la période. Ni mieux ni pire… en théorie.' },
  kingOfOnes: { label: 'Roi des uns (à vie)', short: 'Roi des uns', unit: '', dir: 0, src: 'badges.js › BADGES.uns',
    def: 'Badge à rangs : fléchettes dans le 1 cumulées depuis toujours (le classement « Le plus de 1 », lui, suit la période affichée).' },
  bulls: { label: 'Bulls', short: 'Bulls', unit: '', dir: 1, src: 'indicators.js › x01Indicators.bulls',
    def: 'Fléchettes tombées dans le bull (25 ou 50).' },
  form: { label: 'Forme du soir', short: 'Forme', unit: 'pts', dir: 1, src: 'evolution.js › formOfEvening',
    def: 'Moyenne de la soirée comparée à l\'habitude du joueur : ▲ au-dessus, ▼ en dessous (écart d\'un point ou moins : égal).' },
  precision: { label: 'Précision', short: 'Précision', unit: 'cm', dir: -1, src: 'statsentrainement.js › aimOf.prec',
    def: 'Écart moyen entre chaque fléchette d\'un exercice et le point visé, en centimètres sur une vraie cible : plus c\'est bas, plus c\'est précis. Un hors cible posé sur la cible compte avec sa distance ; saisi au pavé, une fléchette est placée au centre de sa case (distance approchée). Exercices seulement : un jeu n\'a pas de cible imposée.' },
  hitRate: { label: 'Dans la cible', short: 'Dans la cible', unit: '%', dir: 1, src: 'statsentrainement.js › aimOf.rate',
    def: 'Fléchettes d\'un exercice tombées dans la cible visée ÷ fléchettes lancées (exercices seulement).' },
  spread: { label: 'Groupement', short: 'Groupement', unit: 'cm', dir: -1, src: 'statsentrainement.js › aimOf.spread',
    def: 'Distance moyenne des fléchettes d\'un exercice à leur centre, en centimètres sur une vraie cible : plus c\'est bas, plus elles sont groupées (au moins 3 fléchettes placées ; exercices seulement).' },
  sessions: { label: 'Séances', short: 'Séances', unit: '', dir: 0, src: 'statsentrainement.js › dayGroups',
    def: 'Séances d\'entraînement : les exercices (ou, sur Parties solo, les parties solo) faits dans une même journée ; une séance lancée avant 6 h compte pour la veille. Les séances mises de côté ne comptent pas. Un exercice ou une partie solo n\'est pas une séance : c\'est un élément d\'une séance.' },
  rings: { label: 'Simples int. / ext.', short: 'Simples', unit: '', dir: 0, src: 'statsentrainement.js › exerciseFlags',
    def: 'Fléchettes dans le simple intérieur (entre le centre et le triple) et dans le simple extérieur (entre le triple et le double), quand l\'anneau est connu.' },
  habit: { label: 'Habitude', short: 'Habitude', unit: '', dir: 0, src: 'habit.js › habit / habitOf',
    def: 'Moyenne de toutes les parties précédentes du joueur, hors soirée en cours (entraînement : toutes les séances précédentes du même type, hors celle affichée et hors séances mises de côté). Sans filtre de période, mais avec les filtres de départ et de source de l\'écran. Les flèches comparent la dernière séance affichée à cette habitude (totaux et meilleures valeurs : moyenne par séance).' },
});

/** Entrée du glossaire (erreur si la clé n'existe pas : une faute de frappe se voit tout de suite). */
export function term(key) {
  const t = GLOSSARY[key];
  if (!t) throw new Error(`glossaire : clé inconnue « ${key} »`);
  return t;
}
export const label = key => term(key).label;
export const shortLabel = key => term(key).short;
export const defOf = key => term(key).def;
