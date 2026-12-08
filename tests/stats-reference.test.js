// Non-régression des stats (lot B, 0.27.0) : jeu fixe de parties X01, Cricket et séances solo (stats-reference.fixtures.js).
// Les chiffres de playerStats, x01Indicators, cricketIndicators et cricketPlayerStats sont figés ici ; chaque écart dû à
// une règle tranchée le 08/12/2026 est signalé « RÈGLE x » et listé dans docs/decisions-refonte-stats.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { g1, g2, g3, g4, ck1, ck2, tr1, tr2, tr3, tr4 } from './stats-reference.fixtures.js';
import { playerStats } from '../src/engine/stats.js';
import { x01Sources, x01Indicators, cricketSources, cricketIndicators } from '../src/engine/indicators.js';
import { cricketPlayerStats } from '../src/engine/cricket.js';

const games = [g1, g2, g3, g4], ckGames = [ck1, ck2], trainings = [tr1, tr2, tr3, tr4];
const pick = (o, keys) => Object.fromEntries(keys.map(k => [k, o[k]]));
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

test('playerStats : joueur A (4 parties dont une abandonnée)', () => {
  const s = playerStats(games, 'A');
  assert.deepEqual(pick(s, ['played', 'won', 'legsPlayed', 'legsWon', 'darts', 'points', 'checkoutChances', 'checkouts', 'bestFinish',
    'shortestLeg', 'ton', 'ton40', 'max', 'bestVisit', 'worstVisit', 'busts', 'triples']),
  { played: 4, won: 2, legsPlayed: 4, legsWon: 3, darts: 32, points: 1304, checkoutChances: 7, checkouts: 3, bestFinish: 22,
    shortestLeg: 7, ton: 2, ton40: 0, max: 4, bestVisit: 180, worstVisit: 99, busts: 1, triples: 23 });
  near(s.average, 122.25); near(s.first9, 122.25); near(s.checkoutRate, 3 / 7); near(s.tripleRate, 23 / 32);
  assert.deepEqual(s.headToHead, { B: { played: 3, won: 2, lost: 1 } }, 'la partie abandonnée n\'est pas un duel');
  assert.deepEqual(s.perGame.map(r => [r.gameId, r.worst]), [['g4', 99], ['g3', 180], ['g2', 100], ['g1', 99]]);
  // RÈGLE b : abandons à part, hors dénominateur du taux de victoire
  assert.equal(s.abandoned, 1);
  assert.equal(s.finished, 3);
  // RÈGLE d : deux chiffres distincts (réussite au double de fin ; fléchettes dans un double, bull compris)
  near(s.doubleHitRate, 3 / 32);
});

test('playerStats : joueur B (volées à 0 : pire volée 0)', () => {
  const s = playerStats(games, 'B');
  assert.deepEqual(pick(s, ['played', 'won', 'darts', 'points', 'bestFinish', 'shortestLeg', 'max', 'bestVisit', 'worstVisit', 'busts']),
    { played: 4, won: 1, darts: 30, points: 482, bestFinish: 118, shortestLeg: 9, max: 1, bestVisit: 180, worstVisit: 0, busts: 0 });
  assert.equal(s.abandoned, 1);
  assert.equal(s.finished, 3);
});

test('x01Indicators : parties de A', () => {
  const x = x01Indicators(x01Sources('p', { games }, 'A'), 'A');
  assert.deepEqual(pick(x, ['played', 'won', 'darts', 'checkouts', 'checkoutChances', 'ton', 'max', 'tons', 'busts', 'bulls']),
    { played: 4, won: 2, darts: 32, checkouts: 3, checkoutChances: 7, ton: 2, max: 4, tons: 6, busts: 1, bulls: 0 });
  near(x.doubleHitRate, 3 / 32); near(x.offRate, 3 / 32); near(x.bustsPerGame, 0.25);
  assert.equal(x.bestVisit.value, 180);
  assert.equal(x.worstVisit.value, 99);
  assert.deepEqual(x.worstVisit.ref, { kind: 'game', id: 'g4', visit: 2 });
  assert.deepEqual(x.bestFinish.ref, { kind: 'game', id: 'g1', visit: 4 });
  assert.equal(x.shortestLeg.value, 7);
  assert.equal(x.bestAverage.value, 129);
  assert.equal(x.series.length, 4);
  assert.equal(x.abandoned, 1);
});

