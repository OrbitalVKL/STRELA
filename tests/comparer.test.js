// Comparer deux joueurs (0.31.0, docs/comparer.md) : src/engine/compare.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ds, cfg, winLeg } from './helpers.js';
import { comparePlayers, gapText, duelOf, makeRow, COMPARE_FAMILIES } from '../src/engine/compare.js';
import { finishLegs } from '../src/engine/resume.js';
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
  assert.equal(flat.length, 18, 'le nombre de parties n\'est plus un critère (déjà dans les cases joueur)');
  assert.ok(!flat.some(r => r.key === 'played'));
  for (const r of flat) assert.equal(r.label, label(r.key));
  assert.equal(flat.find(r => r.key === 'offRate').dir, -1);
});

test('gagnant selon le sens, écart, score et critères décidés', () => {
  const r = comparePlayers({ games: [g1, g2, g3], a: 'A', b: 'B' });
  const avg = row(r, 'average');
  assert.equal(avg.winner, 'a');
  assert.ok(Math.abs(avg.gap - Math.abs(Math.round(avg.a * 10) - Math.round(avg.b * 10)) / 10) < 1e-12, 'écart sur les valeurs arrondies');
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
  assert.deepEqual(only.families.map(x => x.key), ['cricket']);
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
  assert.equal(row(r, 'tonsPerGame').a, ind.tons / ind.played);
  assert.equal(row(r, 'bustsPerGame').a, ind.bustsPerGame);
  assert.equal(row(r, 'bestVisit').a, ind.bestVisit.value);
  assert.equal(row(r, 'bestAverage').a, ind.bestAverage.value);
  assert.equal(row(r, 'bestFinish').a, ind.bestFinish.value);
  assert.equal(row(r, 'shortestLeg').a, ind.shortestLeg.value);
  assert.equal(row(r, 'offRate').a, ind.offRate);
  assert.equal(row(r, 'winRate').a, st.won / st.finished);
});

test('gapText : décimal, pourcentage (en %), entier, sans gagnant', () => {
  assert.equal(gapText({ winner: 'a', gap: 6.14, fmt: 'dec1' }, 'Michel', 'Guillaume'), 'M. +6,1');
  assert.equal(gapText({ winner: 'b', gap: 0.09, fmt: 'pct' }, 'Michel', 'Guillaume'), 'G. +9 %');
  assert.equal(gapText({ winner: 'a', gap: 0.01, fmt: 'pct' }, 'Michel', 'Guillaume'), 'M. +1 %', '% invariable');
  assert.equal(gapText({ winner: 'a', gap: 12, fmt: 'int' }, 'Michel', 'Guillaume'), 'M. +12');
  assert.equal(gapText({ winner: null, gap: 3, fmt: 'int' }, 'Michel', 'Guillaume'), '');
  assert.equal(gapText({ winner: 'a', gap: 1.5, fmt: 'dec1' }, 'Marc', 'Michel'), 'Mar +1,5', 'même initiale : trois lettres');
  // moins = mieux (0.35.1) : l'écart porte le signe moins ; plus = mieux ou sans sens : plus
  assert.equal(gapText({ winner: 'a', gap: 0.8, fmt: 'dec1', dir: -1 }, 'Guillaume', 'Mathilde'), 'G. −0,8');
  assert.equal(gapText({ winner: 'a', gap: 0.04, fmt: 'pct', dir: -1 }, 'Guillaume', 'Mathilde'), 'G. −4 %');
  assert.equal(gapText({ winner: 'b', gap: 6.1, fmt: 'dec1', dir: 1 }, 'Guillaume', 'Mathilde'), 'M. +6,1');
  assert.equal(makeRow({ key: 'bustsPerGame', label: 'x', dir: -1, fmt: 'dec1' }, 1.2, 2.0).dir, -1, 'la ligne porte son sens');
});

