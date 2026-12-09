// Strela — résumé d'une partie (refonte des stats, lot C2, 0.27.3, maquette 04). JS pur, sans DOM.
// Pour UN joueur d'UNE partie : six tuiles (X01) ou cinq (Cricket), chacune comparée à son habitude (engine/habit.js : moyenne
// de ses parties PRÉCÉDENTES, hors soirée en cours), la phrase de progression en clair (engine/evolution.js › summaryLine) et
// les impacts de la partie pour la carte de chaleur. Les libellés viennent du glossaire (engine/glossary.js).
import { gameState, playerStats, gameWinner } from './stats.js';
import { computeCricket, cricketSummary, normalizeCricket } from './cricket.js';
import { habit, previousGames, compare } from './habit.js';
import { summaryLine } from './evolution.js';
import { pointsOf } from './training.js';

// Cache (lot C2, revue) : un seul calcul par (partie, joueur), réutilisé par les tuiles, l'habitude et les rafraîchissements.
// Une entrée est refaite si la partie a changé (fléchettes, réglages, abandon, volées validées).
const cache = new WeakMap();
/** Nombre de calculs de statistiques faits (tests : un seul par partie et par joueur). */
export const cacheInfo = { computed: 0 };
function entry(g) {
  let e = cache.get(g);
  if (!e || e.darts !== g.darts || e.config !== g.config || e.abandoned !== g.abandoned || e.validated !== g.validated) {
    e = { darts: g.darts, config: g.config, abandoned: g.abandoned, validated: g.validated, stats: new Map(), state: undefined, ck: new Map(), ckState: undefined };
    cache.set(g, e);
  }
  return e;
}
const statsOf = (g, pid) => {
  const e = entry(g);
  if (!e.stats.has(pid)) { cacheInfo.computed += 1; e.stats.set(pid, playerStats([g], pid)); }
  return e.stats.get(pid);
};
const stateOf = g => {
  const e = entry(g);
  if (e.state === undefined) { try { e.state = gameState(g); } catch (err) { e.state = null; } }
  return e.state;
};

/** Fléchettes des manches gagnées par le joueur : { darts (total), legs (nombre de manches gagnées) } ; null s'il n'en a gagné aucune. */
export function finishLegs(g, pid) {
  const state = stateOf(g);
  if (!state) return null;
  const p = g.config.players.indexOf(pid);
  if (p < 0) return null;
  const mine = state.legs.filter(l => l.winner === p).map(l => l.visits.filter(v => v.player === p).reduce((n, v) => n + v.darts.length, 0));
  return mine.length ? { darts: mine.reduce((a, b) => a + b, 0), legs: mine.length } : null;
}

/** Fléchettes pour finir (X01) : fléchettes du joueur dans la manche qu'il a gagnée (moyenne par manche gagnée s'il y en a plusieurs) ; null s'il n'a pas gagné de manche. */
export function dartsToFinish(g, pid) {
  const f = finishLegs(g, pid);
  return f ? f.darts / f.legs : null;
}

/** Le joueur a-t-il lancé au moins une fléchette dans cette partie ? (sert aux écrans : tuiles montrées ou non) */
export function hasPlayed(g, pid, cricket = false) {
  if (cricket) { const c = ckOf(g, pid); return !!c && c.sum.darts > 0; }
  return statsOf(g, pid).played > 0;
}

