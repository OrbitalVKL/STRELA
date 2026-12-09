// Comparer deux joueurs (0.31.0, docs/comparer.md) : src/engine/compare.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ds, cfg, winLeg } from './helpers.js';
import { comparePlayers, gapText, COMPARE_FAMILIES } from '../src/engine/compare.js';
import { playerStats } from '../src/engine/stats.js';
import { x01Indicators, x01Sources } from '../src/engine/indicators.js';
import { label } from '../src/engine/glossary.js';

// Partie X01 en 301 : A et B lancent une première volée, puis `winner` (rang) finit, l'autre rate.
function x01(id, at, first, winner, over = {}) {
  const config = cfg({ startScore: 301, players: ['A', 'B'], ...over });
  return { id, startedAt: at, config, darts: winLeg(config, ds(first), winner), abandoned: false };
}
const g1 = x01('g1', 1000, 'T20 T20 T20  S20 S20 S20', 0); // A 180 puis B 60 ; A gagne
const g2 = x01('g2', 2000, 'S20 S20 S20  T20 T20 T20', 1); // B gagne
const g3 = x01('g3', 3000, 'T20 T20 T20  S20 S20 S20', 0);
const solo = { id: 'g4', startedAt: 4000, config: cfg({ startScore: 501, players: ['A', 'C'] }), darts: ds('T20 T20 T20 T19 T19 T19'), abandoned: false };
const ckAt = (id, at, darts) => ({ id, startedAt: at, config: { game: 'cricket', players: ['A', 'B'], mode: 'sans', legsToWin: 1 }, darts: ds(darts), abandoned: false });
const ck1 = ckAt('c1', 5000, 'T20 T19 T18  S20 S20 S20');
const names = rows => rows.map(r => r.key);
const row = (res, key) => res.families.flatMap(f => f.rows).find(r => r.key === key);

test('les familles suivent la spécification et les libellés viennent du glossaire', () => {
  assert.deepEqual(COMPARE_FAMILIES.map(f => f.key), ['score', 'finish', 'precision', 'busts', 'records', 'results', 'cricket']);
  const flat = COMPARE_FAMILIES.flatMap(f => f.rows);
  assert.equal(flat.length, 19);
  for (const r of flat) assert.equal(r.label, label(r.key));
  assert.equal(flat.find(r => r.key === 'offRate').dir, -1);
  assert.equal(flat.find(r => r.key === 'played').dir, 0);
});

test('gagnant selon le sens, écart, score et critères décidés', () => {
  const r = comparePlayers({ games: [g1, g2, g3], a: 'A', b: 'B' });
  const avg = row(r, 'average');
  assert.equal(avg.winner, 'a');
  assert.ok(Math.abs(avg.gap - Math.abs(avg.a - avg.b)) < 1e-12);
  assert.equal(avg.dir, 1);
  assert.equal(avg.fmt, 'dec1');
  // B perd plus d'ailleurs : sens ↓ (plus bas = mieux)
  const off = row(r, 'offRate');
  assert.equal(off.dir, -1);
  assert.equal(off.winner, off.a < off.b ? 'a' : off.a > off.b ? 'b' : null);
  const wins = r.families.flatMap(f => f.rows).filter(x => x.winner);
  assert.equal(r.score[0], wins.filter(x => x.winner === 'a').length);
  assert.equal(r.score[1], wins.filter(x => x.winner === 'b').length);
  assert.equal(r.decided, r.score[0] + r.score[1]);
  assert.ok(r.decided > 0);
  assert.deepEqual(r.families.reduce((s, f) => [s[0] + f.score[0], s[1] + f.score[1]], [0, 0]), r.score);
});

test('sens ↓ : le plus petit gagne (busts par partie)', () => {
  // 301 : A reste à 41 après 260, puis T20 fait bust ; B ne bust pas
  const config = cfg({ startScore: 301, players: ['A', 'B'] });
  const g = { id: 'b1', startedAt: 10, config, darts: ds('T20 T20 T20  S20 S20 S20  T20 T20 T20  S1 S1 S1'), abandoned: false };
  const r = comparePlayers({ games: [g], a: 'A', b: 'B' });
  const st = playerStats([g], 'A');
  assert.equal(st.busts, 1, 'prémisse : A a un bust');
  const b = row(r, 'bustsPerGame');
  assert.equal(b.a, 1);
  assert.equal(b.b, 0);
  assert.equal(b.winner, 'b');
  assert.equal(b.gap, 1);
  const loss = row(r, 'bustAvgLoss');
  assert.ok(loss.a > 0, 'la moyenne sans bust dépasse la vraie moyenne');
  assert.equal(loss.b, 0);
  assert.equal(loss.winner, 'b');
});

