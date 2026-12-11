// Strela — comparer deux joueurs (0.31.0, docs/comparer.md). JS pur, sans DOM ni base.
//
// API : comparePlayers({ games, ckGames, a, b, together = false, start = 'tous', friendA = false, friendB = false })
//   - `friendA` / `friendB` : le joueur est un ami (la courbe ouvre la partie, pas une soirée qu'il n'a peut-être pas ici)
//   - `games` / `ckGames` : parties X01 / Cricket DÉJÀ filtrées par période et source (statsfilter.js › filterPeriod,
//     filterSource) mais PAS par départ : le filtre de départ est appliqué ICI, joueur par joueur (applyFilters avec le
//     pid, à cause du handicap, où chacun a son propre départ).
//   - `together` : ne garder que les parties où a ET b jouaient.
//   - `start` : 'tous', un départ précis (101, 201, 301, 501, 701) ou 'cricket'.
// Résultat : { a, b (résumés { played, x01Played, ckPlayed }), families: [{ key, title, rows, score: [na, nb] }],
//   score: [na, nb], decided (critères où l'un fait mieux que l'autre), duel (faceToFace ou null), curve: { a, b } }.
// Chaque ligne : { key, label, a, b, dir (1 ↑, -1 ↓, 0 ·), fmt ('dec1' | 'pct' | 'int'), winner ('a' | 'b' | null), gap }.
// Toutes les valeurs viennent des fonctions existantes (playerStats, x01Indicators, cricketIndicators, winRate,
// cricketPlayerStats, dartsToFinish) ; seul bustAvgLoss est un rapport simple sur elles (tonsPerGame et bustsPerGame lisent x01Indicators).
// Une pourcentage est une fraction (0,42) ; l'écart d'un pourcentage s'affiche en points (gapText).

import { applyFilters } from './statsfilter.js';
import { playerStats, faceToFace, gameState, isShell } from './stats.js';
import { cricketPlayerStats } from './cricket.js';
import { x01Indicators, cricketIndicators, x01Sources, cricketSources } from './indicators.js';
import { winRate, groupSessions, sessionAverages } from './statsparties.js';
import { finishLegs } from './resume.js';
import { label } from './glossary.js';
import { EXERCISES, countedTrainings } from './training.js';
import { filterPeriod } from './statsfilter.js';
import { EXERCISE_KEYS, trainFilters, exerciseSessions, dayGroups, aimOf, dayCurve } from './statsentrainement.js';
import { soloPool, indicatorsOf, soloCurve } from './statssolo.js';
import { asGame } from './indicators.js';
import { countSessions } from './armorycompare.js';

/** Familles et critères (clé du glossaire, sens, format). `onlyStart` : critère montré seulement pour un départ précis. */
export const COMPARE_FAMILIES = Object.freeze([
  { key: 'score', title: 'SCORE', rows: [
    { key: 'average', dir: 1, fmt: 'dec1' }, { key: 'first9', dir: 1, fmt: 'dec1' }, { key: 'tonsPerGame', dir: 1, fmt: 'dec1' }] },
  { key: 'finish', title: 'FINITION', rows: [
    { key: 'checkoutRate', dir: 1, fmt: 'pct' }, { key: 'dartsToFinish', dir: -1, fmt: 'dec1', onlyStart: true }, { key: 'bestFinish', dir: 1, fmt: 'int' }] },
  { key: 'precision', title: 'PRÉCISION', rows: [
    { key: 'tripleRate', dir: 1, fmt: 'pct' }, { key: 'doubleHitRate', dir: 1, fmt: 'pct' }, { key: 'offRate', dir: -1, fmt: 'pct' }] },
  { key: 'busts', title: 'BUSTS', rows: [
    { key: 'bustsPerGame', dir: -1, fmt: 'dec1' }, { key: 'bustAvgLoss', dir: -1, fmt: 'dec1' }] },
  { key: 'records', title: 'RECORDS', rows: [
    { key: 'bestVisit', dir: 1, fmt: 'int' }, { key: 'bestAverage', dir: 1, fmt: 'dec1' }, { key: 'shortestLeg', dir: -1, fmt: 'int' }] },
  { key: 'results', title: 'RÉSULTATS', rows: [
    { key: 'winRate', dir: 1, fmt: 'pct' }] },
  { key: 'cricket', title: 'CRICKET', rows: [
    { key: 'mpr', dir: 1, fmt: 'dec1' }, { key: 'ckWinRate', dir: 1, fmt: 'pct' }, { key: 'ckBestVisit', dir: 1, fmt: 'int' }] },
].map(f => Object.freeze({ ...f, rows: Object.freeze(f.rows.map(r => Object.freeze({ ...r, label: label(r.key) }))) })));

