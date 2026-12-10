// Strela — jeux de cible à plusieurs (0.34.0, docs/killer-et-cible.md). JS pur. Chaque joueur joue l'exercice avec
// les règles du solo (funState de fun.js sur ses propres fléchettes) ; une volée chacun, à tour de rôle, en sautant
// ceux qui ont fini. L'état se recalcule depuis la configuration et la liste des fléchettes (jouées dans l'ordre).
//
// Configuration : { game: 'cible', exercise, players: [identifiants] (1 à 8), seed (chaîne, '' par défaut) }
import { dartError } from './darts.js';
import { FUN, funState } from './fun.js';

export const MAX_CIBLE_PLAYERS = 8;
export const CIBLE_GAMES = Object.freeze(['serpent', 'rebours', 'golf', 'shanghai', 'moitie', 'roulette', 'mur60', 'plushaut', 'cent']);
/** Courses : dès qu'un joueur a fini, on termine le tour puis la partie s'arrête. */
export const CIBLE_RACE = Object.freeze(['serpent', 'rebours', 'cent']);

export class CibleError extends Error {
  constructor(code, message) { super(message); this.name = 'CibleError'; this.code = code; }
}

/** La partie est-elle un jeu de cible à plusieurs ? */
export const isCible = g => !!(g && g.config && g.config.game === 'cible');

/** Configuration vérifiée et figée (erreur si invalide). */
export function normalizeCible(config) {
  if (!config || typeof config !== 'object') throw new CibleError('CONFIG', 'configuration absente');
  const { players, exercise, seed = '' } = config;
  if (config.game !== 'cible') throw new CibleError('GAME', 'pas un jeu de cible');
  if (!Array.isArray(players) || players.length < 1 || players.length > MAX_CIBLE_PLAYERS) throw new CibleError('PLAYERS', 'joueurs');
  if (new Set(players).size !== players.length) throw new CibleError('PLAYERS', 'joueur en double');
  if (!CIBLE_GAMES.includes(exercise)) throw new CibleError('EXERCISE', `jeu ${exercise}`);
  if (typeof seed !== 'string') throw new CibleError('SEED', 'seed');
  return Object.freeze({ game: 'cible', exercise, players: Object.freeze([...players]), seed });
}

/** Une partie finie « pour de bon » : fini avec un score (Pile 100 non réussi : fini sans score). */
const finishedWithScore = fs => fs.done && fs.score !== null && fs.score !== undefined;

/** Avancement d'un joueur qui n'a pas fini (plus grand = mieux) pour classer les courses. */
function progress(exercise, fs) {
  if (exercise === 'cent') return -fs.extra.remaining;
  if (fs.extra && fs.extra.reached !== undefined) return fs.extra.reached;
  return FUN[exercise].dir * (fs.live || 0); // hors course : le score courant, dans le bon sens
}

/**
 * État :
 *   config, status ('playing' | 'finished'), currentPlayer, dartNumber (1 à 3 ; null si fini), round (n° de la
 *     volée du joueur courant, de 1 ; en fin de partie, le plus grand nombre de volées jouées)
 *   players[] : par joueur { darts[], fs (résultat de funState), done, score (fs.score si fini avec score, sinon null) }
 *   visit : volée en cours { player, darts[] } (vide entre deux volées) ; visits[] : volées closes { round, player, darts[] }
 *   lastEvent : 'none' | 'dart' | 'visit_end' | 'match_won' ; dartCount
 *   order : rangs classés ; ranking : [{ player, place }] (égalité = même place, 1,1,3) ; winner (rang, ou null si
 *     égalité en tête ou partie en cours) ; winners : rangs à la première place (partie finie seulement)
 */
