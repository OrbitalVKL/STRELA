// Strela — statistiques d'un joueur, toujours recalculées à partir des fléchettes (jamais stockées).
// JS pur, sans dépendance ni affichage.
//
// Lot B (0.27.0) : ce fichier reste le NOYAU de calcul (playerStats, faceToFace) ; la PORTE D'ENTRÉE des écrans est
// engine/indicators.js (x01Indicators, cricketIndicators), qui s'appuie sur lui et garde la source de chaque meilleure
// ou pire valeur. Les noms et définitions des chiffres sont dans engine/glossary.js (docs/glossaire-stats.md).
//
// Une partie enregistrée = { id, startedAt (ms), config (X01), darts[], abandoned? }.
// Les joueurs de `config.players` sont des identifiants ; les statistiques se demandent par identifiant.
// Un joueur supprimé y figure sous un identifiant anonyme « ~<rang> » (players.js).

import { computeState, STATUS } from './x01.js';
import { dartValue } from './darts.js';
import { suggestCheckout } from './checkout.js';
import { isDeletedId } from './players.js';

export const PERIODS = Object.freeze({ '7j': 7, '30j': 30, tout: null });
const DAY = 86400000;

/** Parties de la période (7j, 30j, tout) comptées depuis `now`. */
export function inPeriod(games, period, now = Date.now()) {
  const days = PERIODS[period];
  return days ? games.filter(g => g.startedAt >= now - days * DAY) : [...games];
}

/** Filtre « départ » (0.27.1) : parties X01 (`config.startScore`) ou séances de jeu X01 (`game.startScore`) d'un seul départ
 * (101, 201, 301, 501, 701). `start` vide, 0, 'tous' ou 'all' = tout garder. Les parties d'un autre jeu (Cricket) n'ont pas de départ :
 * elles sont écartées dès qu'un départ est demandé. Valeur non numérique = tout garder. Partie à handicap : avec
 * `playerId`, on filtre sur le départ de ce joueur (`config.starts`), sinon sur `config.startScore`. Pure, ne modifie
 * pas la liste. */
export function filterByStart(games, start, playerId = null) {
  if (!start || start === 'tous' || start === 'all') return [...games];
  const n = Number(start);
  if (!Number.isFinite(n)) return [...games];
  const startOf = g => {
    const c = g.config;
    if (c && playerId !== null && playerId !== undefined && Array.isArray(c.starts)) {
      const i = Array.isArray(c.players) ? c.players.indexOf(playerId) : -1;
      if (i >= 0 && Number.isFinite(c.starts[i])) return c.starts[i];
    }
    return (c && c.startScore) ?? (g.game && g.game.startScore);
  };
  return games.filter(g => startOf(g) === n);
}

/** État X01 d'une partie (mis en cache sur l'objet, la liste des fléchettes ne change pas). */
/**
 * Partie « coquille » : aucune fléchette lancée (0.27.5). Elle peut n'exister que pour porter des verres rangés par sécurité
 * (clôture de soirée) : elle reste visible dans l'historique mais ne compte ni dans les stats ni dans ce qu'on envoie aux amis.
 */
export const isShell = game => !!game && Array.isArray(game.darts) && game.darts.length === 0;

export function gameState(game) {
  if (!game._state || game._state.dartCount !== game.darts.length) {
    Object.defineProperty(game, '_state', { value: computeState(game.config, game.darts), configurable: true, writable: true });
  }
  return game._state;
}

/** Gagnant d'une partie (identifiant) ou null (abandonnée ou en cours). */
export function gameWinner(game) {
  const s = gameState(game);
  return !game.abandoned && s.status === STATUS.FINISHED ? game.config.players[s.winner] : null;
}

/** Moyenne sur 3 fléchettes d'une liste de volées (les bust comptent 0). */
const avg3 = visits => {
  const darts = visits.reduce((n, v) => n + v.darts.length, 0);
  return darts ? (visits.reduce((n, v) => n + v.scored, 0) / darts) * 3 : null;
};

/** Résumé d'un joueur (rang `p`) dans une partie : sert à l'écran de fin et à l'historique. */
export function playerSummary(state, p, legNumber = null) {
  const visits = state.visits.filter(v => v.player === p && (legNumber === null || v.leg === legNumber));
  const finishes = visits.filter(v => v.finish);
  return {
    darts: visits.reduce((n, v) => n + v.darts.length, 0),
    average: avg3(visits),
    best: visits.reduce((m, v) => Math.max(m, v.scored), 0),
    bestFinish: finishes.reduce((m, v) => Math.max(m, v.startRemaining), 0) || null,
    legsWon: state.legsWon[p],
    visits: visits.length,
  };
}