test('bustAvgLoss = moyenne sans les volées bust moins la vraie moyenne (calcul à la main)', () => {
  const config = cfg({ startScore: 301, players: ['A', 'B'] });
  const g = { id: 'b2', startedAt: 10, config, darts: ds('T20 T20 T20  S20 S20 S20  T20 T20 T20  S1 S1 S1'), abandoned: false };
  const r = comparePlayers({ games: [g], a: 'A', b: 'B' });
  // A : 180 (3 fl.) puis un bust à la 2e fléchette (2 fl. à 0) : vraie moyenne 180 ÷ 5 × 3 = 108, sans bust 180 → perte 72
  assert.ok(Math.abs(row(r, 'bustAvgLoss').a - 72) < 1e-9);
});

test('égalité : pas de gagnant ; sens 0 : jamais de gagnant', () => {
  const r = comparePlayers({ games: [g1], a: 'A', b: 'A' });
  assert.ok(r.families.flatMap(f => f.rows).every(x => x.winner === null));
  assert.equal(r.decided, 0);
  assert.deepEqual(r.score, [0, 0]);
  const r2 = comparePlayers({ games: [g1, g2, g3], a: 'A', b: 'B' });
  const played = row(r2, 'played');
    assert.equal(played.winner, null);
  const eq = comparePlayers({ games: [g1, g2], a: 'A', b: 'B' });
  assert.equal(row(eq, 'played').a, 2);
  assert.equal(row(eq, 'played').winner, null);
});

test('ligne omise quand les deux valeurs manquent, famille omise quand vide', () => {
  const r = comparePlayers({ games: [g1], a: 'A', b: 'B' });
  assert.ok(!names(r.families.flatMap(f => f.rows)).includes('dartsToFinish'), 'départ « tous » : pas de fléchettes pour finir');
  const none = comparePlayers({ games: [], a: 'A', b: 'B' });
  assert.deepEqual(none.families, []);
  assert.equal(none.duel, null);
  // B n'a jamais gagné de manche ni fini : shortestLeg et bestFinish absents de B mais présents chez A -> ligne gardée, winner null
  const sl = row(r, 'shortestLeg');
  assert.ok(sl.a !== null && sl.b === null);
  assert.equal(sl.winner, null);
  assert.equal(sl.gap, null);
  // personne n'a de partie en commun avec C : A seul, ligne gardée avec valeur absente
  const r3 = comparePlayers({ games: [solo], a: 'B', b: 'C' });
  assert.ok(r3.families.flatMap(f => f.rows).every(x => x.a === null));
});

test('ensemble seulement : les parties sans l\'un des deux sont écartées', () => {
  const all = comparePlayers({ games: [g1, solo], a: 'A', b: 'B' });
  const tog = comparePlayers({ games: [g1, solo], a: 'A', b: 'B', together: true });
  assert.equal(all.a.played, 2);
  assert.equal(tog.a.played, 1);
  assert.equal(tog.b.played, 1);
  const st = playerStats([g1], 'A');
  assert.equal(row(tog, 'average').a, st.average);
});

test('départ précis : fléchettes pour finir présent ; autre départ : parties écartées', () => {
  const r = comparePlayers({ games: [g1, g2, g3, solo], a: 'A', b: 'B', start: 301 });
  const d = row(r, 'dartsToFinish');
  assert.ok(d, 'présent');
  assert.equal(d.dir, -1);
  assert.ok(d.a > 0 && d.b > 0);
  assert.equal(d.winner, d.a < d.b ? 'a' : d.a > d.b ? 'b' : null);
  assert.equal(r.a.played, 3, 'la partie en 501 est écartée');
  const r501 = comparePlayers({ games: [g1, solo], a: 'A', b: 'C', start: 501 });
  assert.equal(r501.a.played, 1);
  assert.equal(r501.b.played, 1);
});

test('le départ du handicap est lu joueur par joueur', () => {
  const config = cfg({ startScore: 501, players: ['A', 'B'], starts: [301, 501] });
  const g = { id: 'h1', startedAt: 10, config, darts: ds('T20 T20 T20  T20 T20 T20'), abandoned: false };
  const r = comparePlayers({ games: [g], a: 'A', b: 'B', start: 301 });
  assert.equal(r.a.played, 1, 'A part à 301');
  assert.equal(r.b.played, 0, 'B part à 501');
});

