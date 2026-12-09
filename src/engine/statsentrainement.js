// Strela — calculs de Stats › Entraînement (refonte des stats, lot D1, 0.29.0). JS pur, sans DOM ni base.
// Deux familles : les EXERCICES (cible imposée : précision en cm, groupement, dans la cible) et les PARTIES SOLO (mode « jeu » :
// X01 et Cricket aux vraies règles, sans précision en cm). Ce fichier traite les exercices ; les parties solo n'ont ici que de
// quoi remplir la carte d'entrée (le lot D2 les développe).
//   exerciseSessions(trainings, pid, filters)      séances d'exercice comptées du joueur (période, exercice, jeu de fléchettes)
//   dayGroups(sessions)                           « séances » : les exercices d'une même journée de soirée (décalée de 6 h)
//   aimOf(sessions, setId)                        précision, dans la cible, groupement d'un ensemble de séances
//   exerciseFigures({ sessions, habitSessions })  les 4 chiffres clés, dernière séance comparée à l'habitude (habit.js)
//   lastSessionRows(group, level)                 une ligne par exercice de la dernière séance : résultat clé et objectif
//   exerciseTrends / exerciseTable                tendances et « dernier et meilleur » par exercice
//   exerciseFlags(sessions, setId)                hors cible, simples int. / ext., bulls, fléchettes, approximations
// Les séances mises de côté sont exclues partout (countedTrainings) ; les parties solo n'entrent jamais dans les exercices.
import {
  analyze, sessionValue, isGameSession, countedTrainings, setsUsed, setAt, goalOf, goalMet, zoneOf, gamePart, EXERCISES, ALL_EXERCISES, GAME_EXERCISES,
} from './training.js';
import { filterPeriod, normalizeFilters } from './statsfilter.js';
import { habit, compare, previousSessions } from './habit.js';
import { sessionDayKey } from './statsparties.js';
import { trend } from './trends.js';
import { gameState, playerStats } from './stats.js';
import { applyFilters } from './statsfilter.js';

/** Exercices à cible (tout sauf les parties solo X01 et Cricket). */
export const EXERCISE_KEYS = Object.freeze(ALL_EXERCISES.filter(k => !GAME_EXERCISES.includes(k)));

// ------------------------------------------------------------------ analyse mise en cache
const cache = new Map();
/** Analyse d'une séance, gardée tant que ses fléchettes, ses blocs et son jeu ne changent pas. */
export function analysisOf(r) {
  const k = `${r.id}:${r.darts.length}:${(r.blocks || []).length}:${JSON.stringify(r.setChanges || [])}:${r.setId}`;
  if (!cache.has(k)) cache.set(k, analyze(r));
  return cache.get(k);
}

/**
 * Chiffres d'une séance, pour le jeu `setId` (null : la séance entière) : quand le jeu a changé en cours de séance, seules
 * les fléchettes lancées avec ce jeu comptent. { darts, hits, spread, points, rate, dist, distN, approx, offNoPos }.
 */
export function setPart(r, setId = null, a = analysisOf(r)) {
  if (setId !== null && a.extra.bySet) {
    const x = a.extra.bySet.find(y => (y.setId || '') === setId);
    return x ? { darts: x.darts, hits: x.hits, spread: x.spread, points: x.points, rate: x.rate, dist: x.dist, distN: x.distN, approx: x.approx, offNoPos: x.offNoPos }
      : { darts: 0, hits: 0, spread: null, points: 0, rate: null, dist: null, distN: 0, approx: 0, offNoPos: 0 };
  }
  return { darts: a.darts, hits: a.hits, spread: a.spread, points: a.points, rate: a.rate, dist: a.dist, distN: a.distN, approx: a.approx, offNoPos: a.offNoPos };
}

/** Rangs des fléchettes d'une séance lancées avec le jeu `setId` (toutes sans filtre, ou sans changement de jeu). */
export const idxOfSet = (r, setId) => r.darts.map((_, i) => i).filter(i => setId === null || !(r.setChanges || []).length || (setAt(r, i) || '') === setId);
/** Fléchettes d'une séance lancées avec le jeu filtré. */
export const dartsOfSet = (r, setId = null) => idxOfSet(r, setId).map(i => r.darts[i]);

// ------------------------------------------------------------------ séances
/** Filtres lus pour l'entraînement : exercice inconnu ou de partie solo = « tous ». Le départ et la source n'y ont pas de sens. */
export function trainFilters(raw) {
  const f = normalizeFilters(raw);
  return { ...f, exercise: EXERCISE_KEYS.includes(f.exercise) ? f.exercise : 'tous', start: 'tous', source: 'toutes' };
}

