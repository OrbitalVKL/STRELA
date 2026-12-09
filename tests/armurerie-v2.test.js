// Armurerie v2 (AR1) : format, traduction ancien ↔ nouveau, calculs, journal (docs/armurerie-v2.md).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  dartSetRecord, dartSetSummary, fromLegacy, toLegacy, assembled, logChanges, partsEqual, MODELS, SEED_SETS,
  CHOICES, NUMBERS, PARTS, DART_COLOR_NAMES, SHAFT_SIZES, FLIGHT_SHAPES,
} from '../src/engine/dartsets.js';

// Ancien lecteur (copie de dartSetRecord d'avant AR1) : doit relire un jeu v2.
const num = (v, [lo, hi]) => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v;
  return Number.isFinite(n) && n >= lo && n <= hi ? Math.round(n * 100) / 100 : null;
};
const pick = (v, list) => (typeof v === 'string' && Object.hasOwn(list, v) ? v : null);
function oldRecord(x) {
  if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !x.id) return null;
  const name = typeof x.name === 'string' ? x.name.trim().slice(0, 40) : '';
  if (!name) return null;
  const rec = { id: x.id, name, archived: !!x.archived, createdAt: Number.isFinite(x.createdAt) ? x.createdAt : 0 };
  for (const [k, range] of Object.entries(NUMBERS)) { const v = num(x[k], range); if (v !== null) rec[k] = v; }
  for (const [k, list] of Object.entries(CHOICES)) { const v = pick(x[k], list); if (v) rec[k] = v; }
  if (rec.material !== 'tungstene') delete rec.tungsten;
  if (typeof x.model === 'string' && Object.hasOwn(MODELS, x.model)) rec.model = x.model;
  if (x.colors && typeof x.colors === 'object') {
    const c = {};
    for (const k of Object.keys(PARTS)) { const v = pick(x.colors[k], DART_COLOR_NAMES); if (v) c[k] = v; }
    if (Object.keys(c).length) rec.colors = c;
  }
  return rec;
}

const OLD = {
  id: 'ds-1', name: 'Mon jeu', weight: 23, barrelWeight: 22, shape: 'bombe', material: 'tungstene', tungsten: 90, grip: 'rainures',
  length: 150, shaft: 'moyenne', shaftMat: 'rotative', flight: 'kite', flightMm: 0.15, point: 'souple', archived: true, createdAt: 77,
  model: 'bombe-26', colors: { point: 'argent', barrel: 'noir', shaft: 'or', flight: 'rouge' },
};
const LEGACY_KEYS = ['weight', 'barrelWeight', 'shape', 'material', 'tungsten', 'grip', 'length', 'shaft', 'shaftMat', 'flight', 'flightMm', 'point', 'colors'];

// Jeu de la spec : pointe 30, fût 50,5, tige 34, empennage No.6.
const SPEC = {
  id: 's', name: 'Spec', parts: {
    point: { type: 'acier', mount: 'fixe', len: 30, dia: 2.4 },
    barrel: { shape: 'droit', balance: 'milieu', weight: 23, len: 50.5, dia: 7, material: 'tungstene', tungsten: 90 },
    shaft: { system: 'separe', size: 'c', len: 34, material: 'nylon', type: 'fixe' },
    flight: { shape: 'no6', microns: 100 },
  }, v: 2,
};

