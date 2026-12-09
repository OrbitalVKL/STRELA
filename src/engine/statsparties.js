// Strela — calculs de Stats › Parties (refonte des stats, lot C1b). JS pur, sans DOM ni base.
//   groupSessions(games, pid)   séances d'un joueur : une soirée (même identifiant) ou, hors soirée, les parties d'un même jour
//   gameRow(g, pid, n)          ligne d'une partie : vainqueur, moyenne / 3 fl., meilleure volée, fléchettes du joueur
//   sessionWinner(rows)         vainqueur d'une séance : le plus de victoires (ex æquo : tous)
//   keyFigures(games, habitGames, pid, exclude)   les 6 chiffres clés, chacun avec son habitude et sa comparaison
//   sessionAverages(sessions, pid)                points de la courbe : moyenne / 3 fl. de chaque séance
import { playerStats, gameWinner } from './stats.js';
import { computeCricket, cricketPlayerStats, isCricket } from './cricket.js';
import { habitOf, compare } from './habit.js';

// Jour « de soirée » : une partie lancée avant 6 h du matin compte pour la veille (même règle que l'historique).
const eveningDay = ms => { const d = new Date(ms - 6 * 3600000); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
export const sessionDayKey = eveningDay;

/** Gagnant d'une partie (identifiant) : null si abandonnée, pas finie ou illisible. */
export function winnerOf(g) {
  try {
    if (isCricket(g)) { const s = computeCricket(g.config, g.darts); return !g.abandoned && s.status === 'finished' ? g.config.players[s.winner] : null; }
    return gameWinner(g);
  } catch (e) { return null; }
}

/**
 * Séances du joueur, de la plus récente à la plus ancienne : { key, soiree (identifiant ou null), at (début), end (fin),
 * day (jour de soirée), games (de la plus ancienne à la plus récente) }.
 */
export function groupSessions(games, pid) {
  const mine = games.filter(g => g.config && Array.isArray(g.config.players) && g.config.players.includes(pid)).sort((a, b) => a.startedAt - b.startedAt);
  const by = new Map();
  for (const g of mine) {
    const key = g.soiree ? `s:${g.soiree}` : `d:${eveningDay(g.startedAt)}`;
    let s = by.get(key);
    if (!s) { s = { key, soiree: g.soiree || null, at: g.startedAt, end: g.startedAt, day: eveningDay(g.startedAt), games: [] }; by.set(key, s); }
    s.games.push(g);
    s.end = Math.max(s.end, Number.isFinite(g.endedAt) ? g.endedAt : g.startedAt);
  }
  return [...by.values()].sort((a, b) => b.at - a.at);
}

/** Ligne d'une partie pour le joueur `pid` (n : rang dans la séance, à partir de 1). */
export function gameRow(g, pid, n) {
  const cricket = isCricket(g);
  const winner = winnerOf(g);
  const row = { id: g.id, n, cricket, winner, abandoned: !!g.abandoned, avg: null, best: null, darts: null, href: cricket ? `#/cricket/partie/${g.id}` : `#/partie/${g.id}` };
  if (cricket) {
    const c = cricketPlayerStats([g], pid);
    row.avg = c.mpr; row.best = c.darts ? c.best : null; row.darts = c.darts || null;
  } else {
    const s = playerStats([g], pid);
    row.avg = s.average; row.best = s.darts ? s.bestVisit : null; row.darts = s.darts || null;
  }
  return row;
}

/** Vainqueur d'une séance : { ids, wins, tie } (le plus de victoires) ; null si aucune partie gagnée. */
export function sessionWinner(rows) {
  const wins = new Map();
  for (const r of rows) if (r.winner) wins.set(r.winner, (wins.get(r.winner) || 0) + 1);
  if (!wins.size) return null;
  const top = Math.max(...wins.values());
  const ids = [...wins.keys()].filter(id => wins.get(id) === top);
  return { ids, wins: top, tie: ids.length > 1 };
}

/** Points de la courbe : moyenne / 3 fl. des parties X01 de chaque séance (celles sans X01 sont sautées), de la plus ancienne. */
export function sessionAverages(sessions, pid) {
  const out = [];
  for (const s of [...sessions].sort((a, b) => a.at - b.at)) {
    const x01 = s.games.filter(g => !isCricket(g));
    if (!x01.length) continue;
    const avg = playerStats(x01, pid).average;
    if (avg === null || avg === undefined) continue;
    out.push({ key: s.key, soiree: s.soiree, at: s.at, avg, firstId: x01[0].id });
  }
  return out;
}

// Les six chiffres clés : clé de fiche (infos.js), clé du glossaire, valeur d'une partie (pour l'habitude), sens, écart minimal « égal ».
const FIGURES = [
  { k: 'average', term: 'average', kind: 'dec', eps: 0.05, value: s => s.average, game: s => s.average },
  { k: 'won', term: 'won', kind: 'pts', eps: 0.005, value: s => (s.finished ? s.won / s.finished : null), game: s => (s.finished ? s.won / s.finished : null) },
  { k: 'bestVisit', term: 'bestVisit', kind: 'int', eps: 0, value: s => (s.darts ? s.bestVisit : null), game: s => (s.darts ? s.bestVisit : null) },
  { k: 'checkout', term: 'checkoutRate', kind: 'pts', eps: 0.005, value: s => s.checkoutRate, game: s => s.checkoutRate },
  { k: 'doubles', term: 'doubleHitRate', kind: 'pts', eps: 0.005, value: s => s.doubleHitRate, game: s => s.doubleHitRate },
  { k: 'triples', term: 'tripleRate', kind: 'pts', eps: 0.005, value: s => s.tripleRate, game: s => s.tripleRate },
];

/**
 * Chiffres clés d'un joueur : `games` = ses parties X01 filtrées (période, départ, source) ; `habitGames` = ses parties X01
 * sans filtre de période ; `exclude` = identifiants de la séance affichée (hors habitude : « hors soirée en cours »).
 * Chacun : { k, term, kind, value, habit, delta, sense, stats } ; `stats` = playerStats du joueur sur `games`.
 */
export function keyFigures(games, habitGames, pid, exclude = []) {
  const st = playerStats(games, pid);
  return FIGURES.map(f => {
    const value = f.value(st);
    const habit = habitOf('game', habitGames, pid, { metric: (s => f.game(s)), exclude });
    const c = compare(value, habit, 1, f.eps);
    return { k: f.k, term: f.term, kind: f.kind, value, habit: c.habit, delta: c.delta, sense: c.sense, stats: st };
  });
}
