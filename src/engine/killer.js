// Strela — règles du Killer (0.34.0, docs/killer-et-cible.md). JS pur, sans dépendance ni affichage : l'état se
// recalcule toujours depuis la configuration et la liste des fléchettes (rien d'autre n'est enregistré).
//
// Configuration : { game: 'killer', players: [identifiants] (2 à 8), rules?: 2 }
// Règles 2 (0.38.0, docs/killer-craie.md) : un non-killer qui touche le numéro d'un autre lui DONNE m vies sans rien
// perdre (effet 'give') ; sans `rules` (parties ≤ 0.37), règles 1 : il perd m et l'autre gagne m (effet 'steal').
// Phase de tirage : une fléchette par essai, dans l'ordre de passage ; un secteur 1 à 20 libre devient le numéro du
// joueur (le multiplicateur ne compte pas), sinon (déjà pris, bull, à côté) le même joueur relance.
// Phase de jeu : vies de 0, sans plafond. Killer = 3 vies ou plus (réévalué après chaque fléchette).
//   - pas killer : son numéro = +m vies ; le numéro d'un autre en jeu = il perd m, l'autre gagne m ;
//   - killer : son numéro = il perd m ; le numéro d'un autre en jeu = l'autre perd m ;
//   - rien sinon (secteur sans propriétaire, joueur éliminé, bull, à côté). m = multiplicateur.
// Éliminé sous 0. Volée de 3 fléchettes, close aussi si le lanceur est éliminé ou si la partie finit ; les
// éliminés sont sautés. Un seul joueur en jeu = il gagne, même au milieu d'une volée.
import { dartError, BULL, MISS } from './darts.js';

export const MAX_KILLER_PLAYERS = 8;

export class KillerError extends Error {
  constructor(code, message) { super(message); this.name = 'KillerError'; this.code = code; }
}

/** La partie est-elle un Killer ? */
export const isKiller = g => !!(g && g.config && g.config.game === 'killer');

/** Configuration vérifiée et figée (erreur si invalide). */
export function normalizeKiller(config) {
  if (!config || typeof config !== 'object') throw new KillerError('CONFIG', 'configuration absente');
  const { players } = config;
  if (config.game !== 'killer') throw new KillerError('GAME', 'pas un killer');
  if (!Array.isArray(players) || players.length < 2 || players.length > MAX_KILLER_PLAYERS) throw new KillerError('PLAYERS', 'joueurs');
  if (new Set(players).size !== players.length) throw new KillerError('PLAYERS', 'joueur en double');
  if (config.rules !== undefined && config.rules !== 1 && config.rules !== 2) throw new KillerError('RULES', 'règles inconnues');
  const out = { game: 'killer', players: Object.freeze([...players]) };
  if (config.rules === 2) out.rules = 2;
  return Object.freeze(out);
}

/**
 * État :
 *   config ; phase ('draw' | 'play' | 'finished') ; status ('playing' | 'finished') ; winner (rang ou null)
 *   numbers[] : numéro de chaque joueur (ou null) ; drawCurrent : rang qui tire (phase draw, sinon null)
 *   drawLog[] : { player, dart, ok, reason: 'taken' | 'bull' | 'miss' | null, owner (rang, si 'taken') }
 *   lives[], killer[] (bool), out[] (bool)
 *   currentPlayer ; dartNumber (1 à 3 ; null hors phase play) ; round (n° du tour, de 1 : il augmente quand la
 *     rotation repasse par un rang inférieur ou égal, c.-à-d. le premier joueur encore en jeu)
 *   visit : volée en cours { player, darts[], effects[] } (vide entre deux volées) ; visits[] : volées closes
 *     { round, player, darts[], effects[] }
 *   effet d'une fléchette : { kind: 'gain' | 'self' | 'hit' | 'steal' | 'give' | 'none', target (autre joueur touché, ou null),
 *     amount (vies en jeu, 0 si none), delta (variation signée des vies de target : hit −m, steal / give +m, sinon 0),
 *     selfDelta (variation signée des vies du lanceur : gain +m, self −m, steal −m, sinon 0), eliminated: [rangs] }
 *   lastEvent : 'none' | 'draw' | 'dart' | 'visit_end' | 'match_won' ; dartCount
 *   stats[] : { taken, selfLost, gained, outRound (ou null), outBy (rang, lui-même possible, ou null), killerVisits }
 *   order : classement en rangs (gagnant, puis éliminés du dernier au premier ; en cours : encore en jeu d'abord)
 * En fin de partie currentPlayer = le gagnant.
 */
