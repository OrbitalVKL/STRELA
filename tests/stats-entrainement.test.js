// Stats › Entraînement (lot D1, 0.29.0) : calculs de src/engine/statsentrainement.js contre ceux de engine/training.js sur les mêmes séances.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze, sessionValue, levelOf } from '../src/engine/training.js';
import {
  exerciseSessions, soloSessions, dayGroups, aimOf, exerciseFigures, exerciseTrends, exerciseTable, trainFilters, bySetRows, dayCurve, sessionCurve, lastSessionRows, exerciseFlags,
} from '../src/engine/statsentrainement.js';

const DAY = 86400000;
const NOON = new Date(2026, 11, 1, 12, 0, 0).getTime();
const hit = { segment: 20, multiplier: 1 }, miss5 = { segment: 5, multiplier: 1 }, off = { segment: 0, multiplier: 1 };
/** Groupement (9 fléchettes sur le 20) dont `n` dans la cible. */
const grp = (id, at, n, extra = {}) => ({ id, startedAt: at, endedAt: at + 600000, player: 'me', setId: 'sa', mode: 'coach', exercise: 'groupement',
  darts: Array.from({ length: 9 }, (_, i) => (i < n ? hit : i === 8 ? off : miss5)), ...extra });
const solo = (id, at) => ({ id, startedAt: at, endedAt: at + 900000, player: 'me', setId: 'sa', mode: 'jeu', exercise: 'x01', game: { startScore: 301, outMode: 'double', legs: 1 }, darts: [hit, hit, hit, hit, hit, hit] });
const all = [
  grp('a', NOON - 9 * DAY, 3), grp('b', NOON - 6 * DAY, 4), grp('c', NOON - 3 * DAY, 5),
  grp('d', NOON, 8), grp('e', NOON + 3600000, 6, { setId: 'sb' }), // même jour : une seule séance de deux exercices
  grp('x', NOON - 2 * DAY, 9, { excluded: true }), // mise de côté : jamais comptée
  grp('y', NOON - DAY, 1, { player: 'ami' }),
  solo('s1', NOON - DAY),
];

test('exerciseSessions : séances comptées du joueur, hors mises de côté et parties solo', () => {
  const ids = exerciseSessions(all, 'me', {}).map(r => r.id);
  assert.deepEqual(ids, ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(soloSessions(all, 'me', {}).map(r => r.id), ['s1']);
  assert.deepEqual(exerciseSessions(all, 'me', { set: 'sb' }).map(r => r.id), ['e']);
  assert.deepEqual(exerciseSessions(all, 'me', { exercise: 'x01' }).map(r => r.id), ['a', 'b', 'c', 'd', 'e'], 'un exercice de partie solo = tous');
  assert.equal(trainFilters({ exercise: 'cricket', start: 301, source: 'enligne' }).exercise, 'tous');
  assert.deepEqual(exerciseSessions(all, 'me', { period: '7j' }, { now: NOON + 1 }).map(r => r.id), ['b', 'c', 'd', 'e']);
  assert.equal(exerciseSessions(all, 'me', { period: '7j' }, { now: NOON + 1, period: false }).length, 5);
});

test('dayGroups : les exercices d\'un même jour ne font qu\'une séance', () => {
  const g = dayGroups(exerciseSessions(all, 'me', {}));
  assert.deepEqual(g.map(x => x.sessions.map(r => r.id)), [['d', 'e'], ['c'], ['b'], ['a']]);
});

test('aimOf et chiffres clés : mêmes valeurs que l\'analyse des séances', () => {
  const list = exerciseSessions(all, 'me', {});
  const as = list.map(analyze);
  const hits = as.reduce((n, a) => n + a.hits, 0), darts = as.reduce((n, a) => n + a.darts, 0);
  const aim = aimOf(list);
  assert.equal(aim.rate, hits / darts);
  assert.equal(aim.n, 5);
  const figs = Object.fromEntries(exerciseFigures({ sessions: list, habitSessions: list }).map(f => [f.k, f]));
  assert.equal(figs.rate.value, hits / darts);
  // dernière séance = d + e (14 sur 18) ; habitude = moyenne des séances d'avant (a, b, c : 3/9, 4/9, 5/9)
  assert.ok(Math.abs(figs.rate.last - 14 / 18) < 1e-9);
  assert.ok(Math.abs(figs.rate.habit - (3 / 9 + 4 / 9 + 5 / 9) / 3) < 1e-9);
  assert.equal(figs.rate.sense, 'mieux');
  assert.equal(figs.sessions.value, 4);
  assert.equal(figs.sessions.last, 2, 'deux exercices dans la dernière séance');
  assert.equal(figs.sessions.sense, null);
  assert.equal(figs.prec.dir, -1);
  assert.ok(figs.prec.last === null || figs.prec.sense === 'mieux' || figs.prec.sense === 'moins' || figs.prec.sense === 'egal' || figs.prec.sense === null);
});

test('habitude : jamais la période, la séance affichée en est exclue', () => {
  const week = exerciseSessions(all, 'me', { period: '7j' }, { now: NOON + 1 });
  const habit = exerciseSessions(all, 'me', { period: '7j' }, { now: NOON + 1, period: false });
  const f = exerciseFigures({ sessions: week, habitSessions: habit }).find(x => x.k === 'rate');
  assert.ok(Math.abs(f.habit - (3 / 9 + 4 / 9 + 5 / 9) / 3) < 1e-9, 'l\'habitude garde a et b, même hors période');
  assert.ok(Math.abs(f.value - (4 + 5 + 8 + 6) / 36) < 1e-9, 'la valeur de la période : b, c, d, e');
});

test('tendances, dernier et meilleur, par jeu, courbes', () => {
  const list = exerciseSessions(all, 'me', {});
  const t = exerciseTrends(list, all, 'me');
  assert.equal(t.length, 1);
  assert.equal(t[0].key, 'groupement');
  const last = list[list.length - 1];
  assert.equal(t[0].last, sessionValue(last).v);
  assert.ok(Math.abs(t[0].habit - (3 / 9 + 4 / 9 + 5 / 9 + 8 / 9) / 4) < 1e-9, 'séances précédentes du même exercice, hors mise de côté');
  const tab = exerciseTable(list);
  assert.equal(tab[0].count, 5);
  assert.ok(Math.abs(tab[0].best.v - 8 / 9) < 1e-9);
  assert.deepEqual(bySetRows(list).map(x => [x.k, x.n]).sort(), [['sa', 4], ['sb', 1]]);
  assert.equal(dayCurve(list, 'rate').length, 4);
  assert.equal(sessionCurve(list, 'rate').points.length, 5);
  assert.equal(sessionCurve(list, 'off').points[0].v, 1 / 9);
  const rows = lastSessionRows(dayGroups(list)[0], levelOf(all, 'me').level);
  assert.deepEqual(rows.map(r => r.name), ['Groupement', 'Groupement']);
  const fl = exerciseFlags(list);
  assert.equal(fl.darts, 45);
  assert.equal(fl.off, 5);
});
