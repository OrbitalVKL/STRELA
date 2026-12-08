// Lot B : « habitude » et comparaison (src/engine/habit.js), une seule définition pour tous les écrans.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ds } from './helpers.js';
import { habit, habitOf, compare, previousGames, previousSessions } from '../src/engine/habit.js';
import { formOfEvening, verdictOf } from '../src/engine/evolution.js';
import { playerStats } from '../src/engine/stats.js';

const cfg = { startScore: 301, outMode: 'double', legsToWin: 1, players: ['A', 'B'] };
// 3 volées de A dans chaque partie : moyenne = total ÷ 9 × 3

test('habit : moyenne des valeurs connues, un vrai zéro compte', () => {
  assert.equal(habit([40, 50, null, undefined, NaN]), 45);
  assert.equal(habit([0, 10]), 5);
  assert.equal(habit([]), null);
  assert.equal(habit([null]), null);
});

test('compare : sens selon dir, égalité sous eps, rien sans habitude', () => {
  assert.deepEqual(compare(50, 40, 1), { value: 50, habit: 40, delta: 10, sense: 'mieux' });
  assert.equal(compare(30, 40, 1).sense, 'moins');
  assert.equal(compare(3, 5, -1).sense, 'mieux', 'plus bas = mieux');
  assert.equal(compare(7, 5, -1).sense, 'moins');
  assert.equal(compare(40.4, 40, 1, 0.5).sense, 'egal');
  assert.equal(compare(40, null, 1).sense, null);
  assert.equal(compare(null, 40, 1).delta, null);
  assert.equal(verdictOf(50, 40, { dir: 1 }), 'better', 'evolution.verdictOf passe par compare');
  assert.equal(verdictOf(3, 5, { dir: -1 }), 'better');
});

// Parties de A à 3 volées complètes (moyennes 60, 30, 90 puis la soirée 120)
const mk = (id, at, soiree, dartsText) => ({ id, startedAt: at, soiree, config: cfg, darts: ds(dartsText) });
const G1 = mk('p1', 1000, undefined, 'S20 S20 S20 0 0 0  S20 S20 S20 0 0 0  S20 S20 S20 0 0 0'); // 60 par volée
const G2 = mk('p2', 2000, undefined, 'S10 S10 S10 0 0 0  S10 S10 S10 0 0 0  S10 S10 S10 0 0 0'); // 30
const S1 = mk('s1', 3000, 'soir', 'T20 T20 0 0 0 0  T20 T20 0 0 0 0  T20 T20 0 0 0 0');           // 80 : soirée en cours
const S2 = mk('s2', 3500, 'soir', 'T20 T20 T20 0 0 0  T20 T20 T20 0 0 0  T20 T20 T20 0 0 0');       // 180
const LATER = mk('p3', 9000, undefined, 'S1 S1 S1 0 0 0  S1 S1 S1 0 0 0  S1 S1 S1 0 0 0');

test('previousGames : parties d\'avant, hors soirée en cours', () => {
  const all = [LATER, S2, G2, S1, G1];
  assert.deepEqual(previousGames(all, 'A', { eveningId: 'soir' }).map(g => g.id), ['p1', 'p2']);
  assert.deepEqual(previousGames(all, 'A', { exclude: ['s1', 's2'] }).map(g => g.id), ['p1', 'p2'], 'une partie plus récente que la soirée n\'est pas « précédente »');
  assert.deepEqual(previousGames(all, 'A', { before: 2500 }).map(g => g.id), ['p1', 'p2']);
  assert.deepEqual(previousGames(all, 'B', {}).length, 5);
});

test('habitOf (parties) : moyenne des moyennes des parties précédentes', () => {
  const all = [G1, G2, S1, S2];
  const h = habitOf('game', all, 'A', { eveningId: 'soir' });
  const a1 = playerStats([G1], 'A').average, a2 = playerStats([G2], 'A').average;
  assert.ok(Math.abs(h - (a1 + a2) / 2) < 1e-9);
  assert.equal(habitOf('game', [S1], 'A', { eveningId: 'soir' }), null, 'aucune partie d\'avant');
  assert.equal(habitOf('game', all, 'A', { eveningId: 'soir', metric: 'bestVisit' }), (playerStats([G1], 'A').bestVisit + playerStats([G2], 'A').bestVisit) / 2);
});

test('formOfEvening : la forme du soir compare la soirée à l\'habitude, sans période', () => {
  const f = formOfEvening([S1, S2], [G1, G2, S1, S2], 'A');
  const tonight = playerStats([S1, S2], 'A').average;
  assert.ok(Math.abs(f.tonight - tonight) < 1e-9);
  assert.ok(Math.abs(f.usual - (playerStats([G1], 'A').average + playerStats([G2], 'A').average) / 2) < 1e-9);
  assert.equal(f.state, 'better');
  assert.equal(formOfEvening([S1, S2], [S1, S2], 'A'), null);
});

test('habitOf (séances) : séances précédentes du même type, hors affichée et hors mises de côté', () => {
  const t = (id, at, extra = {}) => ({ id, player: 'pat', exercise: 'groupement', startedAt: at, endedAt: at + 1, darts: [{ segment: 20, multiplier: 1 }], ...extra });
  const list = [t('a', 100), t('b', 200, { excluded: true }), t('c', 300), t('d', 400), t('e', 500, { exercise: 'doubles' })];
  assert.deepEqual(previousSessions(list, list[3]).map(r => r.id), ['a', 'c']);
  const vals = { a: 10, c: 20, d: 99 };
  assert.equal(habitOf('training', list, 'pat', { session: list[3], metric: r => vals[r.id] ?? 1000 }), 15);
  assert.equal(habitOf('training', list, 'pat', {}), null);
});
