// Strela — calculs de Stats › Parties (refonte des stats, lot C1b). JS pur, sans DOM ni base.
//   groupSessions(games, pid)   séances d'un joueur : une soirée (même identifiant) ou, hors soirée, les parties d'un même jour
//   gameRow(g, pid, n)          ligne d'une partie : vainqueur, moyenne / 3 fl., meilleure volée, fléchettes du joueur
//   sessionWinner(rows)         vainqueur d'une séance : le plus de victoires (ex æquo : tous)
//   keyFigures({ games, ckGames, habitGames, habitCkGames, pid, start })   les 6 chiffres clés (X01, ou Cricket au filtre Cricket),
//                               chacun avec la valeur de la dernière séance comparée à l'habitude
//   sessionAverages(sessions, pid, { cricket, friend })   points de la courbe : moyenne / 3 fl. (ou MPR) de chaque séance
import { playerStats, gameWinner, isShell } from './stats.js';
import { computeCricket, cricketPlayerStats, isCricket } from './cricket.js';
import { habit, previousGames, compare } from './habit.js';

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
 * `soireeOf` (facultatif) : Map identifiant d'une partie de Cricket → identifiant de sa soirée (soiree.js › cricketSoireeMap), pour
 * que la séance annonce les mêmes parties que le tableau de bord de la soirée et l'Historique.
 */