test('x01Indicators : séances solo (la mise de côté est exclue, l\'arrêtée compte comme abandonnée)', () => {
  const x = x01Indicators(x01Sources('e', { trainings }, 'pat'), 'pat');
  assert.deepEqual(pick(x, ['played', 'won', 'darts', 'ton40', 'max', 'tons', 'busts']), { played: 2, won: 1, darts: 10, ton40: 1, max: 1, tons: 2, busts: 0 });
  near(x.average, 132.3);
  assert.equal(x.worstVisit.value, 99);
  assert.deepEqual(x.series.map(r => r.ref.id), ['tr1', 'tr4']);
  assert.equal(x.abandoned, 1);
});

test('cricketPlayerStats : parties de Cricket (volée ouverte non comptée)', () => {
  const a = cricketPlayerStats(ckGames, 'A');
  assert.deepEqual(a, { played: 2, won: 1, abandoned: 1, finished: 1, darts: 11, marks: 30, mpr: 30 / 11 * 3, best: 9 });
  // RÈGLE c : B n'a que 6 fléchettes closes (ck1) ; les 2 fléchettes de la volée ouverte de ck2 ne comptent pas
  const b = cricketPlayerStats(ckGames, 'B');
  assert.deepEqual(b, { played: 1, won: 0, abandoned: 0, finished: 1, darts: 6, marks: 3, mpr: 1.5, best: 3 });
});

test('cricketIndicators : parties et séances solo, mêmes valeurs que cricketPlayerStats', () => {
  const a = cricketIndicators(cricketSources('p', { ckGames }, 'A'), 'A');
  assert.deepEqual(pick(a, ['played', 'won', 'darts', 'marks']), { played: 2, won: 1, darts: 11, marks: 30 });
  near(a.mpr, 30 / 11 * 3);
  const b = cricketIndicators(cricketSources('p', { ckGames }, 'B'), 'B');
  assert.deepEqual(pick(b, ['played', 'won', 'darts', 'marks', 'mpr']), { played: 1, won: 0, darts: 6, marks: 3, mpr: 1.5 });
  const t = cricketIndicators(cricketSources('e', { trainings }, 'pat'), 'pat');
  assert.deepEqual(pick(t, ['played', 'won', 'darts', 'marks']), { played: 1, won: 1, darts: 8, marks: 21 });
  near(t.mpr, 7.875);
});

test('RÈGLE i : un record = une valeur, une date, une source (la première partie qui l\'atteint)', async () => {
  const { recordsOfPlayer, playerRecords } = await import('../src/engine/records.js');
  const { honours } = await import('../src/engine/badges.js');
  const r = recordsOfPlayer(games, 'A');
  assert.deepEqual({ value: r.visit.value, at: r.visit.at, ref: r.visit.ref }, { value: 180, at: 1000, ref: { kind: 'game', id: 'g1', visit: 0 } },
    'quatre volées à 180 : le record est celui de g1, la première');
  assert.deepEqual([r.fin.value, r.fin.at, r.leg.value, r.leg.at, r.avg.value, r.avg.at], [22, 1000, 7, 1000, 129, 1000]);
  assert.equal(playerRecords(games, 'A').bestVisit, 180);
  // mêmes dates que le tableau d'honneur (badges.js) : une seule vérité
  const at = honours(games.filter(g => !g.abandoned)).recordsAt.A;
  assert.deepEqual([at.visit, at.fin, at.leg, at.avg], [r.visit.at, r.fin.at, r.leg.at, r.avg.at]);
});
