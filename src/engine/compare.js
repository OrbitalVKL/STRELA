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

// Valeur arrondie comme à l'affichage, en entier (pourcentage : points entiers ; décimal : dixièmes) ; l'échelle donne l'unité de l'entier.
const SCALE = { dec1: 10, pct: 100, int: 1 };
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
 * Texte de l'écart sous une ligne : « M. +6,1 » (décimal), « G. +9 pts » (pourcentage, en points), « R. +12 » (entier) ;
 * « » s'il n'y a pas de gagnant. Si les deux noms commencent par la même lettre, trois lettres du nom du gagnant.
 */
export function gapText(row, nameA, nameB) {
  if (!row || !row.winner || row.gap === null || row.gap === undefined) return '';
  const name = row.winner === 'a' ? nameA : nameB;
  const other = row.winner === 'a' ? nameB : nameA;
  const who = initialOf(name) === initialOf(other) ? String(name).trim().slice(0, 3) : `${initialOf(name)}.`;
  const g = row.fmt === 'dec1' ? nf1.format(row.gap) : row.fmt === 'pct' ? `${nf0.format(row.gap * 100)} ${Math.round(row.gap * 100) === 1 ? 'pt' : 'pts'}` : nf0.format(row.gap);
  return `${who} +${g}`;
}
