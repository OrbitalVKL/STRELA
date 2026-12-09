// Strela — résumé d'une partie (refonte des stats, lot C2, 0.27.3, maquette 04). JS pur, sans DOM.
// Pour UN joueur d'UNE partie : six tuiles (X01) ou cinq (Cricket), chacune comparée à son habitude (engine/habit.js : moyenne
// de ses parties PRÉCÉDENTES, hors soirée en cours), la phrase de progression en clair (engine/evolution.js › summaryLine) et
// les impacts de la partie pour la carte de chaleur. Les libellés viennent du glossaire (engine/glossary.js).
import { gameState, playerStats, gameWinner } from './stats.js';
import { computeCricket, cricketSummary } from './cricket.js';
import { habit, previousGames, compare } from './habit.js';
import { summaryLine } from './evolution.js';

/** Fléchettes pour finir (X01) : fléchettes du joueur dans la manche qu'il a gagnée (moyenne par manche gagnée s'il y en a plusieurs) ; null s'il n'a pas gagné de manche. */
export function dartsToFinish(g, pid) {
  let state;
  try { state = gameState(g); } catch (e) { return null; }
  const p = g.config.players.indexOf(pid);
  if (p < 0) return null;
  const mine = state.legs.filter(l => l.winner === p).map(l => l.visits.filter(v => v.player === p).reduce((n, v) => n + v.darts.length, 0));
  return mine.length ? mine.reduce((a, b) => a + b, 0) / mine.length : null;
}

// k : clé de la tuile ; ind : fiche indicateur (infos.js) ou null ; term : clé du glossaire ; fmt : format de la valeur (avg : 1
// décimale, int : entier, pct : pourcentage, dec2 : 2 décimales) ; dir : 1 plus haut = mieux, -1 plus bas = mieux ; eps : écart
// « égal » ; word : le chiffre dans la phrase de progression (jamais le libellé de la tuile : un nom n'apparaît qu'une fois) ;
// val(partie, joueur) → nombre ou null ; sameStart : l'habitude ne compte que les parties du même départ.
const X01_TILES = [
  { k: 'average', ind: 'average', term: 'average', fmt: 'avg', dir: 1, eps: 0.05, word: 'la moyenne', val: (g, pid) => playerStats([g], pid).average },
  { k: 'bestVisit', ind: 'bestVisit', term: 'bestVisit', fmt: 'int', dir: 1, eps: 0.05, word: 'ta plus forte volée', val: (g, pid) => { const s = playerStats([g], pid); return s.darts ? s.bestVisit : null; } },
  { k: 'doubleHitRate', ind: 'doubles', term: 'doubleHitRate', fmt: 'pct', dir: 1, eps: 0.005, word: 'les doubles', val: (g, pid) => playerStats([g], pid).doubleHitRate },
  { k: 'tripleRate', ind: 'triples', term: 'tripleRate', fmt: 'pct', dir: 1, eps: 0.005, word: 'les triples', val: (g, pid) => playerStats([g], pid).tripleRate },
  { k: 'dartsToFinish', ind: null, term: 'dartsToFinish', fmt: 'avg', dir: -1, eps: 0.05, word: 'la rapidité de finition', val: dartsToFinish, sameStart: true },
  { k: 'checkoutRate', ind: 'checkout', term: 'checkoutRate', fmt: 'pct', dir: 1, eps: 0.005, word: 'la finition', val: (g, pid) => playerStats([g], pid).checkoutRate },
];

