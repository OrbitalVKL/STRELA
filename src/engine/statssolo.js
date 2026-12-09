// Strela — calculs de Stats › Entraînement › Parties solo (refonte des stats, lot D2, 0.29.0 ; maquette 05b). JS pur, sans DOM ni base.
// Une séance de mode « jeu » (X01 ou Cricket en solo) est lue comme une partie à un joueur (indicators.js › asGame, 0.26.0) : mêmes
// calculs, mêmes définitions que Stats › Parties, donc mêmes chiffres. Pas de précision en cm : sur un jeu la cible n'est pas imposée.
//   soloFilters(raw)                       filtres lus pour les parties solo : période, départ, jeu de fléchettes (ni exercice ni source)
//   soloKind(filters)                      'x01' ou 'cricket' (le départ « cricket » choisit le Cricket, sinon X01)
//   soloPool(trainings, pid, raw, opts)    parties solo comptées du joueur, du bon jeu, du bon départ, de la période
//   soloKeyFigures({ sessions, … })        chiffres clés : valeur de la période, dernière séance contre habitude (habit.js)
//   soloRows(group, pid)                   une ligne par partie d'une séance (jour)
//   soloCurve(sessions, kind, pid)         un point par séance : moyenne / 3 fl. (X01) ou MPR (Cricket)
//   soloStarts(trainings, pid, raw)        nombre de parties X01 de chaque départ (raccourcis « parties par départ »)
//   bySetGameRows(sessions, onlySet)       comparaison des jeux de fléchettes sur les parties solo (lot D3, ex-tableau « En jeu » de trainstats.js)
//   soloRecords(sessions, kind, pid)       records datés (lot D3) : ce que les chiffres clés ne montrent pas, chacun avec sa date et sa source
// Une « séance » est une journée de parties solo (jour décalé de 6 h : statsentrainement.js › dayGroups). Séances mises de côté exclues.
import { countedTrainings, isGameSession, setsUsed, gameConfig, gameLabel, gamePart } from './training.js';
import { normalizeFilters, filterPeriod, STARTS } from './statsfilter.js';
import { asGame, x01Indicators, cricketIndicators } from './indicators.js';
import { dayGroups, analysisOf, idxOfSet, dartsOfSet } from './statsentrainement.js';
import { habit, compare } from './habit.js';
import { x01SoloMetrics, X01_METRICS } from './evolution.js';
import { label, defOf } from './glossary.js';
import { MISS } from './darts.js';
import { recordsFromIndicators } from './records.js';

/** Filtres lus pour les parties solo : la source (locale / en ligne) et l'exercice n'y ont pas de sens. */
export const soloFilters = raw => ({ ...normalizeFilters(raw), exercise: 'tous', source: 'toutes' });
/** Le départ « Cricket » choisit le Cricket ; tout autre départ (ou « tous ») : le X01. */
export const soloKind = raw => (normalizeFilters(raw).start === 'cricket' ? 'cricket' : 'x01');
const startOf = r => { const c = gameConfig(r); return c ? c.startScore : null; };

/**
 * Parties solo du joueur, de la plus ancienne à la plus récente : comptées (pas mises de côté), avec au moins une fléchette, du jeu
 * choisi (X01 ou Cricket), du départ choisi (X01), du jeu de fléchettes choisi. `period: false` : sans filtre de période (habitude) ;
 * `start: false` : sans filtre de départ (raccourcis par départ).
 */
export function soloPool(trainings, pid, raw, { period = true, start = true, kind: forced = null, now = Date.now() } = {}) {
  const f = soloFilters(raw);
  const kind = forced || soloKind(f); // `kind` : le choix X01 | CRICKET de l'écran, propre à Parties solo (jamais le départ partagé avec Stats › Parties)
  let list = countedTrainings(trainings).filter(r => r.player === pid && Array.isArray(r.darts) && r.darts.length > 0 && isGameSession(r) && r.exercise === kind
    && (f.set === 'tous' || setsUsed(r).includes(f.set)) && (!start || kind === 'cricket' || f.start === 'tous' || f.start === 'cricket' || startOf(r) === f.start)); // départ « cricket » (de Stats › Parties) : sans effet sur le X01
  if (period) list = filterPeriod(list, f.period, now);
  return list.sort((a, b) => a.startedAt - b.startedAt);
}