// 'cm' : valeur en centimètres, une décimale (la précision et le groupement de l'entraînement, calculés en mm, sont divisés par 10).
// Valeur arrondie comme à l'affichage, en entier (pourcentage : points entiers ; décimal : dixièmes) ; l'échelle donne l'unité de l'entier.
const SCALE = { dec1: 10, pct: 100, int: 1, cm: 10 };
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Moyenne perdue à cause des busts (glossaire) : moyenne sans les volées bust (fléchettes comprises) moins la vraie moyenne ; 0 sans bust. */
function bustAvgLoss(games, pid) {
  let pts = 0, darts = 0, ptsOk = 0, dartsOk = 0, busts = 0;
  for (const g of games) {
    const p = g.config.players.indexOf(pid);
    if (p < 0 || isShell(g)) continue;
    let s;
    try { s = gameState(g); } catch (e) { continue; }
    for (const v of s.visits) {
      if (v.player !== p) continue;
      pts += v.scored; darts += v.darts.length;
      if (v.bust) busts += 1; else { ptsOk += v.scored; dartsOk += v.darts.length; }
    }
  }
  if (!darts || !dartsOk) return null;
  return busts ? (ptsOk / dartsOk) * 3 - (pts / darts) * 3 : 0;
}

/** Fléchettes pour finir : total des fléchettes des manches gagnées ÷ nombre de manches gagnées (glossaire), sur toutes les parties du joueur. */
function dartsToFinishOf(games, pid) {
  let darts = 0, legs = 0;
  for (const g of games) { const f = finishLegs(g, pid); if (f) { darts += f.darts; legs += f.legs; } }
  return legs ? darts / legs : null;
}

/** Tout ce qu'on lit pour un joueur : valeurs par clé, résumé, courbe. */
function measure(games, ckGames, pid, start, friend = false) {
  const x = x01Indicators(x01Sources('p', { games }, pid), pid);
  const st = playerStats(games, pid);
  const ck = cricketPlayerStats(ckGames, pid);
  const ci = cricketIndicators(cricketSources('p', { ckGames }, pid), pid);
  const mixed = [...games, ...ckGames];
  const played = st.played + ck.played;
  const precise = Number.isFinite(Number(start)) && start !== 'tous';
  const values = {
    average: st.average, first9: st.first9,
    tonsPerGame: x.played ? x.tons / x.played : null,
    checkoutRate: st.checkoutRate, dartsToFinish: precise ? dartsToFinishOf(games, pid) : null, bestFinish: x.bestFinish ? x.bestFinish.value : null,
    tripleRate: st.tripleRate, doubleHitRate: st.doubleHitRate, offRate: x.offRate,
    bustsPerGame: x.bustsPerGame, bustAvgLoss: bustAvgLoss(games, pid),
    bestVisit: x.bestVisit ? x.bestVisit.value : null, bestAverage: x.bestAverage ? x.bestAverage.value : null, shortestLeg: x.shortestLeg ? x.shortestLeg.value : null,
    winRate: winRate(mixed, pid), played: played || null,
    mpr: ci.mpr, ckWinRate: ck.finished ? ck.won / ck.finished : null, ckBestVisit: ci.bestVisit ? ci.bestVisit.value : null,
  };
  const sessions = groupSessions(games, pid);
  return { values, summary: { played, x01Played: st.played, ckPlayed: ck.played }, curve: sessionAverages(sessions, pid, { friend }) };
}

/** Une ligne : gagnant selon le sens ; égalité et écart décidés sur les valeurs ARRONDIES comme à l'affichage. */
export function makeRow(def, va, vb) {
  const a = num(va), b = num(vb);
  let gap = null, winner = null;
  if (a !== null && b !== null) {
    const k = SCALE[def.fmt];
    const ra = Math.round(a * k), rb = Math.round(b * k);
    gap = Math.abs(ra - rb) / k;
    if (def.dir !== 0 && ra !== rb) winner = (ra - rb) * def.dir > 0 ? 'a' : 'b';
  }
  return { key: def.key, label: def.label, a, b, dir: def.dir, fmt: def.fmt, winner, gap };
}