/**
 * Séances d'exercice du joueur, de la plus ancienne à la plus récente : comptées (pas mises de côté), avec au moins une fléchette,
 * hors parties solo. `period: false` : sans filtre de période (l'habitude ne le subit jamais).
 */
export function exerciseSessions(trainings, pid, raw, { period = true, now = Date.now() } = {}) {
  const f = trainFilters(raw);
  let list = countedTrainings(trainings).filter(r => r.player === pid && Array.isArray(r.darts) && r.darts.length > 0 && !isGameSession(r)
    && (f.exercise === 'tous' || r.exercise === f.exercise) && (f.set === 'tous' || setsUsed(r).includes(f.set)));
  if (period) list = filterPeriod(list, f.period, now);
  return list.sort((a, b) => a.startedAt - b.startedAt);
}

/** Parties solo (mode « jeu ») du joueur, comptées, avec au moins une fléchette, de la plus ancienne à la plus récente. */
export function soloSessions(trainings, pid, raw, { period = true, now = Date.now() } = {}) {
  const f = trainFilters(raw);
  let list = countedTrainings(trainings).filter(r => r.player === pid && Array.isArray(r.darts) && r.darts.length > 0 && isGameSession(r) && (f.set === 'tous' || setsUsed(r).includes(f.set)));
  if (period) list = filterPeriod(list, f.period, now);
  return list.sort((a, b) => a.startedAt - b.startedAt);
}

/**
 * Séances (au sens de Stats › Entraînement) : les exercices d'une même journée de soirée (une séance lancée avant 6 h compte pour
 * la veille), de la plus récente à la plus ancienne : { key, day, at (premier départ), end, sessions (de la plus ancienne à la plus récente) }.
 */
export function dayGroups(sessions) {
  const by = new Map();
  for (const r of [...sessions].sort((a, b) => a.startedAt - b.startedAt)) {
    const key = sessionDayKey(r.startedAt);
    let g = by.get(key);
    if (!g) { g = { key, day: key, at: r.startedAt, end: r.startedAt, sessions: [] }; by.set(key, g); }
    g.sessions.push(r);
    g.end = Math.max(g.end, Number.isFinite(r.endedAt) ? r.endedAt : r.startedAt);
  }
  return [...by.values()].sort((a, b) => b.at - a.at);
}

// ------------------------------------------------------------------ chiffres
/** Moyenne des distances (mm) de plusieurs parties de séance, pondérée par les fléchettes mesurées ; null si aucune. */
export function distOf(parts) {
  const n = parts.reduce((k, x) => k + (x.distN || 0), 0);
  return n ? parts.reduce((k, x) => k + (x.dist || 0) * (x.distN || 0), 0) / n : null;
}

/** Précision (mm), dans la cible (0 à 1), groupement (mm) et nombre d'exercices d'un ensemble de séances d'exercice. */
export function aimOf(sessions, setId = null) {
  const parts = sessions.filter(r => !isGameSession(r)).map(r => setPart(r, setId));
  const hits = parts.reduce((n, a) => n + a.hits, 0), n = parts.reduce((k, a) => k + a.darts, 0);
  const spreads = parts.filter(a => a.points >= 3 && a.spread !== null).map(a => a.spread);
  return { n: parts.length, darts: n, hits, prec: distOf(parts), rate: n ? hits / n : null, spread: spreads.length ? spreads.reduce((a, b) => a + b, 0) / spreads.length : null };
}

// k : clé de la fiche (infos.js) ; term : clé du glossaire ; fmt : 'cm' (mm affichés en cm), 'pct', 'int' ; dir : 1 plus haut = mieux,
// -1 plus bas = mieux, 0 ni l'un ni l'autre (pas de flèche) ; eps : écart minimal « égal » (mm, ou part) ; val(aim) → nombre ou null.
const FIGURES = [
  { k: 'prec', term: 'precision', fmt: 'cm', dir: -1, eps: 1, val: a => a.prec },
  { k: 'rate', term: 'hitRate', fmt: 'pct', dir: 1, eps: 0.005, val: a => a.rate },
  { k: 'spread', term: 'spread', fmt: 'cm', dir: -1, eps: 1, val: a => a.spread },
  { k: 'sessions', term: 'sessions', fmt: 'int', dir: 0, eps: 0, val: null },
];

