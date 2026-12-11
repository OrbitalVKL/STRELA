// Comptage automatique (Autodarts) : lecture, repère, suivi de volée, journal, faux boîtier.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readState, toStrelaPos, createTracker, logCorrection, logCamDart, reliability, LOG_MAX } from '../src/engine/autoscore.js';
import { makeDart } from '../src/engine/darts.js';
import { startAutodartsSim } from '../tools/lib/autodarts-sim.mjs';

const t20 = { segment: { name: 'T20', number: 20, bed: 'Triple', multiplier: 3 }, coords: { x: 0.03, y: 0.6 }, bouncer: false };
const s5 = { segment: { name: 'S5', number: 5, bed: 'SingleInner', multiplier: 1 }, coords: { x: -0.1, y: 0.3 } };
const st20 = (throws, extra = {}) => ({ connected: true, running: true, status: 'Throw', event: 'Throw detected', numThrows: throws.length, throws, ...extra });

test('lecture forme 2.0 : T20 en haut donne y négatif chez Strela', () => {
  const s = readState(st20([t20, s5]));
  assert.equal(s.shape, '2.0');
  assert.deepEqual(s.darts[0].dart, makeDart(20, 3));
  assert.deepEqual(s.darts[0].pos, [0.03, -0.6]);
  assert.deepEqual(s.darts[1].dart, makeDart(5, 1));
  assert.equal(s.empty, false);
  assert.equal(s.takeout, 'none');
});

test('lecture forme 2.1, Bull, 25, Outside et failed', () => {
  const s = readState({ connected: true, status: 'throw', event: 'throwDetected', takeoutInProgress: false, throws: [
    { segmentName: 'T20', segmentNumber: 20, bed: 'Triple', multiplier: 3, coordsX: 0.03, coordsY: 0.6 },
    { segmentName: 'Bull', segmentNumber: 25, bed: 'Double', multiplier: 2, coordsX: 0, coordsY: 0.01 },
    { segmentName: '25', segmentNumber: 25, bed: 'Single', multiplier: 1, coordsX: 0.1, coordsY: 0 },
    { bed: 'Outside', bouncer: true, coordsX: 0, coordsY: 0, failed: true },
  ] });
  assert.equal(s.shape, '2.1');
  assert.deepEqual(s.darts.map(d => d.dart), [makeDart(20, 3), makeDart(25, 2), makeDart(25, 1), makeDart(0, 1)]);
  assert.equal(s.darts[3].pos, null);
  assert.equal(s.darts[3].bouncer, true);
  const d25 = readState(st20([{ segment: { name: 'D25', number: 25, bed: 'Double', multiplier: 2 }, coords: { x: 0, y: 0 } }]));
  assert.deepEqual(d25.darts[0].dart, makeDart(25, 2));
  const out = readState(st20([{ segment: { name: 'Outside', number: 0, bed: 'Outside', multiplier: 1 }, coords: { x: 1.1, y: 0 } }]));
  assert.deepEqual(out.darts[0].dart, makeDart(0, 1));
  assert.deepEqual(out.darts[0].pos, [1.1, 0]);
});

test('retrait et cible vide', () => {
  assert.equal(readState({ connected: true, event: 'Takeout started', status: 'Takeout in progress' }).takeout, 'started');
  assert.equal(readState({ connected: true, event: 'Takeout finished', status: 'Throw' }).takeout, 'finished');
  assert.equal(readState({ connected: true, event: 'takeoutStarted', takeoutInProgress: true }).takeout, 'started');
  assert.equal(readState({ connected: true, event: 'takeoutFinished', takeoutInProgress: false }).takeout, 'finished');
  const e = readState({ connected: true, running: true, status: 'Throw' });
  assert.equal(e.empty, true);
  assert.notEqual(e.shape, 'unknown');
});

test('forme inconnue', () => {
  for (const j of [null, 42, [], {}, { foo: 1 }, { connected: true, throws: 'x' }, { connected: true, throws: [{ truc: 1 }] }, { connected: true, throws: [{ segment: { name: 'T21', number: 21, multiplier: 3 } }] }]) {
    assert.equal(readState(j).shape, 'unknown', JSON.stringify(j));
  }
});

test('toStrelaPos : conversion et rejet d\'un pos incohérent', () => {
  assert.deepEqual(toStrelaPos(0.03, 0.6), [0.03, -0.6]);
  assert.deepEqual(toStrelaPos(0.12345, -0.5), [0.123, 0.5]);
  assert.deepEqual(toStrelaPos(0.03, 0.6, makeDart(20, 3)), [0.03, -0.6]);
  assert.equal(toStrelaPos(0.03, 0.6, makeDart(20, 1)), null);
  assert.equal(toStrelaPos(0.03, -0.6, makeDart(20, 3)), null); // dans le 3 du bas, pas le 20
  assert.equal(toStrelaPos(0, 1.2, makeDart(0, 1)).length, 2);   // raté dans OFF_R
  assert.equal(toStrelaPos(0, 1.5, makeDart(0, 1)), null);
  assert.equal(toStrelaPos(NaN, 0), null);
  // un pos incohérent du boîtier est écarté à la lecture
  const s = readState(st20([{ segment: { name: 'T20', number: 20, bed: 'Triple', multiplier: 3 }, coords: { x: 0.9, y: 0 } }]));
  assert.equal(s.darts[0].pos, null);
});