/**
 * Duel direct : parties X01 terminées / abandonnées où a et b jouaient, sur l'intersection de leurs parties filtrées par départ
 * (chacun a son propre départ sous handicap). Départ « cricket » : null. Sert aussi à la feuille de choix (même base).
 */
export function duelOf(games, a, b, start = 'tous') {
  if (start === 'cricket') return null;
  const ids = new Set(applyFilters(games, [], { start }, b).games.map(g => g.id));
  const common = applyFilters(games, [], { start }, a).games.filter(g => ids.has(g.id));
  const f = faceToFace(common, a, b);
  return f.games.length || f.abandoned.length ? f : null;
}

/** Compare deux joueurs (voir l'en-tête du fichier). */
export function comparePlayers({ games = [], ckGames = [], a, b, together = false, start = 'tous', friendA = false, friendB = false }) {
  const both = g => g.config.players.includes(a) && g.config.players.includes(b);
  const gs = together ? games.filter(both) : games;
  const cs = together ? ckGames.filter(both) : ckGames;
  const mine = pid => {
    const f = applyFilters(gs, cs, { start }, pid);
    return measure(f.games, f.ckGames, pid, start, pid === a ? friendA : friendB);
  };
  const ma = mine(a), mb = mine(b);
  const hasCricket = ma.summary.ckPlayed > 0 || mb.summary.ckPlayed > 0;
  const cricketOnly = start === 'cricket';
  const precise = Number.isFinite(Number(start)) && start !== 'tous';

  const families = [];
  for (const fam of COMPARE_FAMILIES) {
    if (cricketOnly && fam.key !== 'results' && fam.key !== 'cricket') continue;
    if (fam.key === 'cricket' && !hasCricket) continue;
    const rows = [];
    for (const def of fam.rows) {
      if (def.onlyStart && !precise) continue;
      const row = makeRow(def, ma.values[def.key], mb.values[def.key]);
      if (row.a === null && row.b === null) continue;
      rows.push(row);
    }
    if (!rows.length) continue;
    families.push({ key: fam.key, title: fam.title, rows, score: [rows.filter(r => r.winner === 'a').length, rows.filter(r => r.winner === 'b').length] });
  }
  const score = families.reduce((s, f) => [s[0] + f.score[0], s[1] + f.score[1]], [0, 0]);

  const duel = duelOf(games, a, b, start);

  return {
    a: ma.summary, b: mb.summary, families, score, decided: score[0] + score[1], duel,
    curve: { a: ma.curve, b: mb.curve },
  };
}

// Format de nombre de l'appli (virgule décimale), réécrit ici car src/ui/dom.js dépend de l'interface.
const nf1 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf0 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });

/** Initiale d'un nom, en majuscule (« M »). */
const initialOf = name => (String(name || '?').trim()[0] || '?').toLocaleUpperCase('fr-FR');

/**
 * Texte de l'écart sous une ligne : « M. +6,1 » (décimal), « G. +9 % » (pourcentage), « R. +12 » (entier), « G. −0,8 » quand moins = mieux (signe −) ;
 * « » s'il n'y a pas de gagnant. Si les deux noms commencent par la même lettre, trois lettres du nom du gagnant.
 */
export function gapText(row, nameA, nameB) {
  if (!row || !row.winner || row.gap === null || row.gap === undefined) return '';
  const name = row.winner === 'a' ? nameA : nameB;
  const other = row.winner === 'a' ? nameB : nameA;
  const who = initialOf(name) === initialOf(other) ? String(name).trim().slice(0, 3) : `${initialOf(name)}.`;
  const g = row.fmt === 'cm' ? `${nf1.format(row.gap)} cm` : row.fmt === 'dec1' ? nf1.format(row.gap) : row.fmt === 'pct' ? `${nf0.format(row.gap * 100)} %` : nf0.format(row.gap);
  return `${who} ${row.dir < 0 ? '−' : '+'}${g}`;
}