/**
 * Chiffres clés des exercices. `sessions` : les séances d'exercice des filtres (période comprise) ; `habitSessions` : les mêmes filtres
 * d'exercice et de jeu, SANS période. Chaque chiffre : { k, term, fmt, dir, value (la période), last (dernière séance), habit, delta, sense }.
 * La flèche compare la dernière séance à l'habitude (moyenne des séances précédentes, une valeur par séance), jamais la valeur de la période.
 * « Séances » : le nombre de séances de la période ; en dessous, le nombre d'exercices de la dernière (`last`).
 */
export function exerciseFigures({ sessions, habitSessions = [], setId = null }) {
  const groups = dayGroups(sessions);
  const last = groups[0] || null;
  const before = last ? dayGroups(habitSessions.filter(r => r.startedAt < last.at)) : [];
  return FIGURES.map(def => {
    if (!def.val) return { k: def.k, term: def.term, fmt: def.fmt, dir: 0, value: groups.length, last: last ? last.sessions.length : null, habit: null, delta: null, sense: null };
    const value = def.val(aimOf(sessions, setId));
    const lastValue = last ? def.val(aimOf(last.sessions, setId)) : null;
    const c = compare(lastValue, habit(before.map(g => def.val(aimOf(g.sessions, setId)))), def.dir, def.eps);
    return { k: def.k, term: def.term, fmt: def.fmt, dir: def.dir, value, last: lastValue, habit: c.habit, delta: c.delta, sense: c.sense };
  });
}

/** Valeur d'une séance par jour pour la courbe : un point par séance, de la plus ancienne à la plus récente (précision en mm, null sautée). */
export function dayCurve(sessions, key = 'prec', setId = null) {
  const out = [];
  for (const g of dayGroups(sessions).reverse()) {
    const a = aimOf(g.sessions, setId);
    const v = key === 'rate' ? a.rate : key === 'spread' ? a.spread : a.prec;
    if (v !== null && v !== undefined) out.push({ at: g.at, v, id: g.sessions[0].id });
  }
  return out;
}

// ------------------------------------------------------------------ dernière séance
/**
 * Une ligne par exercice de la séance : { r, name, sv (résultat clé : sessionValue), goal (objectif du niveau, ou null), met (true, false ou null) }.
 * `level` : niveau du joueur (training.js › levelOf).
 */
export function lastSessionRows(group, level) {
  if (!group) return [];
  return group.sessions.map(r => {
    const a = analysisOf(r);
    let sv = null;
    try { sv = sessionValue(r, a); } catch (e) { sv = null; }
    return { r, name: (EXERCISES[r.exercise] || EXERCISES.libre).name, sv, goal: goalOf(r.exercise, level), met: goalMet(r, a, level) };
  });
}

// ------------------------------------------------------------------ par exercice
const EPS_OF = { pct: 0.005, avg: 0.05, mpr: 0.05, int: 0 };
/**
 * Dernier et meilleur par exercice (séances des filtres) : [{ key, name, count, last, best, label, fmt, dir }] dans l'ordre des exercices ;
 * `last` et `best` : sessionValue ({ v, fmt, dir, label }) ou null. `count` : séances de l'exercice.
 */
export function exerciseTable(sessions) {
  return EXERCISE_KEYS.map(k => {
    const list = sessions.filter(r => r.exercise === k);
    if (!list.length) return null;
    const pairs = list.map(r => ({ r, v: sessionValue(r, analysisOf(r)) })).filter(x => x.v);
    const lastV = pairs.length ? pairs[pairs.length - 1].v : null;
    const bestP = pairs.length ? pairs.reduce((b, x) => ((x.v.dir > 0 ? x.v.v > b.v.v : x.v.v < b.v.v) ? x : b)) : null;
    // `bestAt` / `bestId` : date et séance du record (lot D3 : les Records d'entraînement sont ici, un record = une date).
    return { key: k, name: EXERCISES[k].name, count: list.length, last: lastV, best: bestP ? bestP.v : null, bestAt: bestP ? bestP.r.startedAt : null, bestId: bestP ? bestP.r.id : null,
      label: lastV ? lastV.label : '', fmt: lastV ? lastV.fmt : 'pct', dir: lastV ? lastV.dir : 1 };
  }).filter(Boolean);
}

/**
 * Tendances par exercice : la dernière séance de chaque exercice (des filtres) comparée à l'habitude (toutes les séances précédentes
 * du même exercice, hors mises de côté, sans période : habit.js › previousSessions). [{ key, name, n, fmt, dir, label, last, habit, delta, sense }],
 * les exercices pratiqués le plus récemment d'abord. Les parties solo et les exercices sans résultat chiffré n'y sont pas.
 */