test('tracker : pas de doublon sur instantanés répétés, révision, retrait', () => {
  const tr = createTracker();
  const one = st20([t20]);
  let ev = tr.update(readState(one));
  assert.equal(ev.length, 1);
  assert.equal(ev[0].type, 'dart'); assert.equal(ev[0].index, 0);
  assert.deepEqual(ev[0].dart, makeDart(20, 3));
  assert.deepEqual(tr.update(readState(one)), []);
  assert.deepEqual(tr.update(readState(one)), []);
  ev = tr.update(readState(st20([t20, s5])));
  assert.deepEqual(ev.map(e => [e.type, e.index]), [['dart', 1]]);
  // Autodarts corrige la deuxième
  const s5b = { segment: { name: 'S1', number: 1, bed: 'SingleInner', multiplier: 1 }, coords: { x: 0.1, y: 0.3 } };
  ev = tr.update(readState(st20([t20, s5b])));
  assert.deepEqual(ev.map(e => [e.type, e.index]), [['revise', 1]]);
  assert.deepEqual(ev[0].dart, makeDart(1, 1));
  assert.deepEqual(tr.update(readState(st20([t20, s5b]))), []);
  // retrait en cours puis fini
  assert.deepEqual(tr.update(readState({ connected: true, event: 'Takeout started', status: 'Takeout in progress', throws: [t20, s5b] })), []);
  ev = tr.update(readState({ connected: true, event: 'Takeout finished', status: 'Throw' }));
  assert.deepEqual(ev, [{ type: 'takeout' }]);
  assert.deepEqual(tr.update(readState({ connected: true, status: 'Throw' })), []);
  // nouvelle volée : l'index repart de 0
  ev = tr.update(readState(st20([s5])));
  assert.equal(ev[0].index, 0);
});

test('tracker : cible redevenue vide sans annonce de retrait', () => {
  const tr = createTracker();
  tr.update(readState(st20([t20])));
  assert.deepEqual(tr.update(readState({ connected: true, status: 'Throw' })), [{ type: 'takeout' }]);
});

test('tracker : hold puis retrait', () => {
  const tr = createTracker();
  tr.update(readState(st20([t20, s5])));
  tr.hold();
  assert.equal(tr.state, 'hold');
  assert.deepEqual(tr.update(readState(st20([t20, s5]))), []);
  assert.deepEqual(tr.update(readState(st20([t20, s5, t20]))), []); // tout est ignoré
  assert.equal(tr.state, 'hold');
  assert.deepEqual(tr.update(readState({ connected: true, status: 'Throw' })), [{ type: 'takeout' }]);
  assert.equal(tr.state, 'ready');
  assert.equal(tr.update(readState(st20([s5]))).length, 1);
});

test('tracker : reprise après coupure', () => {
  // en hold : les fléchettes déjà plantées ne sont pas émises
  const a = createTracker();
  a.update(readState(st20([t20])));
  a.hold();
  a.reset();
  assert.deepEqual(a.update(readState(st20([t20]))), []);
  assert.equal(a.state, 'hold');
  assert.deepEqual(a.update(readState(st20([t20]))), []);
  assert.deepEqual(a.update(readState({ connected: true })), [{ type: 'takeout' }]);
  // hors hold : reprise en cours de volée, on les émet une seule fois
  const b = createTracker();
  b.reset();
  const ev = b.update(readState(st20([t20, s5])));
  assert.deepEqual(ev.map(e => e.index), [0, 1]);
  assert.deepEqual(b.update(readState(st20([t20, s5]))), []);
});

test('tracker : reset puis cible vide après des fléchettes suivies = retrait (B2)', () => {
  const tr = createTracker();
  tr.update(readState(st20([t20, s5])));
  tr.reset();                                   // l'interrogation repart (fin de manche, retour d'un écran)
  assert.deepEqual(tr.update(readState({ connected: true, status: 'Throw' })), [{ type: 'takeout' }]);
  // sans fléchette suivie avant le reset : rien à annoncer
  const vide = createTracker();
  vide.reset();
  assert.deepEqual(vide.update(readState({ connected: true, status: 'Throw' })), []);
});

test('tracker : forme inconnue signalée une seule fois', () => {
  const tr = createTracker();
  tr.update(readState(st20([t20])));
  assert.deepEqual(tr.update({ nimporte: 'quoi' }), [{ type: 'unknown' }]);
  assert.equal(tr.state, 'unknown');
  assert.deepEqual(tr.update({ nimporte: 'quoi' }), []);
  // retour à une forme connue : la fléchette déjà vue n'est pas recomptée
  assert.deepEqual(tr.update(readState(st20([t20]))), []);
  assert.equal(tr.state, 'ready');
});