// ------------------------------------------------------------------ entraînement comparé (0.32.0)
// compareTraining({ trainings, a, b, filters, now }) : même forme que comparePlayers (families, score, decided), plus
//   a / b = { sessions (séances = jours d'entraînement, dayGroups), exercises, solo }, curve = { kind ('prec' | 'avg' | null), a, b }.
// Seule la période des filtres compte (exercice, jeu, départ, source : neutres). Séances mises de côté exclues (countedTrainings).
// Les exercices ne se comparent que sur ceux faits par les DEUX joueurs. Précision et groupement : mm → cm.

const WEEK = 7 * 86400e3;
const COMPARE_TRAINING = Object.freeze({
  exercise: [
    { key: 'precision', dir: -1, fmt: 'cm' }, { key: 'hitRate', dir: 1, fmt: 'pct' }, { key: 'spread', dir: -1, fmt: 'cm' },
  ].map(r => Object.freeze({ ...r, label: label(r.key) })),
  x01: [
    { key: 'average', dir: 1, fmt: 'dec1' }, { key: 'first9', dir: 1, fmt: 'dec1' }, { key: 'checkoutRate', dir: 1, fmt: 'pct' },
    { key: 'dartsToFinish', dir: -1, fmt: 'dec1' }, { key: 'bestVisit', dir: 1, fmt: 'int' }, { key: 'bustsPerGame', dir: -1, fmt: 'dec1' },
  ].map(r => Object.freeze({ ...r, label: label(r.key) })),
  cricket: [{ key: 'mpr', dir: 1, fmt: 'dec1' }, { key: 'ckBestVisit', dir: 1, fmt: 'int' }].map(r => Object.freeze({ ...r, label: label(r.key) })),
  rhythm: [{ key: 'sessionsPerWeek', dir: 1, fmt: 'dec1' }].map(r => Object.freeze({ ...r, label: label(r.key) })),
});
/** Au plus ce nombre de familles « un exercice » (les plus pratiqués à deux). */
export const MAX_EXERCISE_FAMILIES = 6;

/** Toutes les séances comptées du joueur (exercices et parties solo), avec au moins une fléchette, dans la période. */
function trainingsOf(trainings, pid, f, now) {
  const mine = countedTrainings(trainings).filter(r => r.player === pid && Array.isArray(r.darts) && r.darts.length > 0);
  return filterPeriod(mine, f.period, now).sort((x, y) => x.startedAt - y.startedAt);
}

/**
 * Séances par semaine : séances (jours, dayGroups) ÷ semaines de la période. 7 jours : 1 semaine ; 30 jours : 30 ÷ 7 ; plage : sa durée ;
 * « tout » : de la première séance du joueur (toute période) à maintenant. Toujours au moins 1 semaine ; null sans séance.
 */
export function sessionsPerWeek(trainings, pid, filters, now = Date.now()) {
  const n = dayGroups(trainingsOf(trainings, pid, trainFilters(filters), now)).length;
  if (!n) return null;
  return n / weeksOf(trainings, pid, filters, now);
}

/** Durée retenue en semaines (au moins 1) : 7 j = 1 ; 30 j ; plage ; « tout » = de la première séance du joueur à maintenant. */
export function weeksOf(trainings, pid, filters, now = Date.now()) {
  const f = trainFilters(filters);
  let span;
  if (f.period === '7j') span = WEEK;
  else if (f.period === '30j') span = 30 * 86400e3;
  else if (typeof f.period === 'object') span = f.period.to - f.period.from;
  else { const all = trainingsOf(trainings, pid, { ...f, period: 'tout' }, now); span = all.length ? now - all[0].startedAt : 0; }
  return Math.max(1, span / WEEK);
}

/** Nombre de séances (jours) du joueur sur la période : sert aux cases joueur et à la feuille de choix. */
export function trainingSessionCount(trainings, pid, filters, now = Date.now()) {
  return dayGroups(trainingsOf(trainings, pid, trainFilters(filters), now)).length;
}

const cm = v => (v === null || v === undefined ? null : v / 10);

