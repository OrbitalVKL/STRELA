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

// ------------------------------------------------------------------ lot D3 : records et comparaison des jeux fusionnés dans Stats › Entraînement
import { ds } from './helpers.js';
import { soloPool, soloRecords, bySetGameRows } from '../src/engine/statssolo.js';

const x301 = (id, at, darts, extra = {}) => ({ id, startedAt: at, endedAt: at + 900000, player: 'me', setId: 'sa', mode: 'jeu', exercise: 'x01', game: { startScore: 301, outMode: 'double', legs: 1 }, darts: ds(darts), ...extra });

test('exerciseTable : la meilleure valeur de chaque exercice garde sa date et sa séance (Records fusionnés)', () => {
  const rows = exerciseTable(exerciseSessions(all, 'me', {}));
  const g = rows.find(r => r.key === 'groupement');
  assert.equal(g.bestId, 'd', 'la meilleure séance (8 dans la cible)');
  assert.equal(g.bestAt, NOON);
  assert.ok(g.best && g.last);
});

test('soloRecords : un record = une date, la première partie qui l\'a atteint ; la meilleure volée reste une tuile', () => {
  const a = x301('r1', NOON - 5 * DAY, 'T20 T20 T20 T20 T11 D14'); // 301 en 6 fléchettes : une manche de 6, finition de 121
  const b = x301('r2', NOON - DAY, 'T20 T20 T20 T20 T11 D14'); // même chose, plus tard : n'égale pas le record, ne le bat pas
  const c = x301('r3', NOON, 'T20 T20 T20 S1 S1 S1', { stopped: true }); // arrêtée : pas de moyenne de partie finie
  const pool = soloPool([a, b, c], 'me', {}, { period: false, start: false });
  const recs = soloRecords(pool, 'x01', 'me');
  const by = Object.fromEntries(recs.map(r => [r.k, r]));
  assert.ok(!('bestVisit' in by), 'la meilleure volée est une tuile des chiffres clés');
  for (const k of ['bestAverage', 'bestFirst9', 'bestFinish', 'shortestLeg', 'tons']) assert.ok(by[k], k);
  assert.equal(by.bestAverage.ref.id, 'r1', 'à valeur égale, la première partie');
  assert.equal(by.bestAverage.at, a.startedAt);
  assert.equal(by.bestFinish.value, 121, 'le reste fini en une volée (T20 T11 D14)');
  assert.equal(by.shortestLeg.value, 6);
  assert.ok(recs.every(r => Number.isFinite(r.at) && r.ref && r.ref.id), 'chaque record a sa date et sa source');
  assert.deepEqual(soloRecords([], 'x01', 'me'), []);
});

test('bySetGameRows : un jeu par ligne, fléchettes, moyenne et parts de triples et de doubles', () => {
  const a = x301('g1', NOON - DAY, 'T20 T20 T20 S1 S1 S1', { setId: 'sa' });
  const b = x301('g2', NOON, 'S20 S20 S20 D10 D10 D10', { setId: 'sb' });
  const rows = bySetGameRows([a, b], null);
  assert.deepEqual(rows.map(r => r.k).sort(), ['sa', 'sb']);
  const ra = rows.find(r => r.k === 'sa'), rb = rows.find(r => r.k === 'sb');
  assert.equal(ra.n, 6);
  assert.equal(Math.round(ra.triples * 100), 50);
  assert.equal(Math.round(rb.doubles * 100), 50);
  assert.ok(ra.value > rb.value - 100 && Number.isFinite(ra.value));
  assert.deepEqual(bySetGameRows([a, b], 'sb').map(r => r.k), ['sb'], 'un seul jeu choisi');
  assert.deepEqual(bySetGameRows([grp('z', NOON, 3)], null), [], 'un exercice n\'est pas une partie solo');
});