/** Sources lues par indicators.js : une séance = une partie à un joueur. */
export const sourcesOf = sessions => sessions.map(r => ({ kind: 'training', game: asGame(r) })).filter(s => s.game);
/** Indicateurs d'un ensemble de parties solo (X01 ou Cricket). */
export const indicatorsOf = (sessions, kind, pid) => (kind === 'cricket' ? cricketIndicators(sourcesOf(sessions), pid) : x01Indicators(sourcesOf(sessions), pid));

// k : clé de la tuile ; ind : clé de la fiche du chiffre (infos.js ; null : pas de fiche) ; term : clé du glossaire ; fmt : format de la valeur ;
// dfmt : format de l'habitude ; dir : 1 plus haut = mieux, -1 plus bas = mieux, 0 ni l'un ni l'autre ; eps : écart « égal » ; val(indicateurs) → nombre ou null.
const X01_FIGURES = [
  { k: 'average', ind: 'average', term: 'average', fmt: 'avg', dfmt: 'avg', dir: 1, eps: 0.05, val: i => i.average },
  { k: 'first9', ind: 'first9', term: 'first9', fmt: 'avg', dfmt: 'avg', dir: 1, eps: 0.05, val: i => i.first9 },
  { k: 'bestVisit', ind: 'bestVisit', term: 'bestVisit', fmt: 'int', dfmt: 'avg', dir: 1, eps: 0.05, val: i => (i.bestVisit ? i.bestVisit.value : null) },
  { k: 'busts', ind: 'busts', term: 'busts', fmt: 'int', dfmt: 'avg', dir: -1, eps: 0.05, val: i => (i.played ? i.busts : null) },
  { k: 'bustCost', ind: null, term: 'bustCost', fmt: 'pts', dfmt: 'pts1', dir: -1, eps: 0.05, val: i => (i.played ? i.bustPoints : null) },
  { k: 'checkoutRate', ind: 'checkout', term: 'checkoutRate', fmt: 'pct', dfmt: 'pct', dir: 1, eps: 0.005, val: i => i.checkoutRate },
];
const CRICKET_FIGURES = [
  { k: 'mpr', ind: 'mpr', term: 'mpr', fmt: 'mpr', dfmt: 'mpr', dir: 1, eps: 0.05, val: i => i.mpr },
  { k: 'ckMarks', ind: 'ckMarks', term: 'marks', fmt: 'int', dfmt: 'avg', dir: 1, eps: 0.05, val: i => (i.played ? i.marks : null) },
  { k: 'ckBest', ind: 'ckBest', term: 'ckBestVisit', fmt: 'int', dfmt: 'avg', dir: 1, eps: 0.05, val: i => (i.bestVisit ? i.bestVisit.value : null) },
  { k: 'ckDarts', ind: 'ckDarts', term: 'darts', fmt: 'int', dfmt: 'avg', dir: 0, eps: 0, val: i => (i.played ? i.darts : null) },
];

/**
 * Chiffres clés des parties solo. `sessions` : les parties des filtres (période comprise) ; `habitSessions` : les mêmes filtres de jeu,
 * de départ et de jeu de fléchettes, SANS période. Chaque chiffre : { k, ind, term, fmt, dfmt, dir, value (la période), last (dernière
 * séance), habit, delta, sense }. La flèche compare la dernière SÉANCE (le jour de parties) à l'habitude : la moyenne des séances
 * précédentes, une valeur par séance (comme Stats › Entraînement › Exercices), jamais la valeur de la période.
 * Renvoie aussi `tally` : parties jouées, finies, abandonnées (les abandons sont à part, jamais dans une moyenne de victoires).
 */
export function soloKeyFigures({ sessions, habitSessions = [], kind, pid }) {
  const defs = kind === 'cricket' ? CRICKET_FIGURES : X01_FIGURES;
  const groups = dayGroups(sessions);
  const last = groups[0] || null;
  const before = last ? dayGroups(habitSessions.filter(r => r.startedAt < last.at)) : [];
  const all = indicatorsOf(sessions, kind, pid);
  const lastInd = last ? indicatorsOf(last.sessions, kind, pid) : null;
  const beforeInd = before.map(g => indicatorsOf(g.sessions, kind, pid));
  const figures = defs.map(def => {
    const lastValue = lastInd ? def.val(lastInd) : null;
    const c = compare(lastValue, habit(beforeInd.map(def.val)), def.dir || 1, def.eps);
    return { k: def.k, ind: def.ind, term: def.term, fmt: def.fmt, dfmt: def.dfmt, dir: def.dir, value: def.val(all), last: lastValue, habit: c.habit, delta: c.delta, sense: def.dir ? c.sense : null };
  });
  return { figures, tally: { played: all.played, finished: all.finished, abandoned: all.abandoned }, last };
}