test('Cricket : famille présente seulement si l\'un en a joué ; départ « cricket » : résultats et Cricket seuls', () => {
  const none = comparePlayers({ games: [g1], a: 'A', b: 'B' });
  assert.ok(!none.families.some(f => f.key === 'cricket'));
  const r = comparePlayers({ games: [g1], ckGames: [ck1], a: 'A', b: 'B' });
  const f = r.families.find(x => x.key === 'cricket');
  assert.ok(f);
  assert.equal(row(r, 'mpr').a, 9);
  assert.equal(row(r, 'mpr').b, 3);
  assert.equal(row(r, 'mpr').winner, 'a');
  assert.equal(row(r, 'ckBestVisit').a, 9);
  const only = comparePlayers({ games: [g1], ckGames: [ck1], a: 'A', b: 'B', start: 'cricket' });
  assert.deepEqual(only.families.map(x => x.key), ['results', 'cricket']);
  assert.equal(only.a.x01Played, 0);
  // un seul des deux a joué au Cricket : famille gardée
  const ckC = { ...ck1, id: 'c2', config: { ...ck1.config, players: ['A', 'C'] } };
  assert.ok(comparePlayers({ games: [], ckGames: [ckC], a: 'A', b: 'B' }).families.some(x => x.key === 'cricket'));
});

test('taux de victoire au Cricket : abandons exclus ; taux de victoire = X01 + Cricket', () => {
  const win = ds('T20 T19 T18  0 0 0  T17 T16 T15  0 0 0  25 25 25');
  const done = ckAt('c3', 6000, '');
  done.darts = win;
  const r = comparePlayers({ games: [g1], ckGames: [done, ck1], a: 'A', b: 'B' });
  const ck = row(r, 'ckWinRate');
  assert.equal(ck.a, 1, 'A gagne sa seule partie terminée (l\'autre, non finie, ne compte pas)');
  assert.equal(ck.b, 0);
  assert.equal(ck.winner, 'a');
  assert.equal(row(r, 'winRate').a, 1, 'une partie X01 et une partie de Cricket, toutes deux gagnées');
});

test('duel : null sans partie ensemble, sinon le face-à-face', () => {
  assert.equal(comparePlayers({ games: [solo], a: 'A', b: 'B' }).duel, null);
  const r = comparePlayers({ games: [g1, g2, g3, solo], a: 'A', b: 'B' });
  assert.equal(r.duel.won, 2);
  assert.equal(r.duel.lost, 1);
  assert.equal(r.duel.games.length, 3);
});

test('courbe : une moyenne par séance, par joueur', () => {
  const day = 86400000 * 3;
  const late = x01('g9', 1000 + day, 'T20 T20 T20  S20 S20 S20', 0);
  const r = comparePlayers({ games: [g1, late], a: 'A', b: 'B' });
  assert.equal(r.curve.a.length, 2);
  assert.equal(r.curve.b.length, 2);
  assert.ok(r.curve.a[0].at < r.curve.a[1].at);
  assert.equal(r.curve.a[0].avg, playerStats([g1], 'A').average);
});

test('mêmes valeurs que playerStats et x01Indicators sur les mêmes parties', () => {
  const games = [g1, g2, g3];
  const r = comparePlayers({ games, a: 'A', b: 'B' });
  const st = playerStats(games, 'A');
  const ind = x01Indicators(x01Sources('p', { games }, 'A'), 'A');
  assert.equal(row(r, 'average').a, st.average);
  assert.equal(row(r, 'first9').a, st.first9);
  assert.equal(row(r, 'checkoutRate').a, st.checkoutRate);
  assert.equal(row(r, 'tripleRate').a, st.tripleRate);
  assert.equal(row(r, 'doubleHitRate').a, st.doubleHitRate);
  assert.equal(row(r, 'tonsPerGame').a, (st.ton + st.ton40 + st.max) / st.played);
  assert.equal(row(r, 'bustsPerGame').a, st.busts / st.played);
  assert.equal(row(r, 'bestVisit').a, ind.bestVisit.value);
  assert.equal(row(r, 'bestAverage').a, ind.bestAverage.value);
  assert.equal(row(r, 'bestFinish').a, ind.bestFinish.value);
  assert.equal(row(r, 'shortestLeg').a, ind.shortestLeg.value);
  assert.equal(row(r, 'offRate').a, ind.offRate);
  assert.equal(row(r, 'winRate').a, st.won / st.finished);
});

test('gapText : décimal, pourcentage (en points), entier, sans gagnant', () => {
  assert.equal(gapText({ winner: 'a', gap: 6.14, fmt: 'dec1' }, 'Michel', 'Guillaume'), 'M. +6,1');
  assert.equal(gapText({ winner: 'b', gap: 0.09, fmt: 'pct' }, 'Michel', 'Guillaume'), 'G. +9 pts');
  assert.equal(gapText({ winner: 'a', gap: 12, fmt: 'int' }, 'Michel', 'Guillaume'), 'M. +12');
  assert.equal(gapText({ winner: null, gap: 3, fmt: 'int' }, 'Michel', 'Guillaume'), '');
  assert.equal(gapText({ winner: 'a', gap: 1.5, fmt: 'dec1' }, 'Marc', 'Michel'), 'Mar +1,5', 'même initiale : trois lettres');
});