describe('armurerie v2 : reprise des anciens jeux', () => {
  test('jeux de Guillaume : rien de perdu, pièces créées', () => {
    for (const s of SEED_SETS) {
      const r = dartSetRecord(s);
      assert.equal(r.v, 2);
      assert.equal(r.measuredLength, s.length);
      for (const k of ['id', 'name', 'weight', 'shape', 'length', 'flight', 'flightMm', 'point', 'archived', 'createdAt', 'model']) assert.equal(r[k], s[k], k);
      assert.equal(r.parts.barrel.shape, s.shape);
      assert.equal(r.parts.flight.microns, 100);
      assert.equal(r.parts.barrel.weight, 22);
      assert.equal(r.weightGuess, true, 'poids du fût repris du poids total : à vérifier');
    }
  });

  test('jeu ancien complet : traduction et retour identiques, couleurs comprises', () => {
    const v2 = fromLegacy(OLD);
    assert.equal(v2.parts.barrel.shape, 'bombe');
    assert.equal(v2.parts.barrel.balance, 'avant');
    assert.deepEqual(v2.parts.barrel.grip, { avant: 'fraise', milieu: 'fraise', arriere: 'fraise' });
    assert.deepEqual([v2.parts.shaft.size, v2.parts.shaft.len, v2.parts.shaft.material, v2.parts.shaft.type], ['m', 48, 'nylon', 'rotative']);
    assert.equal(v2.parts.flight.microns, 150);
    assert.equal(v2.parts.point.mount, 'fixe');
    assert.equal(v2.parts.point.color, 'argent');
    assert.equal(v2.measuredWeight, 23, 'poids total ≠ poids du fût : gardé');
    const back = toLegacy(v2);
    for (const k of LEGACY_KEYS) assert.deepEqual(back[k], OLD[k], k);
    const rec = dartSetRecord(OLD);
    for (const k of LEGACY_KEYS) assert.deepEqual(rec[k], OLD[k], k);
    assert.equal(rec.weightGuess, undefined);
  });

  test('fusele ↔ conique, rainures ↔ fraisé, nouvelles valeurs ramenées aux anciennes', () => {
    assert.equal(fromLegacy({ id: 'a', name: 'a', shape: 'fusele' }).parts.barrel.shape, 'conique');
    const r = dartSetRecord({ id: 'a', name: 'a', v: 2, parts: { barrel: { shape: 'goutte', grip: { milieu: 'pixel' } }, shaft: { size: 'xs', material: 'titane' }, flight: { shape: 'losange', microns: 75 } } });
    assert.deepEqual([r.shape, r.grip, r.shaft, r.shaftMat, r.flight, r.flightMm], ['droit', 'molete', 'courte', 'alu', 'kite', 0.075]);
  });

  test('idempotence', () => {
    for (const x of [OLD, ...SEED_SETS, SPEC, ...Object.values(MODELS).map((m, i) => ({ id: `m${i}`, ...m }))]) {
      const a = dartSetRecord(x);
      assert.deepEqual(dartSetRecord(a), a);
    }
  });

  test('un ancien lecteur lit un jeu v2 : nom, poids, forme, longueur, couleurs', () => {
    const r = oldRecord(dartSetRecord(OLD));
    assert.equal(r.name, 'Mon jeu');
    assert.equal(r.weight, 23);
    assert.equal(r.shape, 'bombe');
    assert.equal(r.length, 150);
    assert.deepEqual(r.colors, OLD.colors);
    assert.equal(r.shaftMat, 'rotative');
    assert.equal(r.model, 'bombe-26');
  });

  test('toujours null sans id ou sans nom', () => {
    assert.equal(dartSetRecord(null), null);
    assert.equal(dartSetRecord({ name: 'x' }), null);
    assert.equal(dartSetRecord({ id: 'x', name: '  ' }), null);
    assert.equal(dartSetRecord({ id: 'x', v: 2, parts: {} }), null);
  });
});

describe('armurerie v2 : nettoyage', () => {
  test('bornes, champs inconnus et valeurs hors liste retirés', () => {
    const r = dartSetRecord({ id: 'x', name: 'x', v: 2, zzz: 1, brand: ' Target ', ref: 'a'.repeat(60), measuredLength: 9999, measuredWeight: '24,5', parts: {
      point: { type: 'laser', len: 5, dia: 2.5, texture: 'diamant', inconnu: 1 },
      barrel: { weight: 200, len: '51,5', material: 'laiton', tungsten: 90, gripLevel: 2.7, grip: { milieu: 'fraise', avant: 'zz' } },
      shaft: { size: 'q', len: 30 }, flight: { microns: 700, shape: 'kite', color: 'fuchsia' }, autre: {},
    } });
    assert.equal(r.brand, 'Target');
    assert.equal(r.ref.length, 40);
    assert.equal(r.measuredLength, undefined);
    assert.equal(r.measuredWeight, 24.5);
    assert.deepEqual(r.parts.point, { dia: 2.5, texture: 'diamant' });
    assert.deepEqual(r.parts.barrel, { len: 51.5, material: 'laiton', gripLevel: 2.5, grip: { milieu: 'fraise' } });
    assert.deepEqual(r.parts.shaft, { len: 30 });
    assert.deepEqual(r.parts.flight, { shape: 'kite' });
    assert.equal(r.parts.autre, undefined);
    assert.equal(r.zzz, undefined);
  });

  test('pointe fixe : pas de système ; monobloc : tige fixe, pas de bague', () => {
    const r = dartSetRecord({ id: 'x', name: 'x', v: 2, parts: {
      point: { mount: 'fixe', system: 'swiss' }, shaft: { system: 'monobloc', type: 'rotative', ring: 'rouge', color: 'noir' },
    } });
    assert.equal(r.parts.point.system, undefined);
    assert.equal(r.parts.shaft.type, 'fixe');
    assert.equal(r.parts.shaft.ring, undefined);
    assert.equal(dartSetRecord({ id: 'x', name: 'x', v: 2, parts: { point: { mount: 'interchangeable', system: 'swiss' } } }).parts.point.system, 'swiss');
    assert.equal(dartSetRecord({ id: 'x', name: 'x', v: 2, parts: { shaft: { system: 'separe', ring: 'rouge', type: 'rotative' } } }).parts.shaft.ring, 'rouge');
  });

  test('journal tronqué à 200 (les plus récents gardés)', () => {
    const log = Array.from({ length: 230 }, (_, i) => ({ at: i, part: 'shaft', text: `l${i}` }));
    log.push({ at: 1, part: 'zz', text: 'x' }, { at: 'a', part: 'set', text: 'x' });
    const r = dartSetRecord({ id: 'x', name: 'x', v: 2, parts: {}, log });
    assert.equal(r.log.length, 200);
    assert.equal(r.log[0].text, 'l30');
    assert.equal(r.log.at(-1).text, 'l229');
  });

  test('modèles : 6, en v2, valides', () => {
    assert.equal(Object.keys(MODELS).length, 6);
    for (const [k, m] of Object.entries(MODELS)) {
      assert.equal(m.v, 2, k);
      const r = dartSetRecord({ id: 'z', createdAt: 1, ...m });
      assert.equal(r.name, m.name);
      assert.ok(r.parts.barrel.weight && r.parts.shaft.size && r.parts.flight.shape, k);
    }
    // M3 : les modèles portent des pièces cohérentes avec les longueurs de Guillaume, pas une longueur mesurée
    assert.equal(MODELS['torpedo-22'].measuredLength, undefined);
    assert.equal(MODELS['droit-22'].measuredLength, undefined);
    assert.equal(assembled(MODELS['torpedo-22']).total, 161);
    assert.equal(assembled(MODELS['droit-22']).total, 135);
    assert.equal(MODELS['fusele-20'].shape, 'fusele');
  });
});

