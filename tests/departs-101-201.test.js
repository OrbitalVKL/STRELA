// Départs 101 et 201 (0.27.1) : moteur, configurations acceptées, sauvegarde, anciennes parties, filtre « départ ».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeState, START_SCORES, X01Error, EVENTS } from '../src/engine/x01.js';
import { suggestCheckout } from '../src/engine/checkout.js';
import { playerStats, filterByStart } from '../src/engine/stats.js';
import { cleanGame } from '../src/engine/training.js';
import { trainingRecord } from '../src/data/db.js';
import { makeBackup, parseBackup, importPlan } from '../src/data/backup.js';
import { createRoom } from '../src/engine/online.js';
import { ds } from './helpers.js';

const cfg = (startScore, over = {}) => ({ startScore, outMode: 'double', legsToWin: 1, players: ['A', 'B'], ...over });

test('les cinq départs sont acceptés, les autres refusés', () => {
  assert.deepEqual([...START_SCORES], [101, 201, 301, 501, 701]);
  for (const s of START_SCORES) assert.equal(computeState(cfg(s)).remaining[0], s);
  assert.throws(() => computeState(cfg(401)), X01Error);
  assert.throws(() => computeState(cfg(501, { starts: [101, 401] })), X01Error);
  assert.deepEqual(computeState(cfg(501, { starts: [101, 201] })).remaining, [101, 201]);
});

test('101 : fini en une volée (T20 T11 D4 = 60 + 33 + 8), le moteur propose la finition', () => {
  const s = computeState(cfg(101), ds('T20 T11 D4'));
  assert.equal(s.status, 'finished');
  assert.equal(s.winner, 0);
  assert.ok(suggestCheckout(101, 'double', 3), 'finition en trois fléchettes depuis 101');
});

test('101 : bust (reste 1 ou négatif) puis 201 fini en deux volées', () => {
  // 101 − T20 − S20 = 21 ; D20 (40) dépasse : bust, la volée ne compte pas
  const b = computeState(cfg(101, { players: ['A'] }), ds('T20 S20 D20'));
  assert.equal(b.remaining[0], 101, 'bust : retour au reste du début de volée');
  const s = computeState(cfg(201, { outMode: 'single' }), ds('T20 T20 T20  0 0 0  T7'));
  assert.equal(s.status, 'finished');
});

test('stats : moyenne des 9 premières sur une partie courte, sans division par zéro', () => {
  const g = { id: 'g', startedAt: 1, endedAt: 2, config: cfg(101, { players: ['A'] }), darts: ds('T20 T11 D4'), validated: 3, abandoned: false };
  const st = playerStats([g], 'A');
  assert.equal(st.first9, 101 / 3 * 3);
  assert.equal(st.won, 1);
  const vide = playerStats([{ ...g, darts: [] }], 'A');
  assert.equal(vide.first9, null);
  assert.equal(vide.average, null);
});

test('filterByStart : parties et séances, TOUS = tout', () => {
  const mk = (id, s) => ({ id, config: cfg(s) });
  const L = [mk('a', 101), mk('b', 201), mk('c', 501), mk('d', 101), { id: 'k', config: { game: 'cricket', players: ['A'] } }, { id: 's', game: { startScore: 201 } }];
  assert.deepEqual(filterByStart(L, 101).map(g => g.id), ['a', 'd']);
  assert.deepEqual(filterByStart(L, '201').map(g => g.id), ['b', 's']);
  assert.equal(filterByStart(L, 'tous').length, 6);
  assert.equal(filterByStart(L, null).length, 6);
  assert.equal(filterByStart(L, 701).length, 0);
  assert.notEqual(filterByStart(L, null), L, 'copie');
});

test('entraînement X01 solo : départ 101 / 201 gardé, inconnu = 501', () => {
  assert.equal(cleanGame('x01', { startScore: 101 }).startScore, 101);
  assert.equal(cleanGame('x01', { startScore: '201' }).startScore, 201);
  assert.equal(cleanGame('x01', { startScore: 401 }).startScore, 501);
  const r = trainingRecord({ id: 't', startedAt: 1, endedAt: 2, player: 'p', mode: 'jeu', exercise: 'x01', game: { startScore: 101, outMode: 'double', legs: 1 }, darts: ds('T20 T11 D4') });
  assert.equal(r.game.startScore, 101);
});

test('en ligne : salon à 101', () => {
  const room = createRoom({ code: 'ABCDE', hostPeer: 'h', hostPlayer: 'p', setup: { startScore: 101 } });
  assert.equal(room.setup.startScore, 101);
});

test('sauvegarde : aller-retour d\'une partie à 101 et d\'une ancienne à 301', () => {
  const G = [
    { id: 'g1', startedAt: 1000, endedAt: 2000, config: cfg(101), darts: ds('T20 T11 D4'), validated: 3, abandoned: false },
    { id: 'g2', startedAt: 3000, endedAt: 4000, config: cfg(301), darts: ds('T20 T20 T20'), validated: 3, abandoned: true },
  ];
  const local = { players: [], games: G, current: null, display: {}, lastSetup: { players: [], startScore: 201, outMode: 'double', legsToWin: 1 } };
  const b = parseBackup(JSON.stringify(makeBackup(local)));
  const plan = importPlan({ players: [], games: [], current: null, display: {}, lastSetup: null }, b, 'replace');
  assert.deepEqual(plan.state.games.map(g => g.config.startScore), [101, 301]);
  assert.equal(plan.state.lastSetup.startScore, 201);
});