/** Compare deux joueurs à l'entraînement (voir le bloc ci-dessus). */
export function compareTraining({ trainings = [], a, b, filters = {}, now = Date.now() }) {
  const f = { ...trainFilters(filters), exercise: 'tous', set: 'tous' };
  const read = pid => {
    const ex = exerciseSessions(trainings, pid, f, { now });
    const x01 = soloPool(trainings, pid, f, { kind: 'x01', now });
    const ck = soloPool(trainings, pid, f, { kind: 'cricket', now });
    return { pid, ex, x01, ck, sessions: dayGroups(trainingsOf(trainings, pid, f, now)).length };
  };
  const ra = read(a), rb = read(b);
  const mk = (defs, va, vb) => defs.map(d => makeRow(d, va[d.key], vb[d.key])).filter(r => r.a !== null || r.b !== null);
  const aimValues = x => ({ precision: cm(x.prec), hitRate: x.rate, spread: cm(x.spread) });
  const families = [];
  const push = (key, title, rows, detail = false) => {
    if (!rows.length) return;
    families.push({ key, title, rows, ...(detail ? { detail: true } : {}), score: [rows.filter(r => r.winner === 'a').length, rows.filter(r => r.winner === 'b').length] });
  };

  // Exercices faits par les deux, du plus pratiqué à deux au moins pratiqué.
  const count = (r, k) => r.ex.filter(s => s.exercise === k).length;
  const common = EXERCISE_KEYS.filter(k => count(ra, k) && count(rb, k)).sort((p, q) => (count(ra, q) + count(rb, q)) - (count(ra, p) + count(rb, p)));
  const only = (r, keys) => r.ex.filter(s => keys.includes(s.exercise));
  // Un seul exercice commun : pas d'agrégat (il répéterait la famille de l'exercice et doublerait le score).
  // Plusieurs : l'agrégat compte dans le verdict, les familles par exercice sont du détail (`detail: true`, hors score).
  if (common.length > 1) push('exercises', 'EXERCICES', mk(COMPARE_TRAINING.exercise, aimValues(aimOf(only(ra, common))), aimValues(aimOf(only(rb, common)))));
  for (const k of common.slice(0, MAX_EXERCISE_FAMILIES)) {
    push(`ex-${k}`, String((EXERCISES[k] || EXERCISES.libre).name).toUpperCase(), mk(COMPARE_TRAINING.exercise, aimValues(aimOf(only(ra, [k]))), aimValues(aimOf(only(rb, [k])))), common.length > 1);
  }

  // X01 solo : « fléchettes pour finir » seulement si toutes leurs parties ont le même départ.
  const starts = new Set([...ra.x01, ...rb.x01].map(r => asGame(r)).filter(Boolean).map(g => g.config.startScore));
  const toFinish = r => { let d = 0, l = 0; for (const s of r.x01) { const g = asGame(s); const x = g && finishLegs(g, r.pid); if (x) { d += x.darts; l += x.legs; } } return l ? d / l : null; };
  const xv = r => { const i = indicatorsOf(r.x01, 'x01', r.pid); return { average: i.average, first9: i.first9, checkoutRate: i.checkoutRate, bestVisit: i.bestVisit ? i.bestVisit.value : null, bustsPerGame: i.bustsPerGame, dartsToFinish: starts.size === 1 ? toFinish(r) : null }; };
  if (ra.x01.length || rb.x01.length) push('x01', 'X01 SOLO', mk(COMPARE_TRAINING.x01, xv(ra), xv(rb)));
  const cv = r => { const i = indicatorsOf(r.ck, 'cricket', r.pid); return { mpr: i.mpr, ckBestVisit: i.bestVisit ? i.bestVisit.value : null }; };
  if (ra.ck.length || rb.ck.length) push('cricket', 'CRICKET SOLO', mk(COMPARE_TRAINING.cricket, cv(ra), cv(rb)));
  // Régularité : pas montrée quand la durée retenue est exactement une semaine (elle répéterait le nombre de séances).
  if (weeksOf(trainings, a, f, now) !== 1 || weeksOf(trainings, b, f, now) !== 1) {
    push('rhythm', 'RÉGULARITÉ', mk(COMPARE_TRAINING.rhythm,
      { sessionsPerWeek: sessionsPerWeek(trainings, a, f, now) }, { sessionsPerWeek: sessionsPerWeek(trainings, b, f, now) }));
  }

  const score = families.filter(x => !x.detail).reduce((s, x) => [s[0] + x.score[0], s[1] + x.score[1]], [0, 0]);

  // Courbe : précision par séance (exercices) si les deux en ont, sinon la moyenne des parties X01 solo.
  const withHref = pts => pts.map(p => ({ at: p.at, v: p.v, href: `#/entrainement/seance/${p.id}` }));
  const pa = dayCurve(only(ra, common), 'prec').map(p => ({ ...p, v: p.v / 10 })), pb = dayCurve(only(rb, common), 'prec').map(p => ({ ...p, v: p.v / 10 }));
  let curve;
  if (pa.length && pb.length) curve = { kind: 'prec', a: withHref(pa), b: withHref(pb) };
  else {
    const xa = soloCurve(ra.x01, 'x01', a), xb = soloCurve(rb.x01, 'x01', b);
    curve = xa.length && xb.length ? { kind: 'avg', a: withHref(xa), b: withHref(xb) } : { kind: null, a: [], b: [] };
  }
  const summary = r => ({ sessions: r.sessions, exercises: r.ex.length, solo: r.x01.length + r.ck.length });
  return { space: 'e', a: summary(ra), b: summary(rb), x01Start: starts.size === 1 ? [...starts][0] : null, families, score, decided: score[0] + score[1], curve };
}