// k : clé de la tuile ; ind : fiche indicateur (infos.js) ou null ; term : clé du glossaire ; fmt : format de la valeur (avg : 1
// décimale, int : entier, pct : pourcentage, dec2 : 2 décimales) ; dir : 1 plus haut = mieux, -1 plus bas = mieux ; eps : écart
// « égal » ; word : le chiffre dans la phrase de progression (jamais le libellé de la tuile : un nom n'apparaît qu'une fois) ;
// val(partie, joueur) → nombre ou null ; sameStart : l'habitude ne compte que les parties du même départ.
const X01_TILES = [
  { k: 'average', ind: 'average', term: 'average', fmt: 'avg', dir: 1, eps: 0.05, word: 'la moyenne', val: (g, pid) => statsOf(g, pid).average },
  { k: 'bestVisit', ind: 'bestVisit', term: 'bestVisit', fmt: 'int', dir: 1, eps: 0.05, word: 'ta plus forte volée', val: (g, pid) => { const s = statsOf(g, pid); return s.darts ? s.bestVisit : null; } },
  { k: 'doubleHitRate', ind: 'doubles', term: 'doubleHitRate', fmt: 'pct', dir: 1, eps: 0.005, word: 'les doubles', val: (g, pid) => statsOf(g, pid).doubleHitRate },
  { k: 'tripleRate', ind: 'triples', term: 'tripleRate', fmt: 'pct', dir: 1, eps: 0.005, word: 'les triples', val: (g, pid) => statsOf(g, pid).tripleRate },
  { k: 'dartsToFinish', ind: null, term: 'dartsToFinish', fmt: 'fin', dir: -1, eps: 0.05, word: 'la rapidité de finition', val: dartsToFinish, sameStart: true },
  { k: 'checkoutRate', ind: 'checkout', term: 'checkoutRate', fmt: 'pct', dir: 1, eps: 0.005, word: 'la finition', val: (g, pid) => statsOf(g, pid).checkoutRate },
];

// Cricket : l'état est calculé une fois par partie ; par joueur, les manches jouées (au moins une volée) et gagnées.
const ckOf = (g, pid) => {
  const e = entry(g);
  if (e.ckState === undefined) { try { e.ckState = computeCricket(g.config, g.darts); } catch (err) { e.ckState = null; } }
  const s = e.ckState;
  const p = g.config.players.indexOf(pid);
  if (!s || p < 0) return null;
  if (!e.ck.has(pid)) {
    const mine = s.legs.map(l => ({ won: l.winner === p, darts: l.visits.filter(v => v.player === p).reduce((n, v) => n + v.darts.length, 0) })).filter(l => l.darts > 0);
    e.ck.set(pid, { s, p, sum: cricketSummary(s, p), legsPlayed: mine.length, wonDarts: mine.filter(l => l.won).map(l => l.darts) });
  }
  return e.ck.get(pid);
};
const ckWonBy = (g, pid) => { const c = ckOf(g, pid); return c && !g.abandoned && c.s.status === 'finished' && c.s.winner === c.p; };
const ckFinished = (g, pid) => { const c = ckOf(g, pid); return !!c && !g.abandoned && c.s.status === 'finished'; };
// Marques et fléchettes pour finir se comparent PAR MANCHE (moyenne par manche jouée / gagnée) et seulement aux parties de même
// mode et de même nombre de manches : 42 marques en 2 manches ne sont pas « mieux » que 21 marques en une.
const ckKind = g => { try { const c = normalizeCricket(g.config); return `${c.mode}|${c.legsToWin}`; } catch (err) { return null; } };
const sameKind = (g, x) => ckKind(g) === ckKind(x);
const CRICKET_TILES = [
  { k: 'mpr', ind: 'mpr', term: 'mpr', fmt: 'dec2', dir: 1, eps: 0.05, word: 'le rythme', val: (g, pid) => { const c = ckOf(g, pid); return c && c.sum.darts ? c.sum.mpr : null; } },
  { k: 'marks', ind: 'ckMarks', term: 'marks', fmt: 'fin', dir: 1, eps: 0.05, word: 'le nombre de marques', same: sameKind, val: (g, pid) => { const c = ckOf(g, pid); return c && c.sum.darts ? c.sum.marks / c.legsPlayed : null; } },
  { k: 'ckBestVisit', ind: 'ckBest', term: 'ckBestVisit', fmt: 'int', dir: 1, eps: 0.05, word: 'ta plus forte volée', val: (g, pid) => { const c = ckOf(g, pid); return c && c.sum.darts ? c.sum.best : null; } },
  { k: 'dartsToFinish', ind: null, term: 'dartsToFinish', fmt: 'fin', dir: -1, eps: 0.05, word: 'la rapidité de finition', same: sameKind, val: (g, pid) => { const c = ckOf(g, pid); return c && c.wonDarts.length ? c.wonDarts.reduce((a, b) => a + b, 0) / c.wonDarts.length : null; } },
  // Victoire : valeur 100 % / 0 % de CETTE partie, habitude = taux de victoire de ses parties terminées ; ni mieux ni moins bien.
  { k: 'ckWon', ind: 'ckWon', term: 'won', fmt: 'win', dir: 0, eps: 0, word: 'la victoire', wide: true, val: (g, pid) => (ckFinished(g, pid) ? (ckWonBy(g, pid) ? 1 : 0) : null) },
];
// Cricket en solo (lot D, revue) : pas d'adversaire, donc pas de victoire : la tuile dit si la partie est allée au bout.
const CRICKET_SOLO_TILES = CRICKET_TILES.map(t => (t.k === 'ckWon'
  ? { k: 'ckDone', ind: null, term: 'gameDone', fmt: 'done', dir: 0, eps: 0, word: 'la fin de partie', wide: true, val: (g, pid) => { const c = ckOf(g, pid); return c && c.sum.darts ? (ckFinished(g, pid) ? 1 : 0) : null; } }
  : t));