/**
 * Statistiques d'un joueur sur une liste de parties (déjà filtrées par période).
 *   average, first9, checkoutRate (« Réussite au double de fin » : finitions ÷ occasions de finir en une volée),
 *   doubleHitRate (« Fléchettes dans un double » : doubles et bull 50 ÷ toutes les fléchettes), bestFinish, shortestLeg, ton (100–139), ton40 (140–179),
 *   max (180), played, won, legsPlayed, legsWon, segments (carte des impacts), timeline (moyenne par partie),
 *   headToHead (par adversaire : { played, won, lost }).
 *   played (parties jouées, abandonnées comprises), abandoned (nombre d'abandonnées), finished (terminées) : une partie
 *   abandonnée ne compte ni dans les victoires ni dans le dénominateur du taux de victoire (won ÷ finished).
 *   doubleRate : ancien chiffre « fléchettes de finition », gardé pour l'analyse d'une séance (training.js), à ne plus afficher.
 *   Lot 7.7 : bestVisit (meilleure volée), worstVisit (pire volée ; lot 7.8 : hors bust et hors volée de finition ;
 *   lot B : volées complètes de 3 fléchettes seulement ; null s'il n'y en a pas), perGame (par partie, de la plus récente à la plus ancienne : { gameId, at, startScore,
 *   worst, best, busts }). Lot 7.8 : busts, triples (fléchettes dans un triple), tripleRate (triples ÷ fléchettes).
 */
export function playerStats(games, playerId) {
  const out = {
    played: 0, won: 0, abandoned: 0, finished: 0, legsPlayed: 0, legsWon: 0, darts: 0, points: 0,
    average: null, first9: null, checkoutRate: null, doubleRate: null, doubleHitRate: null,
    checkoutChances: 0, checkouts: 0, doubleDarts: 0, doubleHits: 0,
    bestFinish: null, shortestLeg: null, ton: 0, ton40: 0, max: 0, bestVisit: 0, worstVisit: null, perGame: [], busts: 0, triples: 0, tripleRate: null,
    segments: emptySegments(), timeline: [], headToHead: {},
  };
  let f9Points = 0, f9Darts = 0;
  const sorted = [...games].sort((a, b) => a.startedAt - b.startedAt);

  for (const game of sorted) {
    const p = game.config.players.indexOf(playerId);
    if (p < 0 || isShell(game)) continue;
    const s = gameState(game);
    const outMode = s.config.outMode;
    out.played += 1;
    if (game.abandoned || s.status !== STATUS.FINISHED) out.abandoned += 1; else out.finished += 1;
    const winner = gameWinner(game);
    if (winner === playerId) out.won += 1;
    if (winner !== null) {
      for (const other of game.config.players) {
        // un joueur supprimé n'est plus un adversaire (ses parties restent, la victoire ou la défaite aussi)
        if (other === playerId || isDeletedId(other)) continue;
        const h = out.headToHead[other] || (out.headToHead[other] = { played: 0, won: 0, lost: 0 });
        h.played += 1;
        if (winner === playerId) h.won += 1;
        else if (winner === other) h.lost += 1;
      }
    }
    const mine = s.visits.filter(v => v.player === p);
    const g = avg3(mine);
    // Lot 7.8 (Guillaume) : un bust n'est pas une volée à 0, c'est un bust : ni lui ni la volée de finition ne comptent
    // pour la pire volée. Lot B : seules les volées complètes (3 fléchettes) comptent.
    const scoring = mine.filter(v => !v.finish && !v.bust && v.darts.length === 3);
    if (scoring.length) {
      const w = scoring.reduce((a, v) => (v.scored < a.scored ? v : a));
      out.worstVisit = out.worstVisit === null ? w.scored : Math.min(out.worstVisit, w.scored);
      out.perGame.unshift({ gameId: game.id, at: game.startedAt, startScore: s.config.startScore, worst: w.scored,
        best: mine.reduce((m, v) => Math.max(m, v.scored), 0), busts: mine.filter(v => v.bust).length });
    }
    out.busts += mine.filter(v => v.bust).length;
    if (g !== null) out.timeline.push({ at: game.startedAt, average: g, gameId: game.id });

    for (const leg of s.legs) {
      const legVisits = leg.visits.filter(v => v.player === p);
      if (!legVisits.length) continue;
      if (leg.winner !== null) out.legsPlayed += 1;
      if (leg.winner === p) {
        out.legsWon += 1;
        const n = legVisits.reduce((k, v) => k + v.darts.length, 0);
        out.shortestLeg = out.shortestLeg === null ? n : Math.min(out.shortestLeg, n);
      }
      legVisits.slice(0, 3).forEach(v => { f9Points += v.scored; f9Darts += v.darts.length; });
    }

    for (const v of mine) {
      out.darts += v.darts.length;
      out.points += v.scored;
      out.bestVisit = Math.max(out.bestVisit, v.scored);
      if (v.scored === 180) out.max += 1;
      else if (v.scored >= 140) out.ton40 += 1;
      else if (v.scored >= 100) out.ton += 1;
      if (suggestCheckout(v.startRemaining, outMode, 3)) {
        out.checkoutChances += 1;
        if (v.finish) out.checkouts += 1;
      }
      if (v.finish) out.bestFinish = Math.max(out.bestFinish || 0, v.startRemaining);
      // fléchettes « à la finition » : celles lancées quand une seule fléchette pouvait finir (un double en sortie double)
      let left = v.startRemaining;
      v.darts.forEach((d, i) => {
        if (suggestCheckout(left, outMode, 1)) {
          out.doubleDarts += 1;
          if (v.finish && i === v.darts.length - 1) out.doubleHits += 1;
        }
        left -= dartValue(d);
        addSegment(out.segments, d);
        if (d.multiplier === 3) out.triples += 1;
      });
    }
  }
  out.average = out.darts ? (out.points / out.darts) * 3 : null;
  out.first9 = f9Darts ? (f9Points / f9Darts) * 3 : null;
  out.checkoutRate = out.checkoutChances ? out.checkouts / out.checkoutChances : null;
  out.doubleRate = out.doubleDarts ? out.doubleHits / out.doubleDarts : null;
  out.tripleRate = out.darts ? out.triples / out.darts : null; // lot 7.8 : fléchettes dans un triple ÷ fléchettes lancées
  // Lot B : fléchettes dans un double (bull 50 compris) ÷ fléchettes lancées
  let doubles = out.segments[25][1];
  for (let i = 1; i <= 20; i++) doubles += out.segments[i][1];
  out.doubleHitRate = out.darts ? doubles / out.darts : null;
  return out;
}