// ------------------------------------------------------------------ carte de chaleur et armurerie (0.33.0)
/** Carte des segments vide : { 1…20: [simples, doubles, triples], 25: [25, 50, 0], miss, total } (même forme que playerStats().segments). */
export function emptySegments() {
  const s = { total: 0, miss: 0 };
  for (let i = 1; i <= 20; i++) s[i] = [0, 0, 0];
  s[25] = [0, 0, 0];
  return s;
}
/** Carte des segments d'une liste de fléchettes { segment, multiplier }. */
export function segmentsOf(darts) {
  const s = emptySegments();
  for (const d of darts || []) {
    if (!d || !Number.isInteger(d.segment) || !Number.isInteger(d.multiplier)) continue;
    s.total += 1;
    if (d.segment === 0) s.miss += 1;
    else if (s[d.segment] && d.multiplier >= 1 && d.multiplier <= 3) s[d.segment][d.multiplier - 1] += 1;
  }
  return s;
}
/** Parties : cartes des segments de a et de b sur les mêmes parties X01 filtrées que comparePlayers. */
export function partyHeat({ games = [], ckGames = [], a, b, together = false, start = 'tous' }) {
  const both = g => g.config.players.includes(a) && g.config.players.includes(b);
  const gs = together ? games.filter(both) : games;
  const cs = together ? ckGames.filter(both) : ckGames;
  const mine = pid => playerStats(applyFilters(gs, cs, { start }, pid).games, pid).segments;
  return { a: mine(a), b: mine(b) };
}
/** Entraînement : cartes des segments des fléchettes des séances comptées (exercices et parties solo) de la période. */
export function trainingHeat({ trainings = [], a, b, filters = {}, now = Date.now() }) {
  const f = trainFilters(filters);
  const mine = pid => segmentsOf(trainingsOf(trainings, pid, f, now).flatMap(r => r.darts));
  return { a: mine(a), b: mine(b) };
}
/** Touches d'un secteur (simples + doubles + triples) ; 25 = le bull (25 et 50). */
export const sectorHits = (seg, k) => (k === 25 ? seg[25][0] + seg[25][1] : seg[k].reduce((n, x) => n + x, 0));
/** Tableau miroir : les `n` secteurs les plus touchés à eux deux (égalité : le plus petit numéro), puis le bull. [{ sector, a, b }] */
export function heatRows(sa, sb, n = 8) {
  const secs = Array.from({ length: 20 }, (_, i) => i + 1)
    .map(k => ({ sector: k, a: sectorHits(sa, k), b: sectorHits(sb, k) }))
    .filter(r => r.a + r.b > 0)
    .sort((x, y) => (y.a + y.b) - (x.a + x.b) || x.sector - y.sector)
    .slice(0, n);
  return [...secs, { sector: 25, a: sectorHits(sa, 25), b: sectorHits(sb, 25) }];
}
/** Jeu par défaut d'un joueur : celui avec le plus de séances, à égalité (ou sans séance) le plus récent (createdAt) ; null sans jeu. */
export function defaultSetId(sets, trainings, pid) {
  const list = (sets || []).filter(x => x && x.id);
  if (!list.length) return null;
  const n = new Map(list.map(x => [x.id, countSessions(trainings, pid, x.id)]));
  return [...list].sort((x, y) => n.get(y.id) - n.get(x.id) || (y.createdAt || 0) - (x.createdAt || 0))[0].id;
}