export function computeKiller(config, darts = []) {
  const cfg = normalizeKiller(config);
  if (!Array.isArray(darts)) throw new TypeError('darts doit être une liste');
  const n = cfg.players.length;
  const numbers = new Array(n).fill(null);
  const lives = new Array(n).fill(0);
  const out = new Array(n).fill(false);
  const stats = Array.from({ length: n }, () => ({ taken: 0, selfLost: 0, gained: 0, outRound: null, outBy: null, killerVisits: 0 }));
  const drawLog = [];
  const visits = [];
  const outOrder = []; // rangs dans l'ordre d'élimination
  let phase = 'draw';
  let drawCurrent = 0;
  let current = 0;
  let round = 1;
  let open = null;
  let winner = null;
  let lastEvent = 'none';

  const alive = () => out.map((o, i) => (o ? -1 : i)).filter(i => i >= 0);
  const closeVisit = () => {
    visits.push(Object.freeze({ round: open.round, player: open.player, darts: Object.freeze(open.darts), effects: Object.freeze(open.effects) }));
    open = null;
  };

  darts.forEach((d, i) => {
    if (phase === 'finished') throw new KillerError('OVER', `fléchette n° ${i + 1} après la fin de partie`);
    const err = dartError(d);
    if (err) throw new KillerError('DART', `fléchette n° ${i + 1} : ${err}`);
    const dart = Object.freeze({ segment: d.segment, multiplier: d.multiplier });

    if (phase === 'draw') {
      const p = drawCurrent;
      const s = dart.segment;
      let ok = false, reason = null, owner;
      if (s === MISS) reason = 'miss';
      else if (s === BULL) reason = 'bull';
      else if (numbers.includes(s)) { reason = 'taken'; owner = numbers.indexOf(s); }
      else ok = true;
      const entry = { player: p, dart, ok, reason };
      if (owner !== undefined) entry.owner = owner;
      drawLog.push(Object.freeze(entry));
      if (ok) {
        numbers[p] = s;
        drawCurrent = p + 1;
        if (drawCurrent >= n) { phase = 'play'; drawCurrent = null; current = 0; }
      }
      lastEvent = 'draw';
      return;
    }

    // phase de jeu
    const p = current;
    if (!open) {
      open = { round, player: p, darts: [], effects: [] };
      if (lives[p] >= 3) stats[p].killerVisits++;
    }
    const m = dart.multiplier;
    const owner = dart.segment >= 1 && dart.segment <= 20 ? numbers.indexOf(dart.segment) : -1;
    const eff = { kind: 'none', target: null, amount: 0, delta: 0, selfDelta: 0, eliminated: [] };
    const isKillerNow = lives[p] >= 3;
    if (owner >= 0 && (owner === p || !out[owner])) {
      eff.amount = m;
      if (owner === p) {
        if (isKillerNow) { eff.kind = 'self'; eff.selfDelta = -m; lives[p] -= m; stats[p].selfLost += m; }
        else { eff.kind = 'gain'; eff.selfDelta = m; lives[p] += m; stats[p].gained += m; }
      } else if (isKillerNow) {
        eff.kind = 'hit'; eff.target = owner; eff.delta = -m;
        lives[owner] -= m; stats[p].taken += m;
      } else if (cfg.rules === 2) {
        eff.kind = 'give'; eff.target = owner; eff.delta = m;
        lives[owner] += m; stats[owner].gained += m;
      } else {
        eff.kind = 'steal'; eff.target = owner; eff.delta = m; eff.selfDelta = -m;
        lives[p] -= m; lives[owner] += m; stats[p].selfLost += m; stats[owner].gained += m;
      }
    }
    // éliminations (seul le lanceur ou la cible touchée a pu passer sous 0)
    for (const q of [p, eff.target]) {
      if (q !== null && !out[q] && lives[q] < 0) {
        out[q] = true; outOrder.push(q); eff.eliminated.push(q);
        stats[q].outRound = round; stats[q].outBy = p;
      }
    }
    open.darts.push(dart);
    open.effects.push(Object.freeze({ ...eff, eliminated: Object.freeze(eff.eliminated) }));
    lastEvent = 'dart';

    const left = alive();
    if (left.length === 1) {
      winner = left[0]; phase = 'finished'; current = winner; lastEvent = 'match_won';
      closeVisit();
      return;
    }
    if (open.darts.length >= 3 || out[p]) {
      closeVisit();
      let next = p;
      do { next = (next + 1) % n; } while (out[next]);
      if (next <= p) round++;
      current = next;
      lastEvent = 'visit_end';
    }
  });

  const finished = phase === 'finished';
  const killer = lives.map(v => v >= 3);
  const order = finished
    ? [winner, ...[...outOrder].reverse()]
    : [...alive(), ...[...outOrder].reverse()];
  const visit = open
    ? { player: open.player, darts: Object.freeze([...open.darts]), effects: Object.freeze([...open.effects]) }
    : { player: current, darts: Object.freeze([]), effects: Object.freeze([]) };

  return Object.freeze({
    config: cfg,
    phase,
    status: finished ? 'finished' : 'playing',
    winner,
    numbers,
    drawCurrent: phase === 'draw' ? drawCurrent : null,
    drawLog,
    lives,
    killer,
    out,
    currentPlayer: current,
    dartNumber: phase === 'play' ? (open ? open.darts.length + 1 : 1) : null,
    round,
    visit: Object.freeze(visit),
    visits,
    lastEvent,
    stats,
    order,
    dartCount: darts.length,
  });
}