// Carte des segments : { 1…20: [simple, double, triple], 25: [25, 50, –], miss, total }
function emptySegments() {
  const s = { total: 0, miss: 0 };
  for (let i = 1; i <= 20; i++) s[i] = [0, 0, 0];
  s[25] = [0, 0, 0];
  return s;
}

function addSegment(map, d) {
  map.total += 1;
  if (d.segment === 0) map.miss += 1;
  else map[d.segment][d.multiplier - 1] += 1;
}

/**
 * Face-à-face (lot 3) : `playerId` contre `opponentId`, sur leurs parties communes, de la plus récente à la plus
 * ancienne. Partie terminée : `result` = 'won' (gagnée par le joueur), 'lost' (par l'adversaire) ou 'other' (par un
 * troisième joueur) ; elle compte dans le bilan (won, lost, other) et dans le bilan des manches (manches gagnées par
 * l'un et par l'autre dans ces parties). Partie abandonnée : listée à part (`abandoned`), elle ne compte pas.
 * Chaque ligne : { id, at, config, legs: [joueur, adversaire], average: [joueur, adversaire], winner (identifiant), result }.
 */
export function faceToFace(games, playerId, opponentId) {
  const out = { won: 0, lost: 0, other: 0, legsWon: 0, legsLost: 0, games: [], abandoned: [] };
  for (const g of [...games].sort((x, y) => y.startedAt - x.startedAt)) {
    const ids = g.config.players;
    const a = ids.indexOf(playerId), b = ids.indexOf(opponentId);
    if (a < 0 || b < 0 || a === b || isShell(g)) continue;
    const s = gameState(g);
    const row = {
      id: g.id, at: g.startedAt, config: g.config,
      legs: [s.legsWon[a], s.legsWon[b]],
      average: [playerSummary(s, a).average, playerSummary(s, b).average],
      winner: null, result: null,
    };
    if (g.abandoned || s.status !== STATUS.FINISHED) { out.abandoned.push(row); continue; }
    row.winner = ids[s.winner];
    row.result = s.winner === a ? 'won' : s.winner === b ? 'lost' : 'other';
    out[row.result] += 1;
    out.legsWon += row.legs[0];
    out.legsLost += row.legs[1];
    out.games.push(row);
  }
  return out;
}
