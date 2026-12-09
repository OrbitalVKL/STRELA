// Armurerie v2 (AR4, AR5) : pièces de rechange (armoryRecord, fusion, pièce d'un jeu, montage), sauvegarde avec armory,
// résultats par jeu de la comparaison (mêmes chiffres que Stats › Entraînement). Aucun navigateur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { armoryRecord, armoryMerge, pieceOfSet, mountPiece, partsEqual, dartSetRecord, MODELS, SPARE_DEFAULTS } from '../src/engine/dartsets.js';
import { makeBackup, parseBackup, importPlan } from '../src/data/backup.js';
import { setResults, better, gap } from '../src/engine/armorycompare.js';
import { aimOf, exerciseSessions } from '../src/engine/statsentrainement.js';

const flight = (id, extra = {}) => ({ id, kind: 'flight', qty: 2, createdAt: 10, data: { shape: 'slim', microns: 150, color: 'noir' }, ...extra });

test('armoryRecord : nettoyage, quantité bornée, doublons et natures inconnues retirés', () => {
  assert.deepEqual(armoryRecord(null), { parts: [] });
  assert.deepEqual(armoryRecord({ parts: 'x' }), { parts: [] });
  const r = armoryRecord({ parts: [
    flight('a', { qty: 250 }), flight('a'), flight('', {}), { id: 'z', kind: 'rotor', data: {}, qty: 1 }, flight('n', { qty: -3 }), flight('f', { qty: 2.6 }),
    { id: 'vide', kind: 'point', data: { type: 'inconnu' }, qty: 1 },
    { id: 'm', kind: 'mono', qty: 1, data: { shaft: { size: 'c', material: 'poly', len: 30 }, flight: { shape: 'no6' } } },
    { id: 'm2', kind: 'mono', qty: 1, data: { shaft: { size: 'c' } } },
    flight('c', { data: { shape: 'slim', bidon: 1, microns: 5, color: 'rose' } }),
  ] });
  assert.deepEqual(r.parts.map(x => [x.id, x.qty]), [['a', 99], ['n', 0], ['f', 3], ['m', 1], ['c', 2]]);
  assert.deepEqual(r.parts.find(x => x.id === 'c').data, { shape: 'slim', color: 'rose' }, 'champ inconnu et épaisseur hors bornes (10 à 500 µm) retirés');
  const m = r.parts.find(x => x.id === 'm').data;
  assert.equal(m.shaft.system, 'monobloc', 'un monobloc a toujours une tige monobloc');
  assert.equal(m.shaft.type, 'fixe');
  assert.deepEqual(armoryRecord(r), r, 'idempotent');
});

test('armoryMerge : union par identifiant, celle d\'ici garde ses pièces', () => {
  const local = { parts: [flight('a', { qty: 5 })] };
  const other = { parts: [flight('a', { qty: 1 }), flight('b')] };
  const m = armoryMerge(local, other);
  assert.deepEqual(m.parts.map(x => [x.id, x.qty]), [['a', 5], ['b', 2]]);
  assert.deepEqual(armoryMerge(null, other).parts.map(x => x.id), ['a', 'b']);
});

test('pieceOfSet et mountPiece : la pièce d\'un jeu, montée sur un autre', () => {
  const a = dartSetRecord({ id: 'a', name: 'A', ...MODELS['torpedo-22'] });
  const b = dartSetRecord({ id: 'b', name: 'B', ...MODELS['droit-22'] });
  const f = pieceOfSet(a, 'flight');
  assert.equal(f.shape, 'standard');
  assert.ok(partsEqual('flight', f, a.parts.flight));
  const slim = { shape: 'slim', microns: 150, color: 'rouge' };
  assert.ok(!partsEqual('flight', slim, f));
  const parts = mountPiece(b, 'flight', slim);
  assert.deepEqual(parts.flight, slim);
  assert.deepEqual(parts.barrel, b.parts.barrel, 'le reste du jeu ne change pas');
  assert.equal(b.parts.flight.shape, 'standard', 'le jeu d\'origine n\'est pas modifié');
  // monobloc : tige et empennage ensemble ; un jeu monobloc ne donne ni tige seule ni empennage seul
  const mono = { shaft: { system: 'monobloc', size: 'c', len: 30, material: 'poly', type: 'fixe', color: 'noir' }, flight: { shape: 'no6' } };
  const pm = mountPiece(b, 'mono', mono);
  assert.equal(pm.shaft.system, 'monobloc');
  assert.equal(pm.flight.shape, 'no6');
  const monoSet = { ...b, parts: pm };
  assert.ok(partsEqual('mono', pieceOfSet(monoSet, 'mono'), mono));
  assert.equal(pieceOfSet(monoSet, 'flight'), null);
  assert.equal(pieceOfSet(monoSet, 'shaft'), null);
  assert.equal(pieceOfSet(b, 'mono'), null);
  for (const k of Object.keys(SPARE_DEFAULTS)) assert.ok(armoryRecord({ parts: [{ id: k, kind: k, data: SPARE_DEFAULTS[k], qty: 1 }] }).parts.length, `valeur de départ valide : ${k}`);
});

const state = armory => ({ players: [], games: [], current: null, display: {}, lastSetup: null, trainings: [], dartSets: [], armory });
const local = armory => ({ players: [], games: [], current: null, display: {}, lastSetup: null, trainings: [], training: null, dartSets: [], armory });

