// Lot B : le Cricket entre dans le classement et la soirée (moteur seulement ; l'affichage vient au lot C).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { g1, g2, g3, ck1, ck2 } from './stats-reference.fixtures.js';
import { rankPlayers } from '../src/engine/ranking.js';
import { soireeModel } from '../src/engine/soiree.js';

test('rankPlayers : victoires X01 + Cricket, abandons hors du taux, MPR', () => {
  const rows = rankPlayers([g1, g2, g3], [ck1, ck2]);
  const a = rows.find(r => r.id === 'A'), b = rows.find(r => r.id === 'B');
  // A : gagne g1 et ck1 ; B : gagne g2 ; g3 et ck2 abandonnées pour les deux
  assert.equal(a.won, 2); assert.equal(b.won, 1);
  assert.equal(a.played, 5); assert.equal(a.abandoned, 2); assert.equal(a.finished, 3);
  assert.ok(Math.abs(a.winRate - 2 / 3) < 1e-9);
  assert.ok(Math.abs(b.winRate - 1 / 3) < 1e-9);
  assert.deepEqual(rows.map(r => r.id), ['A', 'B']);
  assert.deepEqual({ played: a.cricket.played, won: a.cricket.won }, { played: 2, won: 1 });
  assert.ok(Math.abs(a.cricket.mpr - 30 / 11 * 3) < 1e-9);
  assert.equal(b.cricket.played, 1, 'la volée ouverte de ck2 ne compte pas : B n\'a que ck1');
  assert.ok(Math.abs(b.cricket.mpr - 1.5) < 1e-9);
});

test('rankPlayers : un joueur seulement au Cricket est classé', () => {
  const only = { ...ck1, id: 'ck9', config: { ...ck1.config, players: ['C', 'D'] } };
  const rows = rankPlayers([g1], [only]);
  assert.deepEqual(rows.map(r => r.id).sort(), ['A', 'B', 'C', 'D']);
  assert.equal(rows.find(r => r.id === 'C').won, 1);
  assert.equal(rows.find(r => r.id === 'C').x01.played, 0);
});

test('soireeModel : accepte les parties de Cricket et en tire un classement commun', () => {
  const m = soireeModel([g1, g2], id => id, [ck1]);
  assert.equal(m.rows.length, 2, 'les rangées X01 ne changent pas');
  assert.deepEqual(m.ranking.map(r => [r.id, r.won]), [['A', 2], ['B', 1]]);
  assert.equal(soireeModel([g1, g2]).ranking.length, 2, 'sans Cricket : le classement X01 seul');
});