// ------------------------------------------------------------------ relecture du 09/12
test('2. le duel suit le filtre de départ : parties de 301 seulement, départ 501 → pas de duel ; départ « cricket » → pas de duel', () => {
  assert.ok(comparePlayers({ games: [g1, g2, g3], a: 'A', b: 'B', start: 301 }).duel);
  assert.equal(comparePlayers({ games: [g1, g2, g3], a: 'A', b: 'B', start: 501 }).duel, null);
  assert.equal(comparePlayers({ games: [g1, g2, g3], ckGames: [ck1], a: 'A', b: 'B', start: 'cricket' }).duel, null);
  assert.equal(duelOf([g1, g2, g3], 'A', 'B', 301).games.length, 3);
  assert.equal(duelOf([g1, g2, g3], 'A', 'B', 501), null);
});

test('4. courbe d\'un ami : le point ouvre la partie, pas une soirée', () => {
  const s1 = x01('s1', 1000, 'T20 T20 T20  S20 S20 S20', 0);
  s1.soiree = 'soirée-x';
  const solo2 = { id: 's2', startedAt: 1000 + 86400000 * 3, config: cfg({ startScore: 301, players: ['A', 'C'] }), darts: ds('T20 T20 T20  S1 S1 S1'), abandoned: false };
  const mine = comparePlayers({ games: [s1, solo2], a: 'A', b: 'B', friendA: true });
  assert.ok(mine.curve.a.every(p => p.href.startsWith('#/partie/')), 'ami : jamais #/soiree/');
  const loc = comparePlayers({ games: [s1], a: 'A', b: 'B' });
  assert.match(loc.curve.a[0].href, /^#\/(soiree|partie)\//);
  assert.ok(comparePlayers({ games: [s1], a: 'A', b: 'B', friendB: true }).curve.b.every(p => p.href.startsWith('#/partie/')));
});

test('arrondi : égalité et gagnant décidés sur la valeur affichée', () => {
  assert.equal(makeRow({ fmt: 'dec1', dir: 1 }, 40.04, 40.01).winner, null, '40,0 et 40,0');
  const w = makeRow({ fmt: 'dec1', dir: 1 }, 40.06, 40.04);
  assert.equal(w.winner, 'a', '40,1 contre 40,0 : l\'écart affiché est 0,1');
  assert.ok(Math.abs(w.gap - 0.1) < 1e-12, 'écart sur les valeurs arrondies, pas 0,02');
  assert.equal(makeRow({ fmt: 'pct', dir: 1 }, 0.4204, 0.4249).winner, null, '42 % et 42 %');
  const p = makeRow({ fmt: 'pct', dir: -1 }, 0.43, 0.4249);
  assert.equal(p.winner, 'b');
  assert.ok(Math.abs(p.gap - 0.01) < 1e-12);
  assert.equal(makeRow({ fmt: 'int', dir: 1 }, 100, 100).winner, null);
});

test('fléchettes pour finir : total des manches gagnées ÷ manches gagnées (pas une moyenne de moyennes)', () => {
  // Partie 1 : A gagne 2 manches (meilleure des 3) ; partie 2 : A gagne une manche, plus lentement.
  const c1 = cfg({ startScore: 301, players: ['A', 'B'], legsToWin: 2 });
  let d1 = winLeg(c1, ds('T20 T20 T20 0 0 0'), 0);
  d1 = winLeg(c1, d1, 0);
  const p1 = { id: 'd1', startedAt: 1, config: c1, darts: d1, abandoned: false };
  const c2 = cfg({ startScore: 301, players: ['A', 'B'] });
  const p2 = { id: 'd2', startedAt: 2, config: c2, darts: winLeg(c2, ds('S1 S1 S1 0 0 0 S1 S1 S1 0 0 0'), 0), abandoned: false };
  const f1 = finishLegs(p1, 'A'), f2 = finishLegs(p2, 'A');
  assert.equal(f1.legs, 2);
  assert.equal(f2.legs, 1);
  const pooled = (f1.darts + f2.darts) / (f1.legs + f2.legs);
  const meanOfMeans = (f1.darts / f1.legs + f2.darts) / 2;
  assert.notEqual(pooled, meanOfMeans, 'prémisse : les deux calculs diffèrent');
  const r = comparePlayers({ games: [p1, p2], a: 'A', b: 'B', start: 301 });
  assert.equal(row(r, 'dartsToFinish').a, pooled);
});

// ------------------------------------------------------------------ entraînement comparé (0.32.0)
import { compareTraining, sessionsPerWeek, trainingSessionCount } from '../src/engine/compare.js';
import { exerciseSessions, aimOf } from '../src/engine/statsentrainement.js';
import { soloPool, indicatorsOf } from '../src/engine/statssolo.js';

const DAY = 86400000;
const NOON = new Date(2026, 11, 1, 12, 0, 0).getTime();
const hit20 = { segment: 20, multiplier: 1 }, off5 = { segment: 5, multiplier: 1 }, off0 = { segment: 0, multiplier: 1 };
const trn = (id, at, player, exercise, n, extra = {}) => ({ id, startedAt: at, endedAt: at + 600000, player, setId: 's', mode: 'coach', exercise,
  darts: Array.from({ length: 9 }, (_, i) => (i < n ? hit20 : i === 8 ? off0 : off5)), ...extra });
const soloX01 = (id, at, player, darts) => ({ id, startedAt: at, endedAt: at + 900000, player, setId: 's', mode: 'jeu', exercise: 'x01', game: { startScore: 301, outMode: 'double', legs: 1 }, darts });
const tt = [
  trn('a1', NOON - 6 * DAY, 'A', 'groupement', 7), trn('a2', NOON - 3 * DAY, 'A', 'groupement', 8), trn('a3', NOON - 2 * DAY, 'A', 'bull', 2),
  trn('b1', NOON - 5 * DAY, 'B', 'groupement', 3), trn('b2', NOON - 1 * DAY, 'B', 'groupement', 4), trn('b3', NOON - 1 * DAY, 'B', 'horloge', 5),
  trn('b4', NOON - 9 * DAY, 'B', 'groupement', 9, { excluded: true }), // mise de côté : jamais comptée
  soloX01('sa', NOON - 2 * DAY, 'A', ds('T20 T20 T20  T20 T20 T20  S20 S20 S20')),
  soloX01('sb', NOON - 1 * DAY, 'B', ds('S20 S20 S20  S20 S20 S20')),
];
const trow = (res, fam, key) => res.families.find(f => f.key === fam).rows.find(r => r.key === key);
const cmpT = (over = {}) => compareTraining({ trainings: tt, a: 'A', b: 'B', filters: {}, now: NOON, ...over });

test('entraînement : seuls les exercices faits par les deux sont comparés', () => {
  const r = cmpT();
  assert.ok(!r.families.some(x => x.key === 'exercises'), 'un seul exercice commun : pas d\'agrégat');
  // Bull (A seul) et Tour de l'horloge (B seul) n'entrent pas : seulement le groupement.
  const a = aimOf(exerciseSessions(tt, 'A', {}, { now: NOON }).filter(s => s.exercise === 'groupement'));
  const b = aimOf(exerciseSessions(tt, 'B', {}, { now: NOON }).filter(s => s.exercise === 'groupement'));
  assert.equal(trow(r, 'ex-groupement', 'hitRate').a, a.rate);
  assert.equal(trow(r, 'ex-groupement', 'hitRate').b, b.rate);
  assert.equal(b.n, 2, 'la séance de B mise de côté n\'est pas comptée');
  assert.deepEqual(r.families.filter(x => x.key.startsWith('ex-')).map(x => x.key), ['ex-groupement'], 'une famille par exercice commun');
  assert.equal(r.families.find(x => x.key === 'ex-groupement').title, 'GROUPEMENT');
});

test('entraînement : précision et groupement en cm, sens ↓ (le plus petit gagne)', () => {
  const r = cmpT();
  const p = trow(r, 'ex-groupement', 'precision');
  const a = aimOf(exerciseSessions(tt, 'A', {}, { now: NOON }).filter(s => s.exercise === 'groupement'));
  const b = aimOf(exerciseSessions(tt, 'B', {}, { now: NOON }).filter(s => s.exercise === 'groupement'));
  assert.equal(p.fmt, 'cm');
  assert.equal(p.dir, -1);
  assert.ok(Math.abs(p.a - a.prec / 10) < 1e-9 && Math.abs(p.b - b.prec / 10) < 1e-9);
  assert.equal(p.winner, Math.round(p.a * 10) < Math.round(p.b * 10) ? 'a' : Math.round(p.a * 10) > Math.round(p.b * 10) ? 'b' : null);
  assert.equal(trow(r, 'ex-groupement', 'hitRate').winner, 'a', 'dans la cible : sens ↑');
  assert.equal(gapText({ winner: 'a', gap: 1.5, fmt: 'cm' }, 'Alice', 'Bob'), 'A. +1,5 cm');
});

test('entraînement : X01 solo = les indicateurs des parties solo', () => {
  const r = cmpT();
  const ia = indicatorsOf(soloPool(tt, 'A', {}, { kind: 'x01', now: NOON }), 'x01', 'A');
  const ib = indicatorsOf(soloPool(tt, 'B', {}, { kind: 'x01', now: NOON }), 'x01', 'B');
  assert.ok(ia.average > ib.average);
  assert.equal(trow(r, 'x01', 'average').a, ia.average);
  assert.equal(trow(r, 'x01', 'average').b, ib.average);
  assert.equal(trow(r, 'x01', 'average').winner, 'a');
  assert.ok(!r.families.some(f => f.key === 'cricket'), 'pas de Cricket solo : pas de famille');
});

test('entraînement : séances mises de côté exclues, période appliquée', () => {
  assert.equal(trainingSessionCount(tt, 'B', {}, NOON), 2, 'b4 exclue : les jours de b1 et de b2, b3, sb');
  assert.equal(trainingSessionCount(tt, 'B', { period: '7j' }, NOON), 2);
  assert.equal(trainingSessionCount(tt, 'A', { period: '7j' }, NOON), 3);
  const week = cmpT({ filters: { period: '7j' } });
  const hr = exerciseSessions(tt, 'A', { period: '7j' }, { now: NOON }).filter(s => s.exercise === 'groupement');
  assert.equal(hr.length, 2, 'a1 (6 jours) reste dans les 7 jours');
  const narrow = cmpT({ filters: { period: { from: NOON - 4 * DAY, to: NOON } } });
  assert.equal(trow(narrow, 'ex-groupement', 'hitRate').a, 8 / 9, 'seule la séance du jour -3 de A reste');
});

test('entraînement : séances par semaine (séances ÷ semaines de la période)', () => {
  // 7 jours = 1 semaine : A a 3 jours (a1, a2, a3/sa le même jour -2) => 3 séances
  assert.equal(sessionsPerWeek(tt, 'A', { period: '7j' }, NOON), 3);
  assert.ok(Math.abs(sessionsPerWeek(tt, 'A', { period: '30j' }, NOON) - 3 / (30 / 7)) < 1e-9);
  // « tout » : de la première séance (6 jours avant) à maintenant : moins d'une semaine => une semaine au moins
  assert.equal(sessionsPerWeek(tt, 'A', {}, NOON), 3);
  // 14 jours de recul : 2 semaines
  const old = [trn('o1', NOON - 14 * DAY, 'A', 'bull', 3), trn('o2', NOON - 7 * DAY, 'A', 'bull', 3)];
  assert.equal(sessionsPerWeek(old, 'A', {}, NOON), 1);
  assert.equal(sessionsPerWeek(old, 'Z', {}, NOON), null, 'aucune séance : pas de valeur');
  const r = cmpT({ filters: { period: '30j' } });
  assert.equal(trow(r, 'rhythm', 'sessionsPerWeek').dir, 1);
  assert.equal(trow(r, 'rhythm', 'sessionsPerWeek').fmt, 'dec1');
});

test('entraînement : un joueur sans séance, courbe, forme du résultat', () => {
  const r = cmpT({ b: 'Z' });
  assert.equal(r.b.sessions, 0);
  assert.equal(r.curve.kind, null);
  const full = cmpT();
  assert.deepEqual(Object.keys(full).sort(), ['a', 'b', 'curve', 'decided', 'families', 'score', 'space', 'x01Start']);
  assert.equal(full.a.sessions, 3);
  assert.equal(full.b.sessions, 2);
  assert.equal(full.curve.kind, 'prec');
  assert.ok(full.curve.a.every(p => p.href.startsWith('#/entrainement/seance/')));
  assert.equal(full.decided, full.score[0] + full.score[1]);
});

// Corrections de relecture (0.32.0)
test('entraînement : un seul exercice commun, pas de famille EXERCICES, score sans doublon', () => {
  const t = [trn('a1', NOON - 3 * DAY, 'A', 'groupement', 8), trn('b1', NOON - 2 * DAY, 'B', 'groupement', 3)];
  const r = compareTraining({ trainings: t, a: 'A', b: 'B', filters: {}, now: NOON });
  assert.ok(!r.families.some(f => f.key === 'exercises'));
  const f = r.families.find(x => x.key === 'ex-groupement');
  assert.ok(f && !f.detail);
  assert.deepEqual(r.score, [3, 0]);
  assert.equal(r.decided, 3);
});

test('entraînement : plusieurs exercices communs, l\'agrégat compte, les exercices en détail non', () => {
  const t = [trn('a1', NOON - 3 * DAY, 'A', 'groupement', 8), trn('b1', NOON - 2 * DAY, 'B', 'groupement', 3),
    trn('a2', NOON - 3 * DAY, 'A', 'bull', 8), trn('b2', NOON - 2 * DAY, 'B', 'bull', 3)];
  const r = compareTraining({ trainings: t, a: 'A', b: 'B', filters: {}, now: NOON });
  const agg = r.families.find(f => f.key === 'exercises');
  assert.ok(agg && !agg.detail);
  const det = r.families.filter(f => f.key.startsWith('ex-'));
  assert.equal(det.length, 2);
  assert.ok(det.every(f => f.detail === true && f.score[0] + f.score[1] > 0), 'résumé « a – b » gardé');
  assert.deepEqual(r.score, agg.score, 'seul l\'agrégat compte (ni X01 ni Cricket ici)');
});

test('entraînement : le départ unique du X01 solo est remonté (x01Start)', () => {
  assert.equal(cmpT().x01Start, 301);
  assert.equal(cmpT({ b: 'Z' }).x01Start, 301);
  const t = [soloX01('s1', NOON - DAY, 'A', ds('S20 S20 S20')), { ...soloX01('s2', NOON - DAY, 'B', ds('S20 S20 S20')), game: { startScore: 501, outMode: 'double', legs: 1 } }];
  assert.equal(compareTraining({ trainings: t, a: 'A', b: 'B', now: NOON }).x01Start, null, 'départs différents : rien');
});

test('entraînement : pas de régularité quand la durée retenue vaut une semaine', () => {
  const has = r => r.families.some(f => f.key === 'rhythm');
  assert.ok(!has(cmpT({ filters: { period: '7j' } })), '7 jours');
  assert.ok(!has(cmpT({ filters: { period: { from: NOON - 5 * DAY, to: NOON } } })), 'plage de moins d\'une semaine');
  assert.ok(!has(cmpT()), '« tout » depuis moins d\'une semaine');
  assert.ok(has(cmpT({ filters: { period: '30j' } })), '30 jours : montrée');
});

test('entraînement : la courbe de précision ne compte que les exercices communs', () => {
  const r = cmpT();
  // A a fait groupement (a1, a2) et bull (a3) ; seul le groupement est commun : 2 points pour A, pas 3.
  assert.equal(r.curve.kind, 'prec');
  assert.equal(r.curve.a.length, 2);
});