/** Moyenne / 3 fl. (X01) ou MPR (Cricket) d'un ensemble de parties solo. */
const mainValue = (sessions, kind, pid) => { const i = indicatorsOf(sessions, kind, pid); return kind === 'cricket' ? i.mpr : i.average; };

/**
 * Lignes d'une séance : une par partie, de la plus ancienne à la plus récente — { r, n, label (« 301 », « Cricket »), avg (moyenne ou MPR),
 * best (meilleure volée), darts, done (partie finie), href }.
 */
export function soloRows(group, kind, pid) {
  return group.sessions.map((r, i) => {
    const ind = indicatorsOf([r], kind, pid);
    const c = gameConfig(r);
    return {
      r, n: i + 1, label: kind === 'cricket' ? 'Cricket' : String(c ? c.startScore : '—'), setup: gameLabel(r),
      avg: kind === 'cricket' ? ind.mpr : ind.average, best: ind.bestVisit ? ind.bestVisit.value : null, darts: ind.darts, done: ind.finished > 0 && !r.stopped,
      href: `#/entrainement/seance/${r.id}`,
    };
  });
}

/** Courbe : un point par séance (jour), de la plus ancienne à la plus récente — { at, v, id (première partie du jour), n (parties) } ; valeur absente sautée. */
export function soloCurve(sessions, kind, pid) {
  const out = [];
  for (const g of dayGroups(sessions).reverse()) {
    const v = mainValue(g.sessions, kind, pid);
    if (v !== null && v !== undefined && Number.isFinite(v)) out.push({ at: g.at, v, id: g.sessions[0].id, n: g.sessions.length });
  }
  return out;
}

/** Parties X01 de chaque départ (période et jeu de fléchettes des filtres, pas le départ) : [{ start, n }] et le total, pour les raccourcis. */
export function soloStarts(trainings, pid, raw, opts = {}) {
  const f = soloFilters(raw);
  const list = soloPool(trainings, pid, { ...f, start: 'tous' }, { ...opts, start: false });
  const x01 = list.filter(r => r.exercise === 'x01');
  return { total: x01.length, starts: STARTS.map(s => ({ start: s, n: x01.filter(r => startOf(r) === s).length })).filter(x => x.n) };
}

/**
 * Records datés des parties solo (lot D3 : les Records d'entraînement sont fusionnés dans Stats › Entraînement). `sessions` : toutes les
 * parties solo du joueur pour ce jeu, sans filtre de période (« depuis toujours »). Une seule règle : `recordsFromIndicators` (records.js,
 * un record = une date, la première partie qui l'a atteint). Seulement ce que les chiffres clés ne donnent pas : meilleure moyenne,
 * meilleur départ, plus grosse finition, manche la plus courte, le plus de volées à 100+ en une séance (X01) ; meilleur MPR (Cricket).
 * [{ k, term, value, fmt ('avg' | 'int' | 'mpr'), at, ref }] ; `ref` : { kind: 'training', id } (source ouverte par infos.js › refHref).
 */
export function soloRecords(sessions, kind, pid) {
  const ind = indicatorsOf(sessions, kind, pid);
  const out = [];
  const add = (k, term, fmt, x, value = x && x.value) => { if (x && value !== null && value !== undefined) out.push({ k, term, value, fmt, at: x.at, ref: x.ref }); };
  if (kind === 'cricket') {
    const best = ind.series.filter(s => s.mpr !== null && s.mpr !== undefined).reduce((m, s) => (!m || s.mpr > m.mpr ? s : m), null);
    add('ckBestMpr', 'mpr', 'mpr', best, best && best.mpr);
    return out;
  }
  const r = recordsFromIndicators(ind);
  add('bestAverage', 'bestAverage', 'avg', r.avg);
  add('bestFirst9', 'first9', 'avg', r.first9);
  add('bestFinish', 'bestFinish', 'int', r.fin);
  add('shortestLeg', 'shortestLeg', 'int', r.leg);
  const tons = ind.series.filter(s => s.tons > 0).reduce((m, s) => (!m || s.tons > m.tons ? s : m), null);
  add('tons', 'tons', 'int', tons, tons && tons.tons);
  return out;
}