export function groupSessions(games, pid, soireeOf = null) {
  const mine = games.filter(g => g.config && Array.isArray(g.config.players) && g.config.players.includes(pid) && !isShell(g)).sort((a, b) => a.startedAt - b.startedAt);
  const by = new Map();
  for (const g of mine) {
    const sid = g.soiree || (soireeOf && soireeOf.get(g.id)) || null;
    const key = sid ? `s:${sid}` : `d:${eveningDay(g.startedAt)}`;
    let s = by.get(key);
    if (!s) { s = { key, soiree: sid, at: g.startedAt, end: g.startedAt, day: eveningDay(g.startedAt), games: [] }; by.set(key, s); }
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

/** Adresse d'une partie (X01 ou Cricket). */
export const gameHref = g => (isCricket(g) ? `#/cricket/partie/${g.id}` : `#/partie/${g.id}`);

/**
 * Points de la courbe, de la plus ancienne séance à la plus récente : moyenne / 3 fl. des parties X01 de chaque séance, ou
 * (`cricket`) MPR de ses parties de Cricket ; les séances sans partie du bon jeu sont sautées. `href` : une soirée ouvre la
 * soirée (sauf pour un ami, dont la soirée n'est pas chez moi : la première partie), sinon la première partie de la séance.
 */
export function sessionAverages(sessions, pid, { cricket = false, friend = false } = {}) {
  const out = [];
  for (const s of [...sessions].sort((a, b) => a.at - b.at)) {
    const list = s.games.filter(g => isCricket(g) === cricket);
    if (!list.length) continue;
    const v = cricket ? cricketPlayerStats(list, pid).mpr : playerStats(list, pid).average;
    if (v === null || v === undefined) continue;
    out.push({ key: s.key, soiree: s.soiree, at: s.at, avg: v, firstId: list[0].id, href: s.soiree && !friend ? `#/soiree/${s.soiree}` : gameHref(list[0]) });
  }
  return out;
}

// ------------------------------------------------------------------ chiffres clés
const isX01 = g => !isCricket(g);
const xs = (list, pid) => playerStats(list.filter(isX01), pid);
const cs = (list, pid) => cricketPlayerStats(list.filter(isCricket), pid);
/** Taux de victoire sur les parties terminées de la liste (X01 et Cricket ensemble si elle les mêle). */
export const winRate = (list, pid) => { const a = xs(list, pid), b = cs(list, pid); const n = a.finished + b.finished; return n ? (a.won + b.won) / n : null; };
const tally = (list, pid) => { const a = xs(list, pid), b = cs(list, pid); return { won: a.won + b.won, finished: a.finished + b.finished, abandoned: a.abandoned + b.abandoned }; };

// k : clé de fiche (infos.js) ; term : clé du glossaire ; fmt / dfmt : format de la valeur et de l'habitude (avg, mpr, pct, int) ;
// unit : l'habitude est la moyenne par partie ('game') ou par séance ('session', pour les totaux et les meilleures valeurs) ;
// dir : 1 plus haut = mieux, 0 ni l'un ni l'autre (pas de flèche) ; eps : écart minimal « égal » ; val(liste de parties, joueur) → nombre ou null.
const X01_FIGURES = [
  { k: 'average', term: 'average', fmt: 'avg', dfmt: 'avg', unit: 'game', dir: 1, eps: 0.05, val: (l, p) => xs(l, p).average },
  { k: 'won', term: 'won', fmt: 'pct', dfmt: 'pct', unit: 'game', dir: 1, eps: 0.005, val: winRate, mixed: true },
  { k: 'bestVisit', term: 'bestVisit', fmt: 'int', dfmt: 'avg', unit: 'session', dir: 1, eps: 0.05, val: (l, p) => { const s = xs(l, p); return s.darts ? s.bestVisit : null; } },
  { k: 'checkout', term: 'checkoutRate', fmt: 'pct', dfmt: 'pct', unit: 'game', dir: 1, eps: 0.005, val: (l, p) => xs(l, p).checkoutRate },
  { k: 'doubles', term: 'doubleHitRate', fmt: 'pct', dfmt: 'pct', unit: 'game', dir: 1, eps: 0.005, val: (l, p) => xs(l, p).doubleHitRate },
  { k: 'triples', term: 'tripleRate', fmt: 'pct', dfmt: 'pct', unit: 'game', dir: 1, eps: 0.005, val: (l, p) => xs(l, p).tripleRate },
];
const CRICKET_FIGURES = [
  { k: 'mpr', term: 'mpr', fmt: 'mpr', dfmt: 'mpr', unit: 'game', dir: 1, eps: 0.05, val: (l, p) => cs(l, p).mpr },
  { k: 'ckWon', term: 'won', fmt: 'pct', dfmt: 'pct', unit: 'game', dir: 1, eps: 0.005, val: winRate, mixed: true },
  { k: 'ckMarks', term: 'marks', fmt: 'int', dfmt: 'avg', unit: 'session', dir: 1, eps: 0.05, val: (l, p) => { const c = cs(l, p); return c.played ? c.marks : null; } },
  { k: 'ckDarts', term: 'darts', fmt: 'int', dfmt: 'avg', unit: 'session', dir: 0, eps: 0, val: (l, p) => { const c = cs(l, p); return c.played ? c.darts : null; } },
  { k: 'ckPlayed', term: 'played', fmt: 'int', dfmt: 'avg', unit: 'session', dir: 0, eps: 0, val: (l, p) => { const c = cs(l, p); return c.played || null; } },
  { k: 'ckBest', term: 'ckBestVisit', fmt: 'int', dfmt: 'avg', unit: 'session', dir: 1, eps: 0.05, val: (l, p) => { const c = cs(l, p); return c.darts ? c.best : null; } },
];

/**
 * Chiffres clés d'un joueur. `games` / `ckGames` : ses parties X01 / Cricket filtrées (période, départ, source) ; `habitGames` /
 * `habitCkGames` : les mêmes filtres de départ et de source, SANS filtre de période. `start` : filtre de départ ('tous', 301…,
 * 'cricket') : au filtre Cricket les six tuiles sont celles du Cricket ; sinon celles du X01, la tuile Victoires comptant
 * aussi le Cricket quand le départ est « tous ».
 * Chaque chiffre : { k, term, fmt, dfmt, dir, value (la période), last (dernière séance), habit, delta, sense, tally? }.
 * La flèche compare la DERNIÈRE SÉANCE à l'habitude (séances ou parties précédentes, hors celle-ci), jamais la valeur de la
 * période : sur une longue période, une « meilleure volée » dépasserait toujours la moyenne des meilleures volées.
 */
export function keyFigures({ games = [], ckGames = [], habitGames = [], habitCkGames = [], pid, start = 'tous', soireeOf = null }) {
  const cricket = start === 'cricket';
  return (cricket ? CRICKET_FIGURES : X01_FIGURES).map(def => {
    const mix = !!def.mixed && !cricket && start === 'tous';
    const pick = (x, c) => (cricket ? c : mix ? [...x, ...c] : x);
    const now = pick(games, ckGames), past = pick(habitGames, habitCkGames);
    const last = groupSessions(now, pid, soireeOf)[0] || null;
    const value = def.val(now, pid);
    const lastValue = last ? def.val(last.games, pid) : null;
    const before = last ? previousGames(past, pid, { exclude: last.games.map(g => g.id), before: last.at }) : [];
    const units = def.unit === 'session' ? groupSessions(before, pid, soireeOf).map(s => s.games) : before.map(g => [g]);
    const c = compare(lastValue, habit(units.map(u => def.val(u, pid))), 1, def.eps);
    return { k: def.k, term: def.term, fmt: def.fmt, dfmt: def.dfmt, dir: def.dir, value, last: lastValue, habit: c.habit, delta: c.delta, sense: def.dir ? c.sense : null, tally: def.mixed ? tally(now, pid) : null };
  });
}
