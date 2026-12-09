// Strela — tableau de bord d'une soirée (lot 7.8, maquette) : ce que montre l'écran et la feuille à imprimer.
// JS pur, sans affichage. Pire volée : sans les bust ni les volées de finition (comme les Stats).
import { playerStats, gameState, gameWinner, playerSummary, isShell } from './stats.js';
import { x01Indicators, x01Sources, cricketIndicators, cricketSources } from './indicators.js';
import { computeCricket } from './cricket.js';
import { IDLE_MS } from './autoclose.js';
import { standings, lastPlaces, rankPlayers } from './ranking.js';
import { drinkTime, isPint, unitsOf, drinkTally, averageByDrinks, drinksText, litersText, addTally } from './alcohol.js';
import { gameDefis } from './defis.js';
import { label } from './glossary.js';

const pad2 = n => String(n).padStart(2, '0');
const hhmm = ms => { const d = new Date(ms); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
/** Lot 7.8 : fléchettes dans le 1 (simple, double, triple) d'un résultat de playerStats. */
export const onesOf = s => (s.segments && s.segments[1] ? s.segments[1].reduce((n, x) => n + x, 0) : 0);
const avg = v => (v === null || v === undefined ? '—' : (Math.round(v * 10) / 10).toFixed(1).replace('.', ','));

const endOf = g => (Number.isFinite(g.endedAt) && g.endedAt ? g.endedAt : g.startedAt);

/**
 * Parties de Cricket d'une soirée (0.28.0). Elles n'ont pas d'identifiant de soirée (aucune migration) : on les rattache par le
 * temps. `games` = parties X01 de la soirée, `ckAll` = parties de Cricket connues (les siennes, sans celles des amis),
 * `otherStarts` = débuts des autres soirées, `prevEnd` = fin de la soirée précédente (rien avant).
 * Une partie de Cricket est de la soirée si au moins un joueur de la soirée y a joué, si elle a au moins une fléchette (une
 * coquille ne compte pas, ni dans le rattachement ni dans la fenêtre de six heures) et si elle commence :
 * - après le début de la première partie X01, jusqu'à six heures d'inactivité après la dernière activité de la soirée et
 *   avant le début d'une autre soirée ;
 * - ou (0.28.1) avant la première partie X01, à moins de six heures d'inactivité d'elle et après la fin de la soirée précédente.
 * Limite : deux soirées dont les heures se mêlent peuvent se disputer une partie de Cricket (la plus ancienne la prend).
 * Pour savoir à quelle soirée va chaque partie sur tout le téléphone : cricketBySoiree / cricketSoireeMap (une seule règle,
 * partagée par le tableau de bord, Stats › Parties et l'Historique).
 */
export function soireeCricketGames(games, ckAll, otherStarts = [], prevEnd = -Infinity) {
  const gs = games.filter(g => !isShell(g));
  if (!gs.length) return [];
  const start = Math.min(...gs.map(g => g.startedAt));
  const players = new Set(gs.flatMap(g => g.config.players));
  const nextStart = Math.min(Infinity, ...otherStarts.filter(t => t > start));
  const cands = [...ckAll].filter(x => !x.owner && !isShell(x) && x.config.players.some(id => players.has(id))).sort((a, b) => a.startedAt - b.startedAt);
  let end = Math.max(...gs.map(g => g.endedAt || g.startedAt));
  const out = [];
  for (const g of cands) {
    if (g.startedAt < start || g.startedAt >= nextStart) continue;
    if (g.startedAt - end > IDLE_MS) break;
    out.push(g);
    end = Math.max(end, g.endedAt || g.startedAt);
  }
  // Avant la première partie X01 : en remontant, tant que l'inactivité reste sous six heures et après la soirée précédente.
  let cur = start;
  for (const g of cands.filter(x => x.startedAt < start && x.startedAt > prevEnd).reverse()) {
    if (cur - endOf(g) > IDLE_MS) break;
    out.unshift(g);
    cur = Math.min(cur, g.startedAt);
  }
  return out;
}

/**
 * Le rattachement du Cricket sur tout le téléphone : Map identifiant de soirée → ses parties de Cricket. `xGames` : les parties
 * X01 (celles des amis, `owner`, sont ignorées) ; les soirées sont prises dans l'ordre du temps, une partie de Cricket n'allant
 * jamais à deux soirées.
 */
export function cricketBySoiree(xGames, ckAll) {
  const bySid = new Map();
  for (const g of xGames) {
    if (!g.soiree || g.owner || isShell(g)) continue;
    if (!bySid.has(g.soiree)) bySid.set(g.soiree, []);
    bySid.get(g.soiree).push(g);
  }
  const order = [...bySid].map(([sid, gs]) => ({ sid, gs, start: Math.min(...gs.map(g => g.startedAt)) })).sort((a, b) => a.start - b.start);
  const out = new Map();
  const claimed = new Set();
  let prevEnd = -Infinity;
  for (const s of order) {
    const list = soireeCricketGames(s.gs, ckAll.filter(c => !claimed.has(c.id)), order.filter(o => o !== s).map(o => o.start), prevEnd);
    for (const c of list) claimed.add(c.id);
    out.set(s.sid, list);
    prevEnd = Math.max(prevEnd, ...s.gs.map(endOf), ...list.map(endOf));
  }
  return out;
}

/** Identifiant de soirée de chaque partie de Cricket rattachée : Map identifiant de partie → identifiant de soirée. */
export function cricketSoireeMap(xGames, ckAll) {
  const out = new Map();
  for (const [sid, list] of cricketBySoiree(xGames, ckAll)) for (const c of list) out.set(c.id, sid);
  return out;
}

/** Gagnant (identifiant) d'une partie de Cricket terminée, sinon null. */
export function cricketWinner(g) {
  if (g.abandoned) return null;
  try { const s = computeCricket(g.config, g.darts); return s.status === 'finished' ? g.config.players[s.winner] : null; } catch (e) { return null; }
}

/**
 * Ce que montre le tableau de bord d'une soirée : games = ses parties ; name(id) → pseudo.
 * { start, end, games, drinks, rows: [{ id, played, won, average, best, worst, tons, max, busts, tripleRate, drinks,
 *   ones, defisOk, defisKo, first9, ton40, checkoutRate, doubleHitRate, bestFinish, shortestLeg, darts, misses, bulls, triples, t20 (0.11.1) }],
 *   defiList: [{ game, gameId, at, index, id, key, ok, gage }], totals: { darts, max, tons, busts, defisOk, defis } (0.11.1),
 *   highlights: [{ key, label, id, value, detail }], list: [{ id, at, startScore, winner, players, abandoned }],
 *   (lot 7.8, rapport en 3 feuilles) timeline: [{ id, n, at, end, startScore, players, winner, last: [ids], avg: {id},
 *   abandoned }] dans l'ordre du soir ; drinkTimes: {id: [instants]} ; drinkList: {id: [{ t, pint }]} (0.8.2) ; versus: {a: {b: parties où a a fini devant b}} ;
 *   together: {a: {b: parties jouées ensemble}} ; sectors: {id: {1…20, bull}} (fléchettes) ; spread: {id: écart type des
 *   moyennes par partie, null sous 2 parties} ; trophies: [{ key, label, id, name, value, detail }] }
 * Les parties abandonnées ne comptent ni dans « qui bat qui » ni dans la tournée.
 * Lot B : `ckGames` (parties de Cricket de la soirée, facultatif) ; `ranking` = classement des deux jeux ensemble
 * (ranking.js › rankPlayers : victoires, taux, moyenne X01, MPR) ; l'affichage vient au lot C.
 */
export function soireeModel(games, name = id => id, ckGames = []) {
  // 0.28.1 : une partie sans fléchette (coquille) ne compte pas (nombre de parties, numéros) ; elle reste dans la liste.
  const gs = [...games].filter(g => !isShell(g)).sort((a, b) => a.startedAt - b.startedAt);
  const ck = [...ckGames].filter(g => !isShell(g)).sort((a, b) => a.startedAt - b.startedAt);
  const shells = [...games].filter(isShell);
  const ids = [...new Set([...gs, ...ck].flatMap(g => g.config.players))];
  // 0.28.0 : numéro de chaque partie dans l'ordre du soir, X01 et Cricket ensemble (« P2 » des défis, des trophées, du rapport).
  const chrono = [...gs, ...ck].sort((a, b) => a.startedAt - b.startedAt);
  const ckSet = new Set(ck);
  const numOf = g => chrono.indexOf(g) + 1;
  // 0.8.2 : verres comptés en verres de 25 cl (une pinte : 2) ; `tally` garde le détail (verres, pintes, litres).
  const drinksOf = id => gs.reduce((n, g) => n + unitsOf(g.drinks && g.drinks[id]), 0);
  const tallyOf = id => drinkTally(...gs.map(g => g.drinks && g.drinks[id]));
  // Lot 9 : défis de soirée réussis / ratés par joueur.
  const defis = Object.fromEntries(ids.map(id => [id, { ok: 0, ko: 0 }]));
  // 0.11.1 : la liste des défis de la soirée, dans l'ordre (partie, heure de la partie, joueur, défi, résultat, gage).
  const defiList = [];
  gs.forEach(g => {
    for (const d of gameDefis(g, gameState(g))) {
      const id = g.config.players[d.player];
      if (defis[id]) defis[id][d.ok ? 'ok' : 'ko'] += 1;
      defiList.push({ game: numOf(g), gameId: g.id, at: g.startedAt, index: d.index, id, key: d.key, ok: d.ok, gage: d.gage });
    }
  });
  // 0.28.0 : classement des deux jeux ensemble (victoires, taux, moyenne X01, MPR) ; il fixe l'ordre des rangées.
  const ranking = rankPlayers(gs, ck);
  const rankOf = Object.fromEntries(ranking.map(r => [r.id, r]));
  const rows = ids.map(id => {
    // Chiffres : les mêmes calculs que les Stats (indicators.js › x01Indicators, cricketIndicators), jamais un calcul à part.
    const ind = x01Indicators(x01Sources('p', { games: gs }, id), id);
    const cki = cricketIndicators(cricketSources('p', { ckGames: ck }, id), id);
    const s = playerStats(gs, id); // secteurs (cible, 1, triples 20) : pas un indicateur
    const rk = rankOf[id];
    return { id, name: name(id), played: rk ? rk.played : 0, won: rk ? rk.won : 0, finished: rk ? rk.finished : 0, abandoned: rk ? rk.abandoned : 0,
      x01Played: ind.played, x01Won: ind.won,
      average: ind.average, best: ind.bestVisit ? ind.bestVisit.value : 0, worst: ind.worstVisit ? ind.worstVisit.value : null,
      tons: ind.tons, max: ind.max, busts: ind.busts, tripleRate: ind.tripleRate, drinks: drinksOf(id), tally: tallyOf(id), defisOk: defis[id].ok, defisKo: defis[id].ko,
      ones: onesOf(s), // lot 7.8 : fléchettes dans le 1
      // 0.11.1 : chiffres en plus (tableau de bord et feuille D du rapport)
      bestAverage: ind.bestAverage ? ind.bestAverage.value : null, first9: ind.first9, ton40: ind.ton40, checkoutRate: ind.checkoutRate, doubleHitRate: ind.doubleHitRate,
      bestFinish: ind.bestFinish ? ind.bestFinish.value : null, shortestLeg: ind.shortestLeg ? ind.shortestLeg.value : null,
      darts: ind.darts, misses: ind.misses, bulls: ind.bulls, triples: s.triples,
      t20: s.segments[20][2],
      // 0.28.0 : le Cricket du joueur (mêmes calculs que Stats)
      ck: { played: cki.played, won: cki.won, mpr: cki.mpr, marks: cki.marks, darts: cki.darts, bestVisit: cki.bestVisit ? cki.bestVisit.value : null } };
  }).sort((a, b) => (rankOf[a.id] ? 0 : 1) - (rankOf[b.id] ? 0 : 1)
    || (rankOf[a.id] ? ranking.indexOf(rankOf[a.id]) - ranking.indexOf(rankOf[b.id]) : (b.average ?? -1) - (a.average ?? -1)));
  // Volées de la soirée (pour la meilleure et la pire, avec la partie et l'heure).
  const visits = [];
  for (const g of gs) {
    const st = gameState(g);
    for (const v of st.visits) visits.push({ g, v, id: g.config.players[v.player] });
  }
  const hl = [];
  const top = visits.reduce((a, x) => (!a || x.v.scored > a.v.scored ? x : a), null);
  if (top) hl.push({ key: 'best', label: label('bestVisit'), id: top.id, value: String(top.v.scored), detail: hhmm(top.g.startedAt) });
  const low = visits.filter(x => !x.v.bust && !x.v.finish && x.v.darts.length === 3).reduce((a, x) => (!a || x.v.scored < a.v.scored ? x : a), null);
  if (low) hl.push({ key: 'worst', label: label('worstVisit'), id: low.id, value: String(low.v.scored), detail: hhmm(low.g.startedAt) });
  const most = (key, label, fmt = String, min = 1) => {
    const r = rows.reduce((a, x) => (x[key] !== null && (!a || x[key] > a[key]) ? x : a), null);
    if (r && r[key] >= min) hl.push({ key, label, id: r.id, value: fmt(r[key]) });
  };
  const bestAvg = rows.reduce((a, x) => (x.bestAverage !== null && (!a || x.bestAverage > a.bestAverage) ? x : a), null);
  if (bestAvg) hl.push({ key: 'average', label: label('bestAverage'), id: bestAvg.id, value: avg(bestAvg.bestAverage) });
  most('max', `Le plus de ${label('max')}`);
  most('busts', `Le plus de ${label('busts').toLowerCase()}`);
  // 0.11.2 : verres de 25 cl et pintes comptés à part ; le plus de verres = le plus grand volume bu.
  const thirsty = rows.reduce((a, x) => (x.tally.liters > 0 && (!a || x.tally.liters > a.tally.liters) ? x : a), null);
  if (thirsty) hl.push({ key: 'drinks', label: 'Le plus de verres', id: thirsty.id, value: drinksText(thirsty.tally), detail: litersText(thirsty.tally.liters) });
  most('ones', label('ones')); // lot 7.8 : le roi des uns de la soirée
  // 0.11.1 : faits marquants en plus
  most('tons', `Le plus de ${label('tons').toLowerCase()}`);
  most('bestFinish', label('bestFinish'));
  most('defisOk', 'Le plus de défis réussis');
  most('bulls', `Le plus de ${label('bulls').toLowerCase()}`);
  most('misses', `Le plus de ${label('misses').toLowerCase()}`);
  const t3 = rows.reduce((a, x) => (x.tripleRate !== null && x.darts >= 30 && (!a || x.tripleRate > a.tripleRate) ? x : a), null);
  if (t3 && t3.tripleRate > 0) hl.push({ key: 'tripleRate', label: `Meilleur taux : ${label('tripleRate').toLowerCase()}`, id: t3.id, value: `${Math.round(t3.tripleRate * 100)} %` });
  for (const h of hl) h.name = name(h.id);
  // Rapport en 3 feuilles (lot 7.8) : la soirée dans l'ordre, verres horodatés, duels, secteurs, trophées.
  const timeline = chrono.map((g, k) => {
    const players = g.config.players;
    const next = chrono[k + 1];
    const end = g.endedAt || (next ? next.startedAt : g.startedAt + 25 * 60e3);
    if (ckSet.has(g)) {
      return { id: g.id, n: k + 1, at: g.startedAt, end: Math.max(end, g.startedAt), startScore: 'CRICKET', kind: 'cricket', players,
        winner: cricketWinner(g), last: [], avg: {}, abandoned: !!g.abandoned };
    }
    const st = gameState(g);
    const a = {};
    players.forEach((id, p) => { a[id] = playerSummary(st, p).average; });
    return { id: g.id, n: k + 1, at: g.startedAt, end: Math.max(end, g.startedAt), startScore: g.config.startScore, kind: 'x01', players,
      winner: gameWinner(g), last: g.abandoned ? [] : lastPlaces(st).map(p => players[p]), avg: a, abandoned: !!g.abandoned };
  });
  const drinkTimes = Object.fromEntries(ids.map(id => [id, gs.flatMap(g => (g.drinks && g.drinks[id]) || []).map(drinkTime)
    .filter(t => Number.isFinite(t)).sort((x, y) => x - y)]));
  // 0.8.2 : les mêmes verres avec leur taille ({ t, pint }), pour dessiner les pintes à part.
  const drinkList = Object.fromEntries(ids.map(id => [id, gs.flatMap(g => (g.drinks && g.drinks[id]) || [])
    .map(d => ({ t: drinkTime(d), pint: isPint(d) })).filter(d => Number.isFinite(d.t)).sort((x, y) => x.t - y.t)]));
  const versus = Object.fromEntries(ids.map(a => [a, Object.fromEntries(ids.filter(b => b !== a).map(b => [b, 0]))]));
  const together = JSON.parse(JSON.stringify(versus));
  for (const g of gs) {
    if (g.abandoned) continue;
    const place = {};
    for (const r of standings(gameState(g))) place[g.config.players[r.player]] = r.place;
    for (const a of g.config.players) for (const b of g.config.players) {
      if (a === b) continue;
      together[a][b] += 1;
      if (place[a] < place[b]) versus[a][b] += 1;
    }
  }
  // 0.28.0 : au Cricket, le gagnant passe devant tous les autres (le reste n'est pas classé).
  for (const g of ck) {
    const w = cricketWinner(g);
    if (g.abandoned || !w) continue;
    for (const a of g.config.players) for (const b of g.config.players) {
      if (a === b) continue;
      together[a][b] += 1;
      if (a === w) versus[a][b] += 1;
    }
  }
  const sectors = Object.fromEntries(ids.map(id => {
    const seg = playerStats(gs, id).segments;
    const o = { bull: seg[25][0] + seg[25][1] };
    for (let n = 1; n <= 20; n++) o[n] = seg[n][0] + seg[n][1] + seg[n][2];
    return [id, o];
  }));
  const spread = Object.fromEntries(ids.map(id => {
    const v = timeline.map(t => t.avg[id]).filter(x => x !== undefined && x !== null);
    if (v.length < 2) return [id, null];
    const mu = v.reduce((s, x) => s + x, 0) / v.length;
    return [id, Math.sqrt(v.reduce((s, x) => s + (x - mu) ** 2, 0) / v.length)];
  }));
  const gameNo = numOf;
  const trophies = [];
  const trophy = (key, label, id, value, detail = '') => { if (id !== undefined && id !== null) trophies.push({ key, label, id, name: name(id), value, detail }); };
  if (rows[0] && rows[0].won) trophy('king', 'Roi de la soirée', rows[0].id, `${rows[0].won} victoire${rows[0].won > 1 ? 's' : ''}`);
  if (top) trophy('best', label('bestVisit'), top.id, String(top.v.scored), `partie ${gameNo(top.g)}`);
  if (low) trophy('worst', label('worstVisit'), low.id, `${low.v.scored} point${low.v.scored > 1 ? 's' : ''}`, `partie ${gameNo(low.g)}`);
  const maxOf = key => rows.reduce((a, x) => (x[key] !== null && (!a || x[key] > a[key]) ? x : a), null);
  const bu = maxOf('busts'); if (bu && bu.busts) trophy('busts', 'Roi du bust', bu.id, `${bu.busts} bust`);
  if (thirsty) trophy('drinks', 'Le plus assoiffé', thirsty.id, drinksText(thirsty.tally), litersText(thirsty.tally.liters));
  const df = rows.filter(r => r.defisOk).sort((a, b) => b.defisOk - a.defisOk || a.defisKo - b.defisKo)[0];
  if (df) trophy('defis', 'Roi des défis', df.id, `${df.defisOk} réussi${df.defisOk > 1 ? 's' : ''}`, df.defisKo ? `${df.defisKo} raté${df.defisKo > 1 ? 's' : ''}` : '');
  const reg = ids.filter(id => spread[id] !== null).sort((x, y) => spread[x] - spread[y])[0];
  if (reg) trophy('regular', 'Le plus régulier', reg, `écart ${avg(spread[reg])} pts`);
  const list = [...chrono, ...shells].sort((a, b) => a.startedAt - b.startedAt).reverse().map(g => (ckSet.has(g)
    ? { id: g.id, at: g.startedAt, startScore: 'CRICKET', kind: 'cricket', winner: cricketWinner(g), players: g.config.players, abandoned: !!g.abandoned }
    : { id: g.id, at: g.startedAt, startScore: g.config.startScore, kind: 'x01', winner: gameWinner(g), players: g.config.players, abandoned: !!g.abandoned }));
  return { start: chrono.length ? chrono[0].startedAt : null, end: chrono.length ? chrono[chrono.length - 1].startedAt : null, games: chrono.length, ckGames: ck.length,
    drinks: rows.reduce((n, r) => n + r.drinks, 0), rows, highlights: hl, list, defiList,
    ranking, // X01 et Cricket ensemble (ranking.js › rankPlayers)
    // 0.11.1 : totaux de la soirée
    totals: { darts: rows.reduce((n, r) => n + r.darts, 0), max: rows.reduce((n, r) => n + r.max, 0), tons: rows.reduce((n, r) => n + r.tons, 0),
      busts: rows.reduce((n, r) => n + r.busts, 0), defisOk: defiList.filter(d => d.ok).length, defis: defiList.length },
    // Lot 9 : la moyenne de chacun au fil des verres de la soirée.
    levels: Object.fromEntries(ids.map(id => [id, averageByDrinks(gs.map(g => ({ state: gameState(g), game: g })), id)])),
    liters: rows.reduce((n, r) => n + r.tally.liters, 0), tally: addTally(...rows.map(r => r.tally)), /* 0.11.2 */ timeline, drinkTimes, drinkList, versus, together, sectors, spread, trophies };
}

