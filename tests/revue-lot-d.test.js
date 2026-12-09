// Revue du lot D (0.29.0) : cas de la revue transformés en tests, côté moteur (JS pur, sans navigateur).
// Un libellé = une définition (busts), « Séances » = les journées d'exercices, parties de soirée dans l'export, solo indépendant du départ partagé,
// Cricket solo sans « victoire », courbes de l'Évolution du X01 toujours atteignables.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { x01SoloMetrics, X01_METRICS } from '../src/engine/evolution.js';
import { asGame, x01Indicators } from '../src/engine/indicators.js';
import { exerciseSessions, soloSessions, dayGroups, exportGames, partiesExport, gameDartsOf } from '../src/engine/statsentrainement.js';
import { soloPool, soloKeyFigures, soloMetricKeys, soloMetricCurve, soloFilters } from '../src/engine/statssolo.js';
import { label, defOf, GLOSSARY } from '../src/engine/glossary.js';
import { cricketSummaryOf } from '../src/engine/resume.js';
import { buildAiExport } from '../src/engine/aiexport.js';
import { ds } from './helpers.js';

const S = n => ({ segment: n, multiplier: 1 }), T = n => ({ segment: n, multiplier: 3 }), D = n => ({ segment: n, multiplier: 2 });
const NOON = new Date(2026, 11, 1, 12).getTime();
const DAY = 86400000;
// 101 double out : T20 S1 S1 (39 restants), puis T20 : bust ; puis S1 D20 (finition).
const bustRec = { id: 's1', startedAt: NOON, endedAt: NOON + 36e5, player: 'me', mode: 'jeu', exercise: 'x01', game: { startScore: 101, outMode: 'double', legs: 1 },
  darts: [T(20), S(1), S(1), T(20), S(1), S(1), S(19), D(11)] };

test('« Coût des busts » (points annulés) et « Moyenne perdue à cause des busts » : deux chiffres, deux libellés, deux définitions', () => {
  const m = x01SoloMetrics(bustRec);
  const ind = x01Indicators([{ kind: 'training', game: asGame(bustRec) }], 'me');
  assert.ok(ind.busts >= 1);
  assert.ok(ind.bustPoints > 0);
  assert.ok(m.bustAvgLoss > 0 && Math.abs(m.bustAvgLoss - ind.bustPoints) > 1e-9, 'pas la même valeur');
  assert.notEqual(label('bustCost'), label('bustAvgLoss'));
  assert.notEqual(defOf('bustCost'), defOf('bustAvgLoss'));
  const evo = X01_METRICS.find(x => x.k === 'bustAvgLoss');
  assert.equal(evo.label, label('bustAvgLoss'));
  assert.ok(!X01_METRICS.some(x => x.label === label('bustCost')), 'l\'Évolution n\'emploie plus le libellé de la tuile');
  assert.equal(new Set(Object.values(GLOSSARY).map(t => t.label)).size, Object.keys(GLOSSARY).length);
});

const ex = (id, at, extra = {}) => ({ id, player: 'me', startedAt: at, endedAt: at + 6e5, setId: 'sa', mode: 'coach', exercise: 'groupement', darts: Array(9).fill(S(20)), ...extra });
test('« Séances » : les journées d\'exercices, pas les enregistrements', () => {
  const all = [ex('a', NOON), ex('b', NOON + 36e5), { ...bustRec, id: 's2', startedAt: NOON + 72e5 }, ex('c', NOON - 3 * DAY)];
  const exos = exerciseSessions(all, 'me', {}), solo = soloSessions(all, 'me', {});
  assert.equal(dayGroups(exos).length, 2, 'deux journées d\'exercices');
  assert.equal(exos.length + solo.length, 4, 'quatre enregistrements : le fichier les compte à part');
});

const game = (id, at, players = ['me', 'ami']) => ({ id, startedAt: at, endedAt: at + 6e5, config: { startScore: 301, outMode: 'double', legsToWin: 1, players },
  darts: ds('T20 T20 T20 T19 T19 T19 T20 T20 T20 T19 T19 T19 S1 S1 S1 S1 S1 S1'), abandoned: false });