describe('armurerie v2 : calculs et journal', () => {
  test('assembled : jeu de la spec', () => {
    const a = assembled(SPEC);
    assert.equal(a.total, 140.5);
    assert.deepEqual(a.x, { point: 0, barrel: 30, shaft: 80.5, flight: 104.5 });
    assert.equal(a.lengths.barrel.estimated, false);
    assert.equal(a.lengths.flight.estimated, true, 'longueur de l’empennage : valeur type');
    assert.ok(a.weight > 23 && a.weight < 27, String(a.weight));
    assert.equal(dartSetRecord(SPEC).length, undefined, 'longueur estimée : pas inventée pour l’ancien format');
    assert.equal(FLIGHT_SHAPES.no6.code, 'No.6');
    assert.equal(SHAFT_SIZES.c.mm, 34);
  });

  test('assembled : valeurs types marquées estimées, jeu ancien accepté, sans poids de fût', () => {
    const a = assembled({ parts: {} });
    assert.equal(a.totalEstimated, true);
    assert.equal(a.total, 32 + 50 + 41 - 10 + 38);
    assert.equal(a.weight, null);
    assert.equal(assembled({ id: 'a', name: 'a', shape: 'droit', weight: 22 }).lengths.barrel.len, 50);
  });

  test('summary : v2, ancien jeu, jeu d’ami reçu tel quel', () => {
    const s = { ...SPEC, parts: { ...SPEC.parts, flight: { shape: 'standard' } } };
    assert.equal(dartSetSummary(s), '23 g · droit · ≈ 142,5 mm · tungstène 90 % · tige courte · empennage standard');
    assert.equal(dartSetSummary({ ...s, measuredLength: 134 }), '23 g · droit · 134 mm · tungstène 90 % · tige courte · empennage standard');
    assert.equal(dartSetSummary(SEED_SETS[0]), '22 g · torpedo · 161 mm · empennage standard 100 µm');
    assert.equal(dartSetSummary(dartSetRecord(OLD)), dartSetSummary(OLD));
    assert.equal(dartSetSummary(MODELS['droit-22']), '22 g · droit · ≈ 135 mm · tungstène 90 % · tige courte · empennage standard 100 µm');
    assert.equal(dartSetSummary(null), '');
  });

  test('logChanges : lignes en clair', () => {
    const prev = dartSetRecord({ id: 'a', name: 'A', v: 2, parts: { shaft: { size: 'm', len: 48 }, point: { mount: 'fixe' }, barrel: { weight: 22, grip: { milieu: 'lisse' } } } });
    const next = dartSetRecord({ id: 'a', name: 'A', v: 2, parts: { shaft: { size: 'c', len: 34 }, point: { mount: 'interchangeable', system: 'swiss' }, barrel: { weight: 23, grip: { milieu: 'fraise' } } } });
    const lines = logChanges(prev, next, 1234);
    const texts = lines.map(l => l.text);
    assert.ok(texts.includes('Tige moyenne → courte'), texts.join(' | '));
    assert.ok(texts.includes('Grip du fût : fraisé au milieu'), texts.join(' | '));
    assert.ok(texts.includes('Pointe : Swiss Point'), texts.join(' | '));
    assert.ok(texts.includes('Fût poids : 22 g → 23 g'), texts.join(' | '));
    assert.ok(lines.every(l => l.at === 1234 && ['point', 'barrel', 'shaft', 'flight', 'set'].includes(l.part)));
    assert.deepEqual(logChanges(prev, prev, 1), []);
    assert.equal(logChanges({ id: 'a', name: 'A' }, { id: 'a', name: 'B' }, 1)[0].text, 'Nom : A → B');
  });

  test('partsEqual', () => {
    assert.ok(partsEqual('shaft', { size: 'c', len: 34, junk: 1 }, { len: 34, size: 'c' }));
    assert.ok(!partsEqual('shaft', { size: 'c' }, { size: 'm' }));
    assert.ok(partsEqual('mono', { shaft: { system: 'monobloc' }, flight: { shape: 'kite' } }, { flight: { shape: 'kite' }, shaft: { system: 'monobloc', type: 'fixe' } }));
  });
});