test('journal : bornes et immutabilité', () => {
  const d = makeDart(20, 3);
  const l0 = [];
  const l1 = logCorrection(l0, { detected: d, corrected: makeDart(5, 3), pos: [0.1, -0.6], at: 1 });
  assert.equal(l0.length, 0);
  assert.equal(l1.length, 1);
  let log = [];
  for (let i = 0; i < LOG_MAX + 50; i++) log = logCamDart(log, { detected: d, at: i });
  assert.equal(log.length, LOG_MAX);
  assert.equal(log[0].at, 50);
});

test('fiabilité : pourcentages par zone', () => {
  let log = [];
  for (let i = 0; i < 3; i++) log = logCamDart(log, { detected: makeDart(20, 3), at: i });
  log = logCorrection(log, { detected: makeDart(20, 3), corrected: makeDart(20, 1), at: 3 });
  log = logCamDart(log, { detected: makeDart(16, 2), at: 4 });
  const r = reliability(log);
  assert.equal(r.total, 5);
  assert.equal(r.rightPct, 80);
  assert.equal(r.byZone.triple, 75);
  assert.equal(r.byZone.double, 100);
  assert.equal(r.byZone.bull, null);
  assert.equal(r.lean, null);
  assert.deepEqual(reliability([]), { total: 0, rightPct: null, byZone: { triple: null, double: null, bull: null }, lean: null });
});

test('fiabilité : penchant de secteur et de couronne', () => {
  // la caméra lit le 20 alors que c'est le 1 (voisin horaire) : elle lit trop à gauche
  let log = [];
  for (let i = 0; i < 20; i++) log = logCorrection(log, { detected: makeDart(20, 1), corrected: makeDart(1, 1), at: i });
  assert.equal(reliability(log).lean, 'left');
  log = [];
  for (let i = 0; i < 20; i++) log = logCorrection(log, { detected: makeDart(1, 1), corrected: makeDart(20, 1), at: i });
  assert.equal(reliability(log).lean, 'right');
  // trop peu de corrections
  log = [];
  for (let i = 0; i < 19; i++) log = logCorrection(log, { detected: makeDart(20, 1), corrected: makeDart(1, 1), at: i });
  assert.equal(reliability(log).lean, null);
  // couronne : lit triple, c'était simple extérieur → elle lit trop vers le centre
  log = [];
  for (let i = 0; i < 20; i++) log = logCorrection(log, { detected: makeDart(20, 3), corrected: makeDart(20, 1), pos: [0, -0.75], at: i });
  assert.equal(reliability(log).lean, 'in');
  log = [];
  for (let i = 0; i < 20; i++) log = logCorrection(log, { detected: makeDart(20, 1), corrected: makeDart(20, 3), pos: [0, -0.75], at: i });
  assert.equal(reliability(log).lean, 'out');
  // mélange sans dominante
  log = [];
  for (let i = 0; i < 20; i++) log = logCorrection(log, i % 2 ? { detected: makeDart(20, 1), corrected: makeDart(1, 1), at: i } : { detected: makeDart(1, 1), corrected: makeDart(20, 1), at: i });
  assert.equal(reliability(log).lean, null);
});

test('faux boîtier : deux formes, retrait, coupure, en-tête CORS', async () => {
  const sim = await startAutodartsSim({ shape: '2.0' });
  try {
    const get = async p => { const r = await fetch(sim.url + p); return { r, body: await r.text() }; };
    const v = await get('/api/version');
    assert.equal(v.body, '2.0.2');
    assert.equal(v.r.headers.get('access-control-allow-origin'), '*');
    const tr = createTracker();
    const poll = async () => tr.update(readState(JSON.parse((await get('/api/state')).body)));
    sim.throw('T20', { x: 0.03, y: 0.6 });
    let ev = await poll();
    assert.equal(ev[0].type, 'dart');
    assert.deepEqual(ev[0].dart, makeDart(20, 3));
    assert.deepEqual(ev[0].pos, [0.03, -0.6]);
    assert.deepEqual(await poll(), []);
    sim.setShape('2.1'); // changement de forme en cours de route : même fléchette, pas de doublon ni de révision
    sim.throw('Bull', { x: 0, y: 0 });
    ev = await poll();
    assert.deepEqual(ev.map(e => [e.type, e.index]), [['dart', 1]]);
    assert.equal(readState(JSON.parse((await get('/api/state')).body)).shape, '2.1');
    sim.throw('Out');
    ev = await poll();
    assert.deepEqual(ev[0].dart, makeDart(0, 1));
    assert.equal(ev[0].pos, null);
    sim.takeout('start');
    assert.deepEqual(await poll(), []);
    sim.takeout('finish');
    assert.deepEqual(await poll(), [{ type: 'takeout' }]);
    sim.down();
    await assert.rejects(get('/api/state'));
    sim.up();
    assert.equal((await get('/api/state')).r.status, 200);
    sim.setState({ truc: 1 });
    assert.equal(readState(JSON.parse((await get('/api/state')).body)).shape, 'unknown');
  } finally { await sim.close(); }
});
