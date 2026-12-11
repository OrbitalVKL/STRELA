// Ordre « tiré au sort » en soirée (engine/order.js) : inverse du classement, ex æquo mélangés entre eux.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { soireeOrder } from '../src/engine/order.js';
import { rankPlayers } from '../src/engine/ranking.js';
import { ds } from './helpers.js';

const row = (id, won, winRate = null, avg = null, mpr = null) => ({ id, won, winRate, x01: { average: avg }, cricket: { mpr } });
const zero = () => 0; // pour 2 éléments : les échange
const high = () => 1; // pour 2 éléments : les laisse

test('première partie de soirée : permutation des mêmes joueurs', () => {
  const out = soireeOrder(['a', 'b', 'c'], []);
  assert.deepEqual([...out].sort(), ['a', 'b', 'c']);
});

test('ordre inverse strict du classement, sans ex æquo', () => {
  const r = [row('a', 3, 1, 50), row('b', 2, 0.5, 40), row('c', 1, 0.2, 30)];
  assert.deepEqual(soireeOrder(['a', 'b', 'c'], r), ['c', 'b', 'a']);
});

test('un joueur non classé lance en tête', () => {
  const r = [row('a', 3, 1, 50), row('b', 2, 0.5, 40)];
  assert.deepEqual(soireeOrder(['a', 'b', 'n'], r), ['n', 'b', 'a']);
});

test('deux non classés sont mélangés entre eux, en tête', () => {
  const r = [row('a', 3, 1, 50), row('b', 2, 0.5, 40)];
  const seen = new Set([zero, high].map(n => soireeOrder(['a', 'b', 'n', 'm'], r, n).join('')));
  assert.equal(seen.size, 2);
  for (const s of seen) { assert.ok(['nm', 'mn'].includes(s.slice(0, 2))); assert.equal(s.slice(2), 'ba'); }
});

test('ex æquo mélangés entre eux, à leur place', () => {
  const r = [row('a', 3, 1, 50), row('b', 1, 0.3, 30, null), row('c', 1, 0.3, 30, undefined), row('d', 0, 0, 10)];
  const seen = new Set([zero, high].map(n => soireeOrder(['a', 'b', 'c', 'd'], r, n).join('')));
  assert.equal(seen.size, 2);
  for (const s of seen) { assert.equal(s[0], 'd'); assert.equal(s[3], 'a'); assert.deepEqual([...s.slice(1, 3)].sort(), ['b', 'c']); }
});

test('joueurs du classement hors partie ignorés, entrées intactes', () => {
  const r = [row('x', 5, 1, 90), row('a', 3, 1, 50), row('b', 2, 0.5, 40)];
  const copy = JSON.stringify(r), players = ['a', 'b'];
  assert.deepEqual(soireeOrder(players, r), ['b', 'a']);
  assert.equal(JSON.stringify(r), copy);
  assert.deepEqual(players, ['a', 'b']);
});

test('avec un vrai classement : celui qui gagne deux fois lance en dernier', () => {
  const cfg = { startScore: 301, outMode: 'double', legsToWin: 1, players: ['A', 'B', 'C'] };
  const win = 'T20 T20 T20  0 0 0  0 0 0  T19 T14 0  0 0 0  0 0 0  D11';
  const games = [1, 2].map(i => ({ id: `g${i}`, startedAt: i * 1000, config: cfg, darts: ds(win) }));
  const ranking = rankPlayers(games, []);
  assert.equal(ranking[0].id, 'A');
  for (const n of [zero, high]) assert.equal(soireeOrder(['A', 'B', 'C'], ranking, n).at(-1), 'A');
});