export function computeCible(config, darts = []) {
  const cfg = normalizeCible(config);
  if (!Array.isArray(darts)) throw new TypeError('darts doit être une liste');
  const n = cfg.players.length;
  const race = CIBLE_RACE.includes(cfg.exercise);
  const own = Array.from({ length: n }, () => []);
  const fsOf = Array.from({ length: n }, () => funState(cfg.exercise, [], cfg.seed));
  const count = new Array(n).fill(0); // volées closes de chaque joueur
  const visits = [];
  let current = 0;
  let open = null;
  let over = false;
  let raceTarget = null; // volées que chacun doit avoir jouées quand un joueur a gagné une course
  let lastEvent = 'none';

  const nextPlayer = from => {
    for (let k = 1; k <= n; k++) {
      const q = (from + k) % n;
      if (fsOf[q].done) continue;
      if (raceTarget !== null && count[q] >= raceTarget) continue;
      return q;
    }
    return null;
  };

  darts.forEach((d, i) => {
    if (over) throw new CibleError('OVER', `fléchette n° ${i + 1} après la fin de partie`);
    const err = dartError(d);
    if (err) throw new CibleError('DART', `fléchette n° ${i + 1} : ${err}`);
    const dart = Object.freeze({ segment: d.segment, multiplier: d.multiplier });
    const p = current;
    if (!open) open = { round: count[p] + 1, player: p, darts: [] };
    open.darts.push(dart);
    own[p].push(dart);
    const bustsBefore = fsOf[p].extra?.busts ?? 0;
    fsOf[p] = funState(cfg.exercise, own[p], cfg.seed);
    lastEvent = 'dart';
    // Pile 100 : un dépassement ferme la volée (comme en solo).
    const bust = cfg.exercise === 'cent' && (fsOf[p].extra?.busts ?? 0) > bustsBefore;
    if (open.darts.length >= 3 || fsOf[p].done || bust) {
      visits.push(Object.freeze({ round: open.round, player: p, darts: Object.freeze(open.darts) }));
      count[p]++;
      open = null;
      if (race && raceTarget === null && finishedWithScore(fsOf[p])) raceTarget = count[p];
      const next = nextPlayer(p);
      if (next === null) { over = true; lastEvent = 'match_won'; } else { current = next; lastEvent = 'visit_end'; }
    }
  });

  const players = own.map((ds, i) => Object.freeze({
    darts: Object.freeze([...ds]),
    fs: fsOf[i],
    done: fsOf[i].done,
    score: finishedWithScore(fsOf[i]) ? fsOf[i].score : null,
  }));

  // Classement : ceux qui ont un score, puis les autres à l'avancement ; égalité = même place.
  const dir = FUN[cfg.exercise].dir;
  // g : 0 = a un score, 1 = sans score ; v : plus grand = mieux (score × dir, ou avancement).
  const cmpKey = i => (players[i].score !== null ? { g: 0, v: dir * players[i].score } : { g: 1, v: progress(cfg.exercise, fsOf[i]) });
  const ids = [...Array(n).keys()];
  ids.sort((a, b) => { const x = cmpKey(a), y = cmpKey(b); return x.g - y.g || y.v - x.v || a - b; });
  const ranking = [];
  ids.forEach((p, idx) => {
    const prev = ranking[idx - 1];
    const same = prev && (() => { const x = cmpKey(prev.player), y = cmpKey(p); return x.g === y.g && x.v === y.v; })();
    ranking.push({ player: p, place: same ? prev.place : idx + 1 });
  });
  const top = ranking.filter(r => r.place === 1).map(r => r.player);
  const winners = over ? top : [];
  const visit = open
    ? { player: open.player, darts: Object.freeze([...open.darts]) }
    : { player: current, darts: Object.freeze([]) };

  return Object.freeze({
    config: cfg,
    status: over ? 'finished' : 'playing',
    currentPlayer: current,
    dartNumber: over ? null : (open ? open.darts.length + 1 : 1),
    round: over ? Math.max(0, ...count) : count[current] + 1,
    players,
    visit: Object.freeze(visit),
    visits,
    lastEvent,
    order: ranking.map(r => r.player),
    ranking,
    winner: over && top.length === 1 ? top[0] : null,
    winners,
    dartCount: darts.length,
  });
}

/** Classement : [{ player (rang dans config.players), place }]. */
export const cibleRanking = state => state.ranking;
