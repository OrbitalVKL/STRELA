// Strela — classement d'une partie X01 (lot 7), JS pur sans dépendance ni DOM. Tout se déduit de l'état du moteur.
//
// Ordre : d'abord les joueurs qui ont fini la dernière manche, dans l'ordre où ils ont fini (le gagnant en premier ;
// en jouant jusqu'au bout, tout le monde y est à la fin) ; puis les autres, par manches gagnées (le plus en tête), puis
// par reste dans la manche en cours ou finale (le plus petit en tête). Deux joueurs encore à égalité (mêmes manches,
// même reste) partagent la place.

import { playerStats } from './stats.js';
import { cricketPlayerStats } from './cricket.js';
import { computeKiller } from './killer.js';
import { computeCible } from './cible.js';

/**
 * Classement : [{ player (rang dans la configuration), place (1, 2…), finished, legsWon, remaining }], du premier au
 * dernier.
 */
export function standings(state) {
  const n = state.config.players.length;
  const finished = new Set(state.finishOrder || []);
  const rows = [];
  (state.finishOrder || []).forEach((p, i) => rows.push({ player: p, place: i + 1, finished: true, legsWon: state.legsWon[p], remaining: state.remaining[p] }));
  const rest = [];
  for (let p = 0; p < n; p++) if (!finished.has(p)) rest.push({ player: p, finished: false, legsWon: state.legsWon[p], remaining: state.remaining[p] });
  rest.sort((a, b) => b.legsWon - a.legsWon || a.remaining - b.remaining || a.player - b.player);
  rest.forEach((r, i) => {
    const prev = rest[i - 1];
    r.place = prev && prev.legsWon === r.legsWon && prev.remaining === r.remaining ? prev.place : rows.length + i + 1;
  });
  return [...rows, ...rest];
}

/**
 * Joueur en tête pendant la partie (rang), ou null : seul en tête (pas d'égalité à la première place) et seulement
 * tant que personne n'a gagné. Personne n'est en tête au départ (tout le monde au même reste) ni en solo.
 */
export function leader(state) {
  if (state.config.players.length < 2 || state.winner !== null) return null;
  const s = standings(state);
  return s[0].place === 1 && s[1].place !== 1 ? s[0].player : null;
}

/**
 * Le dernier, qui paie sa tournée (partie terminée, 2 joueurs ou plus) : liste des rangs à la dernière place (plusieurs
 * en cas d'égalité, ils partagent la tournée) ; [] sinon.
 */
export function lastPlaces(state) {
  if (state.status !== 'finished' || state.config.players.length < 2) return [];
  const s = standings(state);
  const last = s[s.length - 1].place;
  if (last === 1) return [];
  return s.filter(r => r.place === last).map(r => r.player);
}

// ------------------------------------------------------------------ célébrations des nuls
// Après chaque volée close (sans finition), la pire chose qui vient d'arriver au joueur, s'il y en a une :
//   'serie' : 3 mauvaises volées d'affilée ou plus dans la manche (mauvaise = moins de 20 points, bust compris) ;
//   'bust'  : bust ;
//   'zero'  : volée à 0 point ;
//   'low'   : volée sous 20 points (sous 10 jusqu'au lot 7.4 ; relevé au lot 7.5, demande de Guillaume) ;
//   'uns'   : lot 7.8 (Guillaume, 20/11) « Atila, le roi des uns » : volée sous 20 points avec deux 1 simples, ou un
//             double 1, ou un triple 1 ; passe avant la série et la volée basse (et avant la moto d'Angelina, à l'écran).
// Près de la fin (reste de départ de la volée sous 60), marquer peu est normal : seuls le bust et le 0 comptent, et la
// volée ne compte ni pour ni contre une série.
export const FLOP_BAD = 20;
export const FLOP_LOW = 20;
export const FLOP_SERIES = 3;
export const FLOP_NEAR = 60;

const counts = v => v.startRemaining >= FLOP_NEAR;
const bad = v => v.bust || v.scored < FLOP_BAD;

/** Volée du roi des uns (lot 7.8) : sous 20 points, sans bust, avec deux 1 simples, un double 1 ou un triple 1. */
export function kingOfOnes(v) {
  if (!v || v.bust || v.scored >= FLOP_LOW) return false;
  const ones = v.darts.filter(d => d.segment === 1);
  return ones.filter(d => d.multiplier === 1).length >= 2 || ones.some(d => d.multiplier > 1);
}