/**
 * Parties solo par jeu de fléchettes (lot D3) : [{ k (id ou ''), n (fléchettes), value (moyenne sur 3 fl. en X01, MPR au Cricket, pondérée par les
 * fléchettes comptées), triples, doubles (parts des fléchettes) }] — un jeu par ligne, ou seulement `onlySet`. Quand le jeu a changé en cours de
 * partie, chaque jeu ne compte que ses fléchettes.
 */
export function bySetGameRows(sessions, onlySet = null) {
  const rows = new Map();
  for (const r of sessions) {
    if (!isGameSession(r)) continue;
    const a = analysisOf(r);
    for (const k of setsUsed(r).map(x => x || '')) {
      if (onlySet && k !== onlySet) continue;
      const idx = idxOfSet(r, (r.setChanges || []).length ? k : null);
      const part = gamePart(r.exercise, idx.map(i => r.darts[i]), idx.map(i => a.extra.credit[i]));
      const x = rows.get(k) || { k, n: 0, t: 0, d: 0, parts: [] };
      x.n += part.n; x.t += part.triples; x.d += part.doubles; x.parts.push(part);
      rows.set(k, x);
    }
  }
  return [...rows.values()].map(x => {
    const counted = x.parts.reduce((n, p) => n + p.counted, 0);
    return { k: x.k, n: x.n, value: counted ? x.parts.reduce((n, p) => n + (p.value || 0) * p.counted, 0) / counted : null, triples: x.n ? x.t / x.n : null, doubles: x.n ? x.d / x.n : null };
  });
}

// ------------------------------------------------------------------ courbes d'un chiffre (revue du lot D : aucune courbe de l'ancien écran n'est perdue)
const share = (ds, f) => (ds.length ? ds.filter(f).length / ds.length : null);
const SHARES = {
  tripleRate: { label: () => label('tripleRate'), info: () => defOf('tripleRate'), f: d => d.multiplier === 3 && d.segment > 0 },
  doubleRate: { label: () => label('doubleHitRate'), info: () => defOf('doubleHitRate'), f: d => d.multiplier === 2 && d.segment > 0 },
  offRate: { label: () => label('offRate'), info: () => defOf('offRate'), f: d => d.segment === MISS },
};
/** Clés des courbes proposées pour un jeu : chaque chiffre de l'Évolution du X01 (moyenne comprise), puis triples, doubles, hors cible ; au Cricket : MPR et les trois parts. */
export function soloMetricKeys(kind) {
  const x01 = X01_METRICS.map(m => m.k).filter(k => k !== 'offRate');
  return kind === 'cricket' ? ['mpr', 'tripleRate', 'doubleRate', 'offRate'] : [...x01, 'tripleRate', 'doubleRate', 'offRate'];
}
/**
 * Courbe d'un chiffre, une partie solo = un point, de la plus ancienne à la plus récente : { points: [{ at, v, id }], fmt ('dec1' | 'int' | 'pct' | 'pm' | 'mpr'),
 * label, info, dir }. `setId` : jeu de fléchettes filtré (pour les parts de fléchettes).
 */
export function soloMetricCurve(sessions, kind, key, pid, setId = null) {
  const points = [];
  let fmt = 'dec1', lab = key, info = '', dir = 1;
  if (SHARES[key]) {
    const def = SHARES[key];
    fmt = 'pct'; lab = def.label(); info = def.info(); dir = key === 'offRate' ? -1 : 1;
    for (const r of sessions) { const v = share(dartsOfSet(r, setId), def.f); if (v !== null) points.push({ at: r.startedAt, v, id: r.id }); }
  } else if (key === 'mpr') {
    fmt = 'mpr'; lab = label('mpr'); info = defOf('mpr');
    for (const r of sessions) { const v = indicatorsOf([r], 'cricket', pid).mpr; if (v !== null && v !== undefined) points.push({ at: r.startedAt, v, id: r.id }); }
  } else {
    const m = X01_METRICS.find(x => x.k === key);
    if (m) {
      fmt = m.fmt; lab = m.label; info = m.info; dir = m.dir;
      for (const r of sessions) {
        if (r.exercise !== 'x01') continue;
        let v = null;
        try { v = x01SoloMetrics(r)[key]; } catch (e) { v = null; }
        if (v !== null && v !== undefined && Number.isFinite(v)) points.push({ at: r.startedAt, v, id: r.id });
      }
    }
  }
  return { points, fmt, label: lab, info, dir };
}