test('export : la section « parties de soirée » existe avec la source PARTIES ou LES DEUX', () => {
  const games = [game('g1', NOON), game('g2', NOON + DAY), game('g3', NOON, ['x', 'y'])];
  const mine = exportGames(games, 'me', {});
  assert.deepEqual(mine.map(g => g.id), ['g1', 'g2'], 'seulement ses parties');
  assert.deepEqual(exportGames(games, 'me', { period: { from: NOON + DAY - 1, to: NOON + 2 * DAY } }).map(g => g.id), ['g2'], 'période de l\'écran');
  assert.deepEqual(exportGames(games, 'me', { set: 'ds-torpedo-22' }), [], 'une partie n\'a pas de jeu de fléchettes noté');
  assert.ok(gameDartsOf(mine[0], 'me').length >= 3);
  const sec = partiesExport(mine, 'me');
  assert.equal(sec.n, 2);
  assert.equal(sec.list.length, 2);
  assert.equal(partiesExport([], 'me'), null);
  const base = { now: NOON, player: { name: 'Moi', level: 'Débutant' }, period: 'toute la période', sets: [], summary: { sessions: 2, records: 4, darts: 30, dist: 40, spread: 30, rate: 0.5, approx: 0, noPos: 0 },
    trends: [], exercises: [], sessions: [], badges: [] };
  const parties = buildAiExport({ ...base, source: 'parties', games: sec });
  assert.match(parties, /## Soirée : parties X01/);
  assert.match(parties, /- Parties : 2 ;/);
  assert.ok(!/## Entraînement : résumé/.test(parties));
  const deux = buildAiExport({ ...base, source: 'deux', games: sec });
  assert.match(deux, /## Soirée : parties X01/);
  assert.match(deux, /## Entraînement : résumé/);
  assert.match(deux, /- Séances \(journées d'entraînement\) : 2 ; exercices et parties solo enregistrés : 4 ; fléchettes : 30/);
  assert.ok(!/## Soirée/.test(buildAiExport({ ...base, source: 'entrainements', games: null })), 'source SOLO : pas de parties');
});

test('Parties solo : le choix X01 | CRICKET ne dépend pas du départ « cricket » partagé avec Stats › Parties', () => {
  const x = { ...bustRec, id: 'x1' };
  const c = { id: 'c1', player: 'me', startedAt: NOON, endedAt: NOON + 6e5, mode: 'jeu', exercise: 'cricket', game: { legs: 1 }, darts: ds('T20 T19 S18') };
  const all = [x, c];
  // Départ partagé « cricket » + choix X01 de l'écran : les parties de X01.
  assert.deepEqual(soloPool(all, 'me', { start: 'tous' }, { kind: 'x01' }).map(r => r.id), ['x1']);
  assert.deepEqual(soloPool(all, 'me', { start: 'tous' }, { kind: 'cricket' }).map(r => r.id), ['c1']);
  assert.deepEqual(soloPool(all, 'me', { start: 'cricket' }, { kind: 'x01' }).map(r => r.id), ['x1'], 'le départ ne force pas le Cricket quand l\'écran choisit X01');
  assert.deepEqual(soloPool(all, 'me', { start: 'cricket' }).map(r => r.id), ['c1'], 'sans choix explicite, l\'ancien comportement');
  assert.equal(soloFilters({ start: 'cricket' }).start, 'cricket');
});

test('Parties solo : l\'habitude du coût des busts garde son unité (pts)', () => {
  const day = (id, at) => ({ ...bustRec, id, startedAt: at, endedAt: at + 6e5 });
  const recs = [day('a', NOON - 2 * DAY), day('b', NOON - DAY), day('c', NOON)];
  const fg = soloKeyFigures({ sessions: recs, habitSessions: recs, kind: 'x01', pid: 'me' });
  const f = fg.figures.find(x => x.k === 'bustCost');
  assert.equal(f.fmt, 'pts');
  assert.equal(f.dfmt, 'pts1', 'l\'habitude s\'écrit aussi en points');
  assert.ok(f.habit > 0);
});

test('Cricket en solo : « Partie finie », jamais « victoire »', () => {
  const full = { id: 'k1', player: 'me', startedAt: NOON, endedAt: NOON + 6e5, mode: 'jeu', exercise: 'cricket', game: { legs: 1 }, darts: ds('T20 T20 T19 T19 T18 T18 T17 T17 T16 T16 T15 T15 D25 D25 D25') };
  const g = asGame(full);
  const sum = cricketSummaryOf(g, 'me', [], { solo: true });
  assert.ok(sum.tiles.some(t => t.k === 'ckDone'), 'tuile Partie finie');
  assert.ok(!sum.tiles.some(t => t.k === 'ckWon'), 'plus de tuile victoire');
  assert.equal(label('gameDone'), 'Partie finie');
  assert.ok(cricketSummaryOf(g, 'me', []).tiles.some(t => t.k === 'ckWon'), 'une vraie partie garde la victoire');
});

test('Évolution du X01 : toutes ses courbes restent atteignables, une partie = un point', () => {
  const keys = soloMetricKeys('x01');
  for (const m of X01_METRICS) if (m.k !== 'offRate') assert.ok(keys.includes(m.k), `courbe ${m.k}`);
  for (const k of ['tripleRate', 'doubleRate', 'offRate']) assert.ok(keys.includes(k), k);
  const recs = [bustRec, { ...bustRec, id: 's2', startedAt: NOON + DAY, endedAt: NOON + DAY + 6e5 }];
  for (const k of keys) {
    const cur = soloMetricCurve(recs, 'x01', k, 'me');
    assert.ok(cur.label && cur.info, `${k} : libellé et définition`);
  }
  assert.equal(soloMetricCurve(recs, 'x01', 'avg', 'me').points.length, 2);
  assert.equal(soloMetricCurve(recs, 'x01', 'bustAvgLoss', 'me').points.length, 2);
  assert.deepEqual(soloMetricKeys('cricket'), ['mpr', 'tripleRate', 'doubleRate', 'offRate']);
});
