// Strela — records personnels (lot 9, demande de Guillaume : « record battu annoncé en direct »). JS pur, sans DOM.
// Un record ne compte qu'à partir de la 2e partie terminée du joueur (sinon tout serait un record à la première).
//   - meilleure volée : plus grand total d'une volée (sans bust) ;
//   - meilleure moyenne d'une partie (sur 3 fléchettes, partie terminée) ;
//   - manche la plus courte : moins de fléchettes pour gagner une manche ;
//   - plus grosse finition : plus grand reste fini en une volée.
import { computeState, STATUS, countsForRecords } from './x01.js';
import { x01Sources, x01Indicators } from './indicators.js';

/**
 * Records datés (lot B, 0.27.0) : UNE seule fonction donne valeur + date + source d'un record, pour le profil, la vitrine
 * et la page Records. À valeur égale, le record est celui de la PREMIÈRE partie qui l'a atteint (on ne bat pas un record
 * en l'égalant). `x` = x01Indicators(sources, joueur) ; chaque entrée : { value, at (début de la partie), ref } ou null.
 *   visit (meilleure volée), avg (meilleure moyenne d'une partie finie), leg (manche la plus courte, en fléchettes),
 *   fin (plus grosse finition), first9 (meilleure moyenne des 9 premières fléchettes).
 */
export function recordsFromIndicators(x) {
  const e = r => (r ? { value: r.value, at: r.at, ref: r.ref } : null);
  return { visit: e(x.bestVisit), avg: e(x.bestAverage), leg: e(x.shortestLeg), fin: e(x.bestFinish), first9: e(x.bestFirst9) };
}

/** Records datés d'un joueur sur une liste de parties X01 (abandonnées comprises pour les volées). */
export function recordsOfPlayer(games, playerId) {
  const ok = games.filter(g => { try { computeState(g.config, g.darts); return true; } catch (e) { return false; } });
  return recordsFromIndicators(x01Indicators(x01Sources('p', { games: ok }, playerId), playerId));
}

/** Records d'un joueur sur une liste de parties closes : { games, bestVisit, bestAverage, shortestLeg, bestFinish } (valeurs seules). */
export function playerRecords(games, playerId) {
  const ok = games.filter(g => { try { computeState(g.config, g.darts); return true; } catch (e) { return false; } });
  const r = recordsOfPlayer(ok, playerId);
  return {
    games: ok.filter(g => g.darts.length && g.config.players.includes(playerId) && computeState(g.config, g.darts).visits.some(v => v.player === g.config.players.indexOf(playerId))).length,
    bestVisit: r.visit ? r.visit.value : 0, bestAverage: r.avg ? r.avg.value : null, shortestLeg: r.leg ? r.leg.value : null, bestFinish: r.fin ? r.fin.value : 0,
  };
}

/** La volée close `v` bat-elle la meilleure volée du joueur (records `rec`) ? */
export const isVisitRecord = (rec, v) => !!rec && rec.games >= 1 && !v.bust && v.scored > rec.bestVisit && v.scored >= 60;

/**
 * Records battus dans une partie terminée (état `s`, rang du joueur `p`) par rapport à ses parties d'avant (`rec`) :
 * liste de { key, label, value, before } (vide si aucun, ou s'il n'avait pas encore de partie).
 */
export function gameRecords(rec, s, p) {
  if (!rec || rec.games < 1) return [];
  const out = [];
  const mine = s.visits.filter(v => v.player === p);
  const top = mine.filter(v => !v.bust).reduce((m, v) => Math.max(m, v.scored), 0);
  if (top > rec.bestVisit && top >= 60) out.push({ key: 'visit', label: 'Meilleure volée', value: String(top), before: String(rec.bestVisit) });
  const forRecords = countsForRecords(s.config, p); // 0.27.1 : moyenne et manche courte, départs ≥ 301 seulement
  if (forRecords && s.status === STATUS.FINISHED) {
    const darts = mine.reduce((n, v) => n + v.darts.length, 0);
    const avg = darts ? (mine.reduce((n, v) => n + v.scored, 0) / darts) * 3 : null;
    if (avg !== null && rec.bestAverage !== null && avg > rec.bestAverage) out.push({ key: 'average', label: 'Meilleure moyenne', value: fmt1(avg), before: fmt1(rec.bestAverage) });
  }
  for (const leg of s.legs) {
    if (!forRecords || leg.winner !== p) continue;
    const d =leg.visits.filter(v => v.player === p).reduce((n, v) => n + v.darts.length, 0);
    if (rec.shortestLeg !== null && d < rec.shortestLeg) { out.push({ key: 'leg', label: 'Manche la plus courte', value: `${d} fl.`, before: `${rec.shortestLeg} fl.` }); break; }
  }
  const fin = mine.filter(v => v.finish).reduce((m, v) => Math.max(m, v.startRemaining), 0);
  if (fin > rec.bestFinish && rec.bestFinish > 0) out.push({ key: 'finish', label: 'Plus grosse finition', value: String(fin), before: String(rec.bestFinish) });
  return out;
}

const fmt1 = x => (Math.round(x * 10) / 10).toFixed(1).replace('.', ',');