export function exerciseTrends(sessions, trainings, pid) {
  const rows = [];
  for (const k of EXERCISE_KEYS) {
    const list = sessions.filter(r => r.exercise === k && !r.stopped);
    if (!list.length) continue;
    const lastRec = list[list.length - 1];
    const sv = sessionValue(lastRec, analysisOf(lastRec));
    if (!sv) continue;
    const values = previousSessions(trainings.filter(r => r.player === pid), lastRec).map(r => { const v = sessionValue(r, analysisOf(r)); return v ? v.v : null; });
    const c = compare(sv.v, habit(values), sv.dir, EPS_OF[sv.fmt] ?? 0);
    rows.push({ key: k, name: EXERCISES[k].name, n: list.length, fmt: sv.fmt, dir: sv.dir, label: sv.label, last: sv.v, habit: c.habit, delta: c.delta, sense: c.sense, at: lastRec.startedAt });
  }
  return rows.sort((a, b) => b.at - a.at);
}

/** Par jeu de fléchettes (exercices) : [{ k (id ou ''), n (séances), darts, hits, prec, rate, spread }] — un jeu par ligne, ou seulement `onlySet`. */
export function bySetRows(sessions, onlySet = null) {
  const rows = new Map();
  for (const r of sessions) {
    if (isGameSession(r)) continue;
    const a = analysisOf(r);
    for (const k of setsUsed(r).map(x => x || '')) {
      if (onlySet && k !== onlySet) continue;
      if (!rows.has(k)) rows.set(k, { k, n: 0, darts: 0, hits: 0, spread: [], parts: [] });
      const x = rows.get(k), part = setPart(r, a.extra.bySet ? k : null, a);
      x.n++; x.darts += part.darts; x.hits += part.hits; x.parts.push(part);
      if (part.points >= 3 && part.spread !== null) x.spread.push(part.spread);
    }
  }
  return [...rows.values()].map(x => ({ k: x.k, n: x.n, darts: x.darts, hits: x.hits, prec: distOf(x.parts), rate: x.darts ? x.hits / x.darts : null, spread: x.spread.length ? x.spread.reduce((a, b) => a + b, 0) / x.spread.length : null }));
}

// ------------------------------------------------------------------ autres chiffres d'un exercice
/** Fléchettes d'un ensemble de séances d'exercice, pour le jeu filtré. */
export const exerciseDarts = (sessions, setId = null) => sessions.filter(r => !isGameSession(r)).flatMap(r => dartsOfSet(r, setId));

/**
 * Chiffres complémentaires : { darts, off (hors cible), offRate, si / se (simples intérieurs / extérieurs), bulls, approx (fléchettes
 * saisies au pavé), noPos (hors cible sans position) }.
 */
export function exerciseFlags(sessions, setId = null) {
  const darts = exerciseDarts(sessions, setId);
  const zs = darts.map(zoneOf);
  const parts = sessions.filter(r => !isGameSession(r)).map(r => setPart(r, setId));
  return {
    darts: darts.length, off: darts.filter(d => d.segment === 0).length, offRate: darts.length ? darts.filter(d => d.segment === 0).length / darts.length : null,
    si: zs.filter(z => z === 'si').length, se: zs.filter(z => z === 'se').length, bulls: darts.filter(d => d.segment === 25).length,
    approx: parts.reduce((n, x) => n + (x.approx || 0), 0), noPos: parts.reduce((n, x) => n + (x.offNoPos || 0), 0),
  };
}

// ------------------------------------------------------------------ parties solo (carte d'entrée ; le lot D2 les développe)
/**
 * Moyenne sur 3 fléchettes (X01 solo) et MPR (Cricket solo) d'un ensemble de parties solo, pondérées par les fléchettes comptées ;
 * { x01, cricket, n (parties), n01, nCk }. Même calcul que l'ancien écran (training.js › gamePart).
 */
export function soloFigures(sessions, setId = null) {
  const by = { x01: [], cricket: [] };
  for (const r of sessions) {
    if (!isGameSession(r)) continue;
    const a = analysisOf(r);
    const idx = idxOfSet(r, setId);
    by[r.exercise].push(gamePart(r.exercise, idx.map(i => r.darts[i]), idx.map(i => a.extra.credit[i])));
  }
  const value = parts => { const n = parts.reduce((k, p) => k + p.counted, 0); return n ? parts.reduce((k, p) => k + (p.value || 0) * p.counted, 0) / n : null; };
  return { x01: value(by.x01), cricket: value(by.cricket), n01: by.x01.length, nCk: by.cricket.length, n: by.x01.length + by.cricket.length };
}

// ------------------------------------------------------------------ courbe d'un chiffre, tendances sur 10 séances