/** Classement : [{ player (rang dans config.players), place }] (une place par joueur, dans l'ordre de `order`). */
export function killerRanking(state) {
  return state.order.map((player, i) => ({ player, place: i + 1 }));
}

/**
 * Effet qu'aurait la fléchette `dart` jouée maintenant (aperçu de la saisie, sans rien enregistrer) :
 * { kind, target, amount, delta, selfDelta, eliminated } comme dans `visits`, ou null hors phase de jeu.
 */
export function previewKiller(config, darts, dart) {
  const s = computeKiller(config, darts);
  if (s.phase !== 'play') return null;
  const after = computeKiller(config, [...darts, dart]);
  const list = after.visit.darts.length ? after.visit : after.visits[after.visits.length - 1];
  return list.effects[list.darts.length - 1];
}

/**
 * Fléchettes après ANNULER (écran à la craie, docs/killer-craie.md) : retire la dernière ; si c'est un raté (posé par
 * SUIVANT), retire aussi les ratés qui la précèdent dans la même volée. Seulement pour une partie en règles 2 : en
 * règles 1 (sans `rules`), une fléchette à la fois.
 */
export function undoKillerDarts(config, darts) {
  if (!darts.length) return darts;
  const s = computeKiller(config, darts);
  if (s.config.rules !== 2 || s.phase === 'draw' || darts[darts.length - 1].segment !== MISS) return darts.slice(0, -1);
  const drawn = s.drawLog.length;
  let k = darts.length - 1;
  // début de la volée de la dernière fléchette
  const list = s.visit.darts.length ? s.visit : s.visits[s.visits.length - 1];
  const start = darts.length - list.darts.length;
  while (k > start && k > drawn && darts[k - 1].segment === MISS) k--;
  return darts.slice(0, Math.max(k, drawn));
}
