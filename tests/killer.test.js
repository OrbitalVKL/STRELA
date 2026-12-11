import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeKiller, normalizeKiller, isKiller, KillerError, killerRanking, MAX_KILLER_PLAYERS } from '../src/engine/killer.js';
import { ds } from './helpers.js';

const cfg = (players = ['A', 'B']) => ({ game: 'killer', players });
// A = 20, B = 19, C = 18 : tirage
const DRAW2 = '20 19';
const DRAW3 = '20 19 18';
const run = (s, players) => computeKiller(cfg(players || (s.startsWith(DRAW3) ? ['A', 'B', 'C'] : ['A', 'B'])), ds(s));

test('configuration', () => {
  assert.equal(MAX_KILLER_PLAYERS, 8);
  assert.ok(isKiller({ config: { game: 'killer' } }));
  assert.ok(!isKiller({ config: { game: 'cricket' } }));
  assert.throws(() => normalizeKiller(cfg(['A'])), KillerError);
  assert.throws(() => normalizeKiller(cfg(['A', 'A'])), KillerError);
  assert.throws(() => normalizeKiller({ game: 'x01', players: ['A', 'B'] }), KillerError);
  assert.throws(() => normalizeKiller(cfg(Array.from({ length: 9 }, (_, i) => `p${i}`))), KillerError);
  assert.ok(Object.isFrozen(normalizeKiller(cfg())));
});

test('tirage : pris, bull, hors cible, relance', () => {
  let s = run('T20');
  assert.equal(s.phase, 'draw');
  assert.deepEqual(s.numbers, [20, null]);
  assert.equal(s.drawCurrent, 1);
  s = run('T20 20 25 50 0 19');
  assert.deepEqual(s.drawLog.map(l => [l.player, l.ok, l.reason]), [[0, true, null], [1, false, 'taken'], [1, false, 'bull'], [1, false, 'bull'], [1, false, 'miss'], [1, true, null]]);
  assert.equal(s.drawLog[1].owner, 0);
  assert.equal(s.phase, 'play');
  assert.equal(s.currentPlayer, 0);
  assert.equal(s.dartNumber, 1);
  assert.equal(s.drawCurrent, null);
  assert.deepEqual(s.numbers, [20, 19]);
});

test('gain sans plafond, devenir killer puis retomber', () => {
  let s = run(`${DRAW2} 20 D20 0`);
  assert.equal(s.lives[0], 3);
  assert.equal(s.killer[0], true);
  assert.equal(s.currentPlayer, 1);
  assert.equal(s.visits[0].effects[1].kind, 'gain');
  // B joue, puis A killer sur son numéro perd
  s = run(`${DRAW2} 20 D20 0 0 0 0 20 0 0`);
  assert.equal(s.lives[0], 2);
  assert.equal(s.killer[0], false);
  assert.equal(s.visits[2].effects[0].kind, 'self');
  assert.equal(s.stats[0].selfLost, 1);
  assert.equal(s.stats[0].gained, 3);
  assert.equal(s.stats[0].killerVisits, 1);
  // 2 + D = 4 sans plafond
  s = run(`${DRAW2} 20 20 0 0 0 0 D20 0 0`);
  assert.equal(s.lives[0], 4);
});

test('killer touche un autre et l\'élimine', () => {
  // A killer (3 vies), B à 0 : A touche 19 → B à -1, éliminé, la partie finit
  const s = run(`${DRAW2} T20 0 0 0 0 0 19`);
  assert.equal(s.lives[1], -1);
  assert.equal(s.out[1], true);
  assert.equal(s.status, 'finished');
  assert.equal(s.winner, 0);
  assert.equal(s.phase, 'finished');
  assert.equal(s.stats[0].taken, 1);
  assert.equal(s.stats[1].outBy, 0);
  assert.equal(s.stats[1].outRound, 2);
  assert.equal(s.lastEvent, 'match_won');
  assert.equal(s.dartNumber, null);
  assert.deepEqual(s.order, [0, 1]);
  assert.deepEqual(killerRanking(s), [{ player: 0, place: 1 }, { player: 1, place: 2 }]);
  assert.equal(s.visits.at(-1).effects[0].eliminated[0], 1);
});

test('non-killer touche un autre : il perd, l\'autre gagne, élimination du lanceur', () => {
  let s;
  // A joue 0 0 0, B touche 20 (numéro de A) : B -1 éliminé, A +1, volée de B close
  s = run(`${DRAW3} 0 0 0 20`);
  assert.equal(s.lives[1], -1);
  assert.equal(s.lives[0], 1);
  assert.equal(s.out[1], true);
  assert.equal(s.visits[1].effects[0].kind, 'steal');
  assert.equal(s.visits[1].darts.length, 1);
  assert.equal(s.stats[1].outBy, 1);
  assert.equal(s.stats[1].selfLost, 1);
  assert.equal(s.stats[0].gained, 1);
  assert.equal(s.currentPlayer, 2);
  assert.equal(s.round, 1);
  // C, puis A : B est sauté et le tour change
  s = run(`${DRAW3} 0 0 0 20 0 0 0`);
  assert.equal(s.currentPlayer, 0);
  assert.equal(s.round, 2);
  s = run(`${DRAW3} 0 0 0 20 0 0 0 0 0 0`);
  assert.equal(s.currentPlayer, 2);
  assert.equal(s.dartNumber, 1);
});

test('numéro d\'un éliminé : rien ; volée ouverte', () => {
  const s = run(`${DRAW3} 0 0 0 20 0 0 0 0 0 0 19`);
  assert.equal(s.lastEvent, 'dart');
  assert.equal(s.visit.effects[0].kind, 'none');
  assert.equal(s.visit.player, 2);
  assert.equal(s.dartNumber, 2);
  assert.equal(s.lives[1], -1);
});

test('victoire au milieu d\'une volée, fléchette après la fin refusée', () => {
  const s = run(`${DRAW2} 0 0 0 20`);
  assert.equal(s.status, 'finished');
  assert.equal(s.winner, 0);
  assert.equal(s.currentPlayer, 0);
  assert.throws(() => run(`${DRAW2} 0 0 0 20 0`), e => e instanceof KillerError && e.code === 'OVER');
  assert.throws(() => computeKiller(cfg(), [{ segment: 21, multiplier: 1 }]), e => e.code === 'DART');
});

test('classement à trois : gagnant puis éliminations inverses', () => {
  // A gagne des vies, B s'élimine en volant, puis C s'élimine en volant : A gagne
  const s = run(`${DRAW3} 0 0 0 20 0 0 0 0 0 0 20`);
  assert.equal(s.winner, 0);
  assert.deepEqual(s.order, [0, 2, 1]);
  assert.deepEqual(killerRanking(s).map(r => r.place), [1, 2, 3]);
  assert.equal(s.stats[2].outBy, 2);
});

test('killer : touche un autre sans l\'éliminer, taken cumulé', () => {
  // B gagne 3 vies, A 3 vies ; A killer touche 19 → B passe à 0 sans être éliminé
  const s = run(`${DRAW2} T20 0 0 T19 0 0 D19`);
  assert.equal(s.lives[1], 1);
  assert.equal(s.stats[0].taken, 2);
  assert.equal(s.stats[1].selfLost, 0);
  assert.equal(s.visit.effects[0].kind, 'hit');
  assert.equal(s.visit.effects[0].delta, -2);
  assert.equal(s.visit.effects[0].target, 1);
});
