// Stats › Parties (lot C1) : chiffres clés, comparaison de la dernière séance à l'habitude, regroupement en séances, courbe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ds } from './helpers.js';
import { keyFigures, groupSessions, sessionAverages } from '../src/engine/statsparties.js';
import { applyFilters } from '../src/engine/statsfilter.js';

const DAY = 86400000;
const cfg = { startScore: 301, outMode: 'double', legsToWin: 1, players: ['A', 'B'] };
// A lance 3 fléchettes puis B rate ses 3 : une volée de A par tour.
const x01 = (id, at, text, over = {}) => ({ id, startedAt: at, endedAt: at + 600e3, config: cfg, darts: ds(text), ...over });
const T0 = Date.UTC(2026, 0, 1, 12);
const fig = (list, k) => list.find(f => f.k === k);
const run = (games, ckGames = [], start = 'tous') => keyFigures({ games, ckGames, habitGames: games, habitCkGames: ckGames, pid: 'A', start });

test('meilleure volée : la dernière séance (60) contre l\'habitude des séances d\'avant (40) → mieux', () => {
  const games = [];
  for (let i = 0; i < 100; i++) games.push(x01(`g${i}`, T0 + i * DAY, 'S20 S20 0 0 0 0'));
  games.push(x01('dernière', T0 + 100 * DAY, 'S20 S20 S20 0 0 0'));
  const f = fig(run(games), 'bestVisit');
  assert.equal(f.last, 60);
  assert.equal(f.habit, 40);
  assert.equal(f.delta, 20);
  assert.equal(f.sense, 'mieux');
  assert.equal(f.value, 60, 'la tuile garde la valeur de la période');
});

test('meilleure volée : un vieux record ne donne plus un « mieux » à une mauvaise dernière séance', () => {
  const games = [x01('vieux', T0, 'S20 S20 S20 0 0 0')];
  for (let i = 1; i < 11; i++) games.push(x01(`g${i}`, T0 + i * DAY, 'S20 S20 0 0 0 0'));
  games.push(x01('dernière', T0 + 11 * DAY, 'S10 S10 0 0 0 0'));
  const f = fig(run(games), 'bestVisit');
  assert.equal(f.value, 60, 'record de la période');
  assert.equal(f.last, 20);
  assert.equal(f.sense, 'moins');
});

test('habitude : la séance affichée et ce qui la suit en sont exclus, une seule séance donne « pas d\'habitude »', () => {
  const g = x01('seule', T0, 'S20 S20 S20 0 0 0');
  const f = fig(run([g]), 'average');
  assert.equal(f.habit, null);
  assert.equal(f.sense, null);
  assert.equal(f.last, f.value);
});

test('les sommes (fléchettes, parties) se comparent par séance, sans flèche', () => {
  const ck = (id, at, n) => ({ id, startedAt: at, endedAt: at + 1000, config: { game: 'cricket', players: ['A', 'B'], mode: 'sans', legsToWin: 1 }, abandoned: true,
    darts: Array.from({ length: n }, () => ({ segment: 20, multiplier: 1 })) });
  const games = [ck('c1', T0, 6), ck('c2', T0 + DAY, 6), ck('c3', T0 + 2 * DAY, 9)];
  const figs = run([], games, 'cricket');
  assert.deepEqual(figs.map(f => f.k), ['mpr', 'ckWon', 'ckMarks', 'ckDarts', 'ckPlayed', 'ckBest']);
  const d = fig(figs, 'ckDarts');
  assert.equal(d.value, 12, 'les fléchettes de A seul (les volées de B ne comptent pas)');
  assert.equal(d.last, 6);
  assert.equal(d.habit, 3);
  assert.equal(d.sense, null, 'ni mieux ni pire');
  assert.equal(fig(figs, 'ckPlayed').last, 1);
  assert.notEqual(fig(figs, 'mpr').value, null);
});

test('Victoires : X01 + Cricket sans filtre de départ, X01 seul avec un départ', () => {
  const games = [x01('x1', T0, 'S20 S20 S20 0 0 0')];
  const ck = [{ id: 'c1', startedAt: T0 + DAY, endedAt: T0 + DAY + 1000, config: { game: 'cricket', players: ['A', 'B'], mode: 'sans', legsToWin: 1 }, abandoned: true, darts: [{ segment: 20, multiplier: 3 }, { segment: 20, multiplier: 1 }, { segment: 19, multiplier: 1 }] }];
  const tous = fig(run(games, ck, 'tous'), 'won');
  const x = fig(run(games, [], 301), 'won');
  assert.ok(tous.tally && x.tally);
  assert.equal(tous.tally.abandoned, 2, 'le Cricket abandonné compte dans la tuile « tous »');
  assert.equal(x.tally.abandoned, 1, 'avec un départ : le X01 seul');
});

test('groupSessions : soirée ou jour décalé de 6 h ; courbe : soirée → soirée, ami → première partie, jour → première partie', () => {
  const night = Date.UTC(2026, 2, 7, 23, 30);
  const games = [
    x01('a', night, 'S20 S20 S20 0 0 0', { soiree: 'soi-1' }),
    x01('b', night + 3 * 3600e3, 'S20 S20 S20 0 0 0'),   // 02:30 : encore la même soirée-jour
    x01('c', night + DAY, 'S10 S10 S10 0 0 0'),
  ];
  const sessions = groupSessions(games, 'A');
  assert.equal(sessions.length, 3, 'a (soirée), b (jour de la veille décalé, seul), c');
  const pts = sessionAverages(sessions, 'A');
  assert.equal(pts.find(p => p.firstId === 'a').href, '#/soiree/soi-1');
  assert.equal(pts.find(p => p.firstId === 'c').href, '#/partie/c');
  const friend = sessionAverages(sessions, 'A', { friend: true });
  assert.equal(friend.find(p => p.firstId === 'a').href, '#/partie/a');
});

test('filtres : habitude gardée avec le départ et la source, sans la période', () => {
  const games = [x01('o', T0, 'S20 S20 S20 0 0 0', { online: true }), x01('l', T0 + DAY, 'S20 S20 S20 0 0 0')];
  const h = applyFilters(games, [], { period: 'tout', start: 301, source: 'enligne' }, 'A');
  assert.deepEqual(h.games.map(g => g.id), ['o']);
});