test('sauvegarde : armory exportée, relue, remplacée, fusionnée ; une sauvegarde sans armory garde celle du téléphone', () => {
  const arm = armoryRecord({ parts: [flight('a'), flight('b', { qty: 4 })] });
  const bk = parseBackup(JSON.stringify(makeBackup(state(arm))));
  assert.deepEqual(bk.settings.armory, arm);
  // sans pièce : la clé est quand même écrite (vide), pour qu'un REMPLACER TOUT vide celle du téléphone
  assert.deepEqual(JSON.parse(JSON.stringify(makeBackup(state({ parts: [] })))).settings.armory, { parts: [] });
  assert.equal(JSON.parse(JSON.stringify(makeBackup(state(null)))).settings.armory, undefined, 'armurerie non fournie : pas de clé');
  assert.equal(parseBackup(JSON.stringify(makeBackup(state(null)))).settings.armory, null);
  // REMPLACER TOUT
  const mine = armoryRecord({ parts: [flight('x')] });
  const rep = importPlan(local(mine), bk, 'replace');
  assert.deepEqual(rep.state.armory, arm);
  assert.ok(rep.ops.some(o => o.store === 'settings' && o.key === 'armory'));
  // sauvegarde plus ancienne (sans armory) : celle du téléphone reste, aucune écriture
  const old = parseBackup(JSON.stringify(makeBackup(state(null))));
  const keep = importPlan(local(mine), old, 'replace');
  assert.deepEqual(keep.state.armory, mine);
  assert.ok(!keep.ops.some(o => o.key === 'armory'));
  // FUSIONNER : union par identifiant, la quantité d'ici est gardée
  const mine2 = armoryRecord({ parts: [flight('a', { qty: 9 }), flight('x')] });
  const mrg = importPlan(local(mine2), bk, 'merge');
  assert.deepEqual(mrg.state.armory.parts.map(x => [x.id, x.qty]), [['a', 9], ['x', 2], ['b', 4]]);
  assert.ok(mrg.ops.some(o => o.key === 'armory'));
  // rien de nouveau : pas d'écriture
  const same = importPlan(local(arm), bk, 'merge');
  assert.deepEqual(same.state.armory, arm);
  assert.ok(!same.ops.some(o => o.key === 'armory'));
});

// ---- résultats par jeu
const DAY = 86400000; const NOON = new Date(2026, 11, 1, 12, 0, 0).getTime();
const hit = { segment: 20, multiplier: 1 }, miss = { segment: 5, multiplier: 1 };
const grp = (id, at, set, n, extra = {}) => ({ id, startedAt: at, endedAt: at + 600000, player: 'me', setId: set, mode: 'coach', exercise: 'groupement', darts: Array.from({ length: 9 }, (_, i) => (i < n ? hit : miss)), ...extra });
const solo = (id, at, set) => ({ id, startedAt: at, endedAt: at + 900000, player: 'me', setId: set, mode: 'jeu', exercise: 'x01', game: { startScore: 301, outMode: 'double', legs: 1 }, darts: [hit, hit, hit, hit, hit, hit] });
const trs = [
  grp('a', NOON - 5 * DAY, 'sa', 3), grp('b', NOON - 4 * DAY, 'sa', 4), grp('c', NOON - 3 * DAY, 'sa', 5), grp('d', NOON - 2 * DAY, 'sa', 6), grp('e', NOON - DAY, 'sa', 7), solo('s', NOON - DAY, 'sa'),
  grp('f', NOON, 'sb', 8), grp('x', NOON - 6 * DAY, 'sb', 9, { excluded: true }), grp('y', NOON, 'sb', 1, { player: 'ami' }),
];

test('setResults : mêmes chiffres que Stats › Entraînement, séances mises de côté et autres joueurs exclus', () => {
  const a = setResults(trs, 'me', 'sa');
  const b = setResults(trs, 'me', 'sb');
  assert.equal(a.sessions, 6, 'six séances (cinq exercices et une partie solo : des séances, pas des journées)');
  assert.equal(b.sessions, 1, 'la séance mise de côté et celle d\'un ami ne comptent pas');
  assert.equal(a.darts, 5 * 9 + 6);
  const aim = aimOf(exerciseSessions(trs, 'me', { set: 'sa' }, { period: false }), 'sa');
  assert.equal(a.precision, aim.prec);
  assert.equal(a.hitRate, aim.rate);
  assert.equal(a.hitRate, (3 + 4 + 5 + 6 + 7) / 45);
  assert.ok(a.average !== null && a.average > 0, 'moyenne de la partie solo X01');
  assert.equal(b.average, null, 'sans partie solo : pas de moyenne');
  assert.deepEqual(setResults(trs, 'me', 'inconnu'), { sessions: 0, darts: 0, average: null, precision: null, spread: null, hitRate: null });
});

test('better et gap : sens du chiffre, égalité, donnée manquante', () => {
  assert.equal(gap(3, 1), 2);
  assert.equal(gap(null, 1), null);
  assert.equal(better(40, 36, 1, 0.05), 'a');
  assert.equal(better(31, 38, -1, 1), 'a', 'plus bas = mieux');
  assert.equal(better(38, 31, -1, 1), 'b');
  assert.equal(better(30.5, 31, -1, 1), null, 'écart sous le seuil : égal');
  assert.equal(better(null, 3, 1), null);
  assert.equal(better(3, 4, 0), null, 'séances, fléchettes : ni mieux ni moins bien');
});