// Lot D2 (maquette 05c) : le résumé d'une partie SOLO (séance X01 de l'entraînement) a 10 tuiles : les 6 d'une partie, la pire volée, les
// busts (avec leur coût en points annulés), les volées à 100 et plus, et les 9 premières fléchettes. Mêmes calculs que pour une partie.
const bustPoints = (g, pid) => {
  const s = stateOf(g), p = g.config.players.indexOf(pid);
  return s && p >= 0 ? s.visits.filter(v => v.player === p && v.bust).reduce((n, v) => n + v.darts.reduce((k, d) => k + pointsOf(d), 0), 0) : 0;
};
const X01_SOLO_TILES = [
  X01_TILES[0],
  { k: 'first9', ind: 'first9', term: 'first9', fmt: 'avg', dir: 1, eps: 0.05, word: 'tes 9 premières fléchettes', val: (g, pid) => statsOf(g, pid).first9 },
  X01_TILES[1],
  { k: 'worstVisit', ind: 'worstVisit', term: 'worstVisit', fmt: 'int', dir: 1, eps: 0.05, word: 'ta pire volée', val: (g, pid) => statsOf(g, pid).worstVisit },
  X01_TILES[4],
  { k: 'busts', ind: 'busts', term: 'busts', fmt: 'int', dir: -1, eps: 0.05, word: 'les busts', val: (g, pid) => (statsOf(g, pid).darts ? statsOf(g, pid).busts : null),
    extra: (g, pid) => (statsOf(g, pid).busts ? `${bustPoints(g, pid)} pts` : null) },
  X01_TILES[2],
  X01_TILES[3],
  { ...X01_TILES[5], extra: (g, pid) => { const s = statsOf(g, pid); return s.checkoutChances ? `${s.checkouts}/${s.checkoutChances}` : null; } },
  { k: 'tons', ind: 'tons', term: 'tons', fmt: 'int', dir: 1, eps: 0.05, word: 'les grosses volées', val: (g, pid) => { const s = statsOf(g, pid); return s.darts ? s.ton + s.ton40 + s.max : null; } },
];

/** Phrase de progression en clair, d'après les tuiles comparées ; `third` : à la 3e personne (joueur affiché autre que le profil principal). */
export function progressPhrase(tiles, { third = false } = {}) {
  const cmp = tiles.filter(t => t.dir !== 0 && t.value !== null);
  if (!cmp.length) return '';
  if (!cmp.some(t => t.habit !== null)) return 'Première partie de ce genre : pas encore d\'habitude pour comparer.';
  const say = w => (third ? w.replace(/^ta /, 'sa ') : w);
  const rows = cmp.map(t => ({ short: say(t.word), state: t.sense === 'mieux' ? 'better' : t.sense === 'moins' ? 'worse' : null }));
  const line = summaryLine(rows);
  if (!line) return `Une partie dans ${third ? 'son' : 'ton'} habitude.`;
  const up = rows.some(r => r.state === 'better'), down = rows.some(r => r.state === 'worse');
  return `${up && !down ? 'Belle progression. ' : down && !up ? 'Partie en retrait. ' : ''}${line}`;
}