/** { kind, value } pour la dernière volée close de `state` (value : points, ou longueur de la série), ou null. */
export function flop(state) {
  const v = state.lastVisit;
  if (!v || v.finish || (state.lastEvent !== 'visit_end' && state.lastEvent !== 'bust')) return null;
  if (counts(v) && kingOfOnes(v)) return { kind: 'uns', value: v.scored };
  if (counts(v) && bad(v)) {
    let run = 0;
    const mine = state.visits.filter(x => x.player === v.player && x.leg === v.leg && counts(x));
    for (let i = mine.length - 1; i >= 0 && bad(mine[i]); i--) run += 1;
    if (run >= FLOP_SERIES) return { kind: 'serie', value: run };
  }
  if (v.bust) return { kind: 'bust', value: v.startRemaining };
  if (v.scored === 0) return { kind: 'zero', value: 0 };
  if (counts(v) && v.scored < FLOP_LOW) return { kind: 'low', value: v.scored };
  return null;
}

/** Lot 7.8 : le pseudo Angelina (sans tenir compte de la casse, des accents ni des espaces autour). */
export const isAngelina = name => String(name ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase() === 'angelina';

/**
 * Lot 7.8 : la moquerie d'Angelina (volée sous 20 points, hors bust) devient la moto dans le fossé ; le roi des uns passe avant.
 * Une seule règle, pour l'écran de jeu et pour les moments de la soirée (moments.js). `name(rang)` → pseudo du joueur de la volée.
 */
export function motoFlop(f, v, name) {
  if (!f || !v || v.bust || f.kind === 'uns' || f.kind === 'bust' || v.scored >= 20) return f;
  return isAngelina(name(v.player)) ? { kind: 'moto', value: v.scored } : f;
}

// Lot 7.6 : place d'une volée parmi d'autres (celles de la soirée, ou de la partie hors soirée), au résultat.
export const VISIT_RANK_MIN = 9; // volées en tout (celle-ci comprise) avant de classer quoi que ce soit
export const VISIT_RANK_TOP = 3;

/**
 * { kind: 'best' | 'worst', rank } si la volée qui vaut `x` points est parmi les 3 meilleures ou les 3 pires de
 * `others` + elle-même, sinon null. Rang = 1 + autres volées strictement meilleures (ou pires) : à égalité, on partage le
 * rang. Rien avant VISIT_RANK_MIN volées en tout, ni si elle est à la fois parmi les meilleures et les pires.
 */
export function visitStanding(x, others) {
  if (!Number.isFinite(x) || others.length + 1 < VISIT_RANK_MIN) return null;
  const best = 1 + others.filter(y => y > x).length;
  const worst = 1 + others.filter(y => y < x).length;
  if (best <= VISIT_RANK_TOP && worst <= VISIT_RANK_TOP) return null;
  if (best <= VISIT_RANK_TOP) return { kind: 'best', rank: best };
  if (worst <= VISIT_RANK_TOP) return { kind: 'worst', rank: worst };
  return null;
}

// ------------------------------------------------------------------ classement de plusieurs parties, Cricket compris (lot B)

/**
 * Classement de joueurs sur des parties X01 (`games`) et des parties de Cricket (`ckGames`), pour une soirée ou une
 * période : une ligne par joueur, du premier au dernier.
 *   { id, played, won, finished, abandoned (X01 et Cricket réunis), winRate (won ÷ finished, null sans partie terminée),
 *     x01: { played, won, average }, cricket: { played, won, mpr } }
 * Ordre : plus de victoires, puis meilleur taux de victoire, puis moyenne X01, puis MPR. Les abandons ne comptent ni en
 * victoire ni dans le taux (docs/decisions-refonte-stats.md).
 */
export function rankPlayers(games, ckGames = []) {
  const ids = [...new Set([...games, ...ckGames].flatMap(g => g.config.players))];
  const rows = ids.map(id => {
    const x = playerStats(games, id), c = cricketPlayerStats(ckGames, id);
    const finished = x.finished + c.finished;
    const won = x.won + c.won;
    return { id, played: x.played + c.played, won, finished, abandoned: x.abandoned + c.abandoned, winRate: finished ? won / finished : null,
      x01: { played: x.played, won: x.won, average: x.average }, cricket: { played: c.played, won: c.won, mpr: c.mpr } };
  }).filter(r => r.played > 0);
  const n = v => (v === null || v === undefined ? -1 : v);
  return rows.sort((a, b) => b.won - a.won || n(b.winRate) - n(a.winRate) || n(b.x01.average) - n(a.x01.average) || n(b.cricket.mpr) - n(a.cricket.mpr));
}

// ------------------------------------------------------------------ tous les jeux (0.35.0, bilan de soirée)

/**
 * Issue d'une partie de Killer ou de jeu de cible : { finished, winners: [identifiants], state } ; null si illisible.
 * Killer : vainqueur = dernier en vie. Cible : vainqueur(s) = première place du classement de la partie (égalité en tête :
 * tous les ex æquo). Une partie abandonnée ou non finie n'a pas de vainqueur.
 */
export function partyOutcome(g) {
  try {
    const killer = g.config.game === 'killer';
    const s = killer ? computeKiller(g.config, g.darts) : computeCible(g.config, g.darts);
    const finished = !g.abandoned && s.status === 'finished';
    const ranks = killer ? (finished ? [s.winner] : []) : (finished ? s.winners : []);
    return { finished, winners: ranks.map(i => g.config.players[i]), state: s };
  } catch (e) { return null; }
}

/**
 * Chiffres d'un joueur sur des parties de Killer : { played, won, abandoned, kills (joueurs éliminés par lui, hors lui-même),
 * killerVisits (volées entamées en killer), taken (vies prises) }.
 */
export function killerPlayerStats(games, id) {
  const out = { played: 0, won: 0, abandoned: 0, kills: 0, killerVisits: 0, taken: 0 };
  for (const g of games) {
    const p = g.config.players.indexOf(id);
    const o = p < 0 ? null : partyOutcome(g);
    if (!o) continue;
    out.played += 1;
    if (!o.finished) out.abandoned += 1; else if (o.winners.includes(id)) out.won += 1;
    const st = o.state.stats;
    out.kills += st.filter((x, q) => q !== p && x.outBy === p).length;
    out.killerVisits += st[p].killerVisits;
    out.taken += st[p].taken;
  }
  return out;
}

/** Jeux de cible d'un joueur : { played, won, abandoned, list: [{ id, exercise, place, score }] }. */
export function ciblePlayerStats(games, id) {
  const out = { played: 0, won: 0, abandoned: 0, list: [] };
  for (const g of games) {
    const p = g.config.players.indexOf(id);
    const o = p < 0 ? null : partyOutcome(g);
    if (!o) continue;
    out.played += 1;
    if (!o.finished) out.abandoned += 1; else if (o.winners.includes(id)) out.won += 1;
    out.list.push({ id: g.id, exercise: g.config.exercise, place: o.state.ranking.find(r => r.player === p).place, score: o.state.players[p].score });
  }
  return out;
}

/**
 * Classement de la soirée tous jeux (X01, Cricket, Killer, jeux de cible) : une ligne par joueur, comme rankPlayers
 * (played, won, finished, abandoned, winRate, x01, cricket) plus `killer: { played, won }` et `cible: { played, won }`.
 * Mêmes règles d'ordre ; les abandons ne comptent ni en victoire ni dans le taux.
 */
export function rankAll(games, ckGames = [], killerGames = [], cibleGames = []) {
  const base = new Map(rankPlayers(games, ckGames).map(r => [r.id, r]));
  const ids = [...new Set([...games, ...ckGames, ...killerGames, ...cibleGames].flatMap(g => g.config.players))];
  const rows = ids.map(id => {
    const b = base.get(id) || { played: 0, won: 0, finished: 0, abandoned: 0, x01: { played: 0, won: 0, average: null }, cricket: { played: 0, won: 0, mpr: null } };
    const k = killerPlayerStats(killerGames, id), c = ciblePlayerStats(cibleGames, id);
    const played = b.played + k.played + c.played, won = b.won + k.won + c.won, abandoned = b.abandoned + k.abandoned + c.abandoned;
    const finished = played - abandoned;
    return { id, played, won, finished, abandoned, winRate: finished ? won / finished : null, x01: b.x01, cricket: b.cricket,
      killer: { played: k.played, won: k.won }, cible: { played: c.played, won: c.won } };
  }).filter(r => r.played > 0);
  const n = v => (v === null || v === undefined ? -1 : v);
  return rows.sort((a, b) => b.won - a.won || n(b.winRate) - n(a.winRate) || n(b.x01.average) - n(a.x01.average) || n(b.cricket.mpr) - n(a.cricket.mpr));
}
