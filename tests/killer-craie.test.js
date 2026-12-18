// Killer règles 2 (0.38.0, docs/killer-craie.md) : un non-killer donne sans rien perdre ; ANNULER d'un SUIVANT.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeKiller, normalizeKiller, previewKiller, undoKillerDarts, KillerError } from '../src/engine/killer.js';
import { ds } from './helpers.js';

const cfg2 = (players = ['A', 'B', 'C']) => ({ game: 'killer', players, rules: 2 });
const DRAW3 = '20 19 18';

test('règles : rules 2 gardé, valeurs inconnues refusées, ancien format inchangé', () => {
  assert.equal(normalizeKiller(cfg2()).rules, 2);
  assert.equal(normalizeKiller({ game: 'killer', players: ['A', 'B'] }).rules, undefined);
  assert.equal(normalizeKiller({ game: 'killer', players: ['A', 'B'], rules: 1 }).rules, undefined);
  assert.throws(() => normalizeKiller({ game: 'killer', players: ['A', 'B'], rules: 3 }), KillerError);
});

test('règles 2 : pas killer sur le numéro d\'un autre = il lui donne, sans rien perdre', () => {
  const s = computeKiller(cfg2(), ds(`${DRAW3} D20 D19`));
  assert.deepEqual(s.lives, [2, 2, 0]);
  const e = s.visit.effects[1];
  assert.equal(e.kind, 'give');
  assert.equal(e.target, 1);
  assert.equal(e.delta, 2);
  assert.equal(e.selfDelta, 0);
  assert.equal(s.stats[0].selfLost, 0);
  assert.equal(s.stats[1].gained, 2);
  // règles 1 sur les mêmes fléchettes : vol (A perd 2)
  const old = computeKiller({ game: 'killer', players: ['A', 'B', 'C'] }, ds(`${DRAW3} D20 D19`));
  assert.equal(old.visit.effects[1].kind, 'steal');
  assert.deepEqual(old.lives, [0, 2, 0]);
});

test('règles 2 : seul un killer fait perdre des vies, élimination à −1', () => {
  // A : T20 (3, killer) puis S18 : C passe à −1
  const s = computeKiller(cfg2(), ds(`${DRAW3} T20 18`));
  assert.equal(s.visit.effects[1].kind, 'hit');
  assert.equal(s.out[2], true);
  // un non-killer ne fait jamais descendre personne
  const t = computeKiller(cfg2(), ds(`${DRAW3} 0 0 0 T19 T19 T19`));
  assert.ok(t.lives.every(v => v >= 0));
});

test('aperçu de la fléchette sans l\'enregistrer', () => {
  const d = ds(`${DRAW3} T20`);
  const e = previewKiller(cfg2(), d, { segment: 19, multiplier: 2 });
  assert.equal(e.kind, 'hit');
  assert.equal(e.delta, -2);
  assert.equal(computeKiller(cfg2(), d).lives[1], 0);
  assert.equal(previewKiller(cfg2(), ds('20'), { segment: 19, multiplier: 1 }), null);
});

test('ANNULER : un SUIVANT entier, sinon une fléchette', () => {
  const c = cfg2();
  // A : D20 puis SUIVANT (2 ratés) → ANNULER retire les 2 ratés
  let d = ds(`${DRAW3} D20 0 0`);
  assert.deepEqual(undoKillerDarts(c, d), ds(`${DRAW3} D20`));
  // SUIVANT dès la 1re fléchette : 3 ratés retirés
  d = ds(`${DRAW3} 0 0 0`);
  assert.deepEqual(undoKillerDarts(c, d), ds(DRAW3));
  // fléchette normale
  d = ds(`${DRAW3} D20 19`);
  assert.deepEqual(undoKillerDarts(c, d), ds(`${DRAW3} D20`));
  // les ratés d'une volée précédente ne sont pas touchés
  d = ds(`${DRAW3} 0 0 0 19 0 0`);
  assert.deepEqual(undoKillerDarts(c, d), ds(`${DRAW3} 0 0 0 19`));
  // tirage : une fléchette à la fois
  d = ds('20 0');
  assert.deepEqual(undoKillerDarts(c, d), ds('20'));
});

test('ANNULER en règles 1 : une fléchette à la fois, même des ratés', () => {
  const c1 = { game: 'killer', players: ['A', 'B', 'C'] };
  const d = ds(`${DRAW3} D20 0 0`);
  assert.deepEqual(undoKillerDarts(c1, d), ds(`${DRAW3} D20 0`));
});