const ckOf = (g, pid) => {
  try {
    const s = computeCricket(g.config, g.darts);
    const p = g.config.players.indexOf(pid);
    return p < 0 ? null : { s, p, sum: cricketSummary(s, p) };
  } catch (e) { return null; }
};
const ckWonBy = (g, pid) => { const c = ckOf(g, pid); return c && !g.abandoned && c.s.status === 'finished' && c.s.winner === c.p; };
const ckFinished = (g, pid) => { const c = ckOf(g, pid); return !!c && !g.abandoned && c.s.status === 'finished'; };
const CRICKET_TILES = [
  { k: 'mpr', ind: 'mpr', term: 'mpr', fmt: 'dec2', dir: 1, eps: 0.05, word: 'le rythme', val: (g, pid) => { const c = ckOf(g, pid); return c && c.sum.darts ? c.sum.mpr : null; } },
  { k: 'marks', ind: 'ckMarks', term: 'marks', fmt: 'int', dir: 1, eps: 0.05, word: 'le nombre de marques', val: (g, pid) => { const c = ckOf(g, pid); return c && c.sum.darts ? c.sum.marks : null; } },
  { k: 'ckBestVisit', ind: 'ckBest', term: 'ckBestVisit', fmt: 'int', dir: 1, eps: 0.05, word: 'ta plus forte volée', val: (g, pid) => { const c = ckOf(g, pid); return c && c.sum.darts ? c.sum.best : null; } },
  { k: 'dartsToFinish', ind: null, term: 'dartsToFinish', fmt: 'avg', dir: -1, eps: 0.05, word: 'la rapidité de finition', val: (g, pid) => { const c = ckOf(g, pid); return c && ckWonBy(g, pid) ? c.sum.darts : null; } },
  // Victoire : valeur 100 % / 0 % de CETTE partie, habitude = taux de victoire de ses parties terminées ; ni mieux ni moins bien.
  { k: 'ckWon', ind: 'ckWon', term: 'won', fmt: 'win', dir: 0, eps: 0, word: 'la victoire', wide: true, val: (g, pid) => (ckFinished(g, pid) ? (ckWonBy(g, pid) ? 1 : 0) : null) },
];

/** Phrase de progression en clair, d'après les tuiles comparées. */
export function progressPhrase(tiles) {
  const cmp = tiles.filter(t => t.dir !== 0 && t.value !== null);
  if (!cmp.length) return '';
  if (!cmp.some(t => t.habit !== null)) return 'Première partie de ce genre : pas encore d\'habitude pour comparer.';
  const rows = cmp.map(t => ({ short: t.word, state: t.sense === 'mieux' ? 'better' : t.sense === 'moins' ? 'worse' : null }));
  const line = summaryLine(rows);
  if (!line) return 'Une partie dans ton habitude.';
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
    const pool = def.sameStart ? before.filter(x => x.config.startScore === start) : before;
    const hab = def.fmt === 'win'
      ? (() => { const done = before.filter(x => ckFinished(x, pid)); return done.length ? done.filter(x => ckWonBy(x, pid)).length / done.length : null; })()
      : habit(pool.map(x => { try { return def.val(x, pid); } catch (e) { return null; } }));
    const c = compare(value, hab, def.dir || 1, def.eps);
    return { k: def.k, ind: def.ind, term: def.term, fmt: def.fmt, dir: def.dir, wide: !!def.wide, word: def.word, value, habit: c.habit, delta: c.delta, sense: def.dir ? c.sense : null };
  });
}

/**
 * Résumé d'une partie X01 pour `pid` : { cricket: false, pid, played, won, abandoned, visits, darts, tiles, phrase, segments }.
 * `history` : les parties X01 connues (la partie elle-même et la soirée en cours en sont écartées pour l'habitude).
 */
export function x01Summary(g, pid, history = []) {
  const st = playerStats([g], pid);
  let visits = 0;
  try { const s = gameState(g); const p = g.config.players.indexOf(pid); visits = s.visits.filter(v => v.player === p).length; } catch (e) { /* partie illisible */ }
  const tiles = build(X01_TILES, g, pid, history);
  return { cricket: false, pid, played: st.played > 0, won: gameWinner(g) === pid, abandoned: !!g.abandoned, visits, darts: st.darts, tiles, phrase: g.abandoned ? '' : progressPhrase(tiles), segments: st.segments };
}

/** Résumé d'une partie de Cricket pour `pid` (même forme ; `history` : les parties de Cricket connues). */
export function cricketSummaryOf(g, pid, history = []) {
  const c = ckOf(g, pid);
  const tiles = build(CRICKET_TILES, g, pid, history);
  const mine = c ? c.s.visits.filter(v => v.player === c.p).flatMap(v => v.darts) : [];
  return { cricket: true, pid, played: !!c && c.sum.darts > 0, won: ckWonBy(g, pid), abandoned: !!g.abandoned, visits: c ? c.s.visits.filter(v => v.player === c.p).length : 0, darts: c ? c.sum.darts : 0,
    tiles, phrase: g.abandoned ? '' : progressPhrase(tiles), segments: segmentsOf(mine) };
}