/** Carte des impacts { 1…20: [s, d, t], 25: [25, 50, 0], miss, total } à partir de fléchettes. */
export function segmentsOf(darts) {
  const seg = { total: 0, miss: 0 };
  for (let i = 1; i <= 20; i++) seg[i] = [0, 0, 0];
  seg[25] = [0, 0, 0];
  for (const d of darts) {
    seg.total += 1;
    if (!d.segment) seg.miss += 1;
    else if (seg[d.segment]) seg[d.segment][d.multiplier - 1] += 1;
  }
  return seg;
}

function build(defs, g, pid, history) {
  const start = g.config.startScore;
  const before = previousGames(history, pid, { exclude: [g.id], eveningId: g.soiree || null });
  return defs.map(def => {
    const value = def.val(g, pid);
    const pool = def.sameStart ? before.filter(x => x.config.startScore === start) : def.same ? before.filter(x => def.same(g, x)) : before;
    const hab = def.fmt === 'win'
      ? (() => { const done = before.filter(x => ckFinished(x, pid)); return done.length ? done.filter(x => ckWonBy(x, pid)).length / done.length : null; })()
      : def.fmt === 'done' // solo : part des parties précédentes menées jusqu'au bout
        ? (() => { const played = before.filter(x => def.val(x, pid) !== null); return played.length ? played.filter(x => def.val(x, pid) === 1).length / played.length : null; })()
      : habit(pool.map(x => { try { return def.val(x, pid); } catch (e) { return null; } }));
    const c = compare(value, hab, def.dir || 1, def.eps);
    return { k: def.k, ind: def.ind, term: def.term, fmt: def.fmt, dir: def.dir, wide: !!def.wide, word: def.word, extra: def.extra ? def.extra(g, pid) : null, value, habit: c.habit, delta: c.delta, sense: def.dir && !g.abandoned ? c.sense : null }; // partie abandonnée : valeurs et habitude, jamais de flèche
  });
}

/**
 * Résumé d'une partie X01 pour `pid` : { cricket: false, pid, played, won, abandoned, visits, darts, tiles, phrase, segments }.
 * `history` : les parties X01 connues (la partie elle-même et la soirée en cours en sont écartées pour l'habitude).
 */
export function x01Summary(g, pid, history = [], { third = false, solo = false } = {}) {
  const st = statsOf(g, pid);
  let visits = 0;
  const s = stateOf(g); // null : partie illisible
  if (s) { const p = g.config.players.indexOf(pid); visits = s.visits.filter(v => v.player === p).length; }
  const tiles = build(solo ? X01_SOLO_TILES : X01_TILES, g, pid, history);
  return { cricket: false, pid, played: st.played > 0, won: gameWinner(g) === pid, abandoned: !!g.abandoned, visits, darts: st.darts, tiles, phrase: g.abandoned ? '' : progressPhrase(tiles, { third }), segments: st.segments };
}

/** Résumé d'une partie de Cricket pour `pid` (même forme ; `history` : les parties de Cricket connues). */
export function cricketSummaryOf(g, pid, history = [], { third = false, solo = false } = {}) {
  const c = ckOf(g, pid);
  const tiles = build(solo ? CRICKET_SOLO_TILES : CRICKET_TILES, g, pid, history);
  const mine = c ? c.s.visits.filter(v => v.player === c.p).flatMap(v => v.darts) : [];
  return { cricket: true, pid, played: !!c && c.sum.darts > 0, won: ckWonBy(g, pid), abandoned: !!g.abandoned, visits: c ? c.s.visits.filter(v => v.player === c.p).length : 0, darts: c ? c.sum.darts : 0,
    tiles, phrase: g.abandoned ? '' : progressPhrase(tiles, { third }), segments: segmentsOf(mine) };
}