/**
 * Courbe d'un chiffre séance par séance (une séance d'exercice = un point), de la plus ancienne à la plus récente.
 * `key` : 'prec' (mm), 'spread' (mm), 'rate', 'off' (parts), 'exercise' (résultat clé de l'exercice : sessionValue).
 * Renvoie { points: [{ at, v, id }], fmt, label } ; `fmt` : 'cm', 'pct' ou le format de sessionValue.
 */
export function sessionCurve(sessions, key, setId = null) {
  const points = [];
  let fmt = key === 'prec' || key === 'spread' ? 'cm' : 'pct', label = '';
  for (const r of sessions) {
    if (isGameSession(r)) continue;
    const a = analysisOf(r);
    const x = setPart(r, setId, a);
    let v = null;
    if (key === 'prec') v = x.dist;
    else if (key === 'spread') v = x.points >= 3 ? x.spread : null;
    else if (key === 'rate') v = x.rate;
    else if (key === 'off') { const ds = dartsOfSet(r, setId); v = ds.length ? ds.filter(d => d.segment === 0).length / ds.length : null; }
    else { const sv = sessionValue(r, a); if (sv) { v = sv.v; fmt = sv.fmt; label = sv.label; } }
    if (v !== null && v !== undefined && Number.isFinite(v)) points.push({ at: r.startedAt, v, id: r.id });
  }
  return { points, fmt, label };
}

/**
 * Tendances précision et groupement (mm) sur les dix dernières séances de la période, au global et pour chaque exercice
 * (il en faut quatre pour une flèche) : [{ key ('' : tous), name, n, prec, spread }] ; `prec` et `spread` : trends.js › trend.
 */
export function precisionTrends(sessions, setId = null) {
  const aimed = sessions.filter(r => !isGameSession(r));
  const one = (name, key, list) => {
    const parts = list.map(r => setPart(r, setId));
    return { name, key, n: list.length, prec: trend(parts.map(x => x.dist), -1), spread: trend(parts.map(x => (x.points >= 3 ? x.spread : null)), -1) };
  };
  if (!aimed.length) return [];
  const rows = [one('Tous les exercices', '', aimed)];
  for (const k of EXERCISE_KEYS) {
    const list = aimed.filter(r => r.exercise === k);
    if (list.length) rows.push(one(EXERCISES[k].name, k, list));
  }
  return rows;
}

/** Séances de la liste dont l'objectif du niveau est tenu : { held, of } (séances complètes avec un objectif). */
export function goalsHeld(sessions, level) {
  let held = 0, of = 0;
  for (const r of sessions) {
    const m = goalMet(r, analysisOf(r), level);
    if (m === null) continue;
    of += 1;
    if (m) held += 1;
  }
  return { held, of };
}

// ------------------------------------------------------------------ parties de soirée des exports (source PARTIES / LES DEUX, revue du lot D)
/** Fléchettes d'un joueur dans une partie (illisible : aucune). */
export function gameDartsOf(g, pid) {
  const i = g.config.players.indexOf(pid);
  const out = [];
  try { for (const v of gameState(g).visits) if (v.player === i) out.push(...v.darts); } catch (e) { /* partie illisible */ }
  return out;
}
/**
 * Parties X01 de soirée du joueur pour les exports : période et départ des filtres de l'écran ; aucune quand un jeu de fléchettes ou un exercice
 * est choisi (une partie n'a ni l'un ni l'autre). De la plus ancienne à la plus récente.
 */
export function exportGames(allGames, pid, raw, now = Date.now()) {
  const f = normalizeFilters(raw);
  if (f.set !== 'tous' || f.exercise !== 'tous') return [];
  return applyFilters(allGames.filter(g => g.config.players.includes(pid) && g.darts.length), [], { ...f, source: 'toutes' }, pid, now).games.sort((a, b) => a.startedAt - b.startedAt);
}
/** Section « parties de soirée » du fichier pour une IA : { n, average, tripleRate, doubleHitRate, finishRate, list } (null sans partie). */
export function partiesExport(games, pid) {
  if (!games.length) return null;
  const ps = playerStats(games, pid);
  return { n: games.length, average: ps.average, tripleRate: ps.tripleRate ?? null, doubleHitRate: ps.doubleHitRate ?? null, finishRate: ps.checkoutRate ?? null,
    list: games.map(g => { const s1 = playerStats([g], pid); return { at: g.startedAt, label: `${g.config.startScore} ${g.config.outMode === 'single' ? 'simple' : 'double'} · ${g.config.players.length} joueurs`, average: s1.average, result: s1.won ? 'gagnée' : g.abandoned ? 'abandonnée' : 'perdue' }; }) };
}
