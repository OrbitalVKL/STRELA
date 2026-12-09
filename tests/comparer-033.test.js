// Comparer 0.33.0 (docs/comparer.md « Retours du 09/12 ») : couleur des joueurs, segments d'entraînement, jeu par défaut.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dominantColor, readable, pickPair, hexToHsl, hslToHex, hueGap, FALLBACK_HUES } from '../src/engine/playercolor.js';
import { segmentsOf, trainingHeat, partyHeat, heatRows, defaultSetId, sectorHits } from '../src/engine/compare.js';

/** Image n × n unie, en RGBA. */
const flat = (r, g, b, n = 16, a = 255) => { const px = new Uint8ClampedArray(n * n * 4); for (let i = 0; i < px.length; i += 4) px.set([r, g, b, a], i); return px; };
const hue = css => Number(/hsl\((\d+),/.exec(css)[1]);
const sat = css => Number(/hsl\(\d+, (\d+)%/.exec(css)[1]);
const lig = css => Number(/, (\d+)%\)/.exec(css)[1]);

test('couleur dominante : une image bleue donne une teinte bleue', () => {
  const c = dominantColor(flat(30, 80, 200));
  assert.ok(Math.abs(c.h - 220) < 5, `teinte ${c.h}`);
  assert.ok(c.s > 0.5);
});
test('couleur dominante : la teinte la plus fréquente gagne, le fond gris et transparent est ignoré', () => {
  const px = new Uint8ClampedArray(100 * 4);
  for (let i = 0; i < 100; i++) px.set(i < 60 ? [200, 40, 40, 255] : i < 80 ? [30, 80, 200, 255] : i < 90 ? [128, 128, 128, 255] : [0, 255, 0, 0], i * 4);
  const c = dominantColor(px);
  assert.ok(c.h < 10 || c.h > 350, `rouge attendu, reçu ${c.h}`);
});
test('couleur dominante : aucun pixel coloré → gris', () => {
  const c = dominantColor(flat(120, 120, 120));
  assert.equal(c.s, 0);
  assert.equal(dominantColor(flat(255, 255, 255)).s, 0, 'blanc : trop clair');
  assert.equal(dominantColor(new Uint8ClampedArray(0)).s, 0);
});
test('conversions hex ↔ HSL', () => {
  assert.equal(hslToHex(hexToHsl('#2F5A9E')), '#2f5a9e');
  assert.equal(hexToHsl('#808080').s, 0);
  assert.equal(hueGap(350, 10), 20);
});
test('couleur lisible : clarté du thème, saturation bornée, gris gardé', () => {
  const d = readable({ h: 210, s: 0.95, l: 0.2 }, 'dark'), l = readable({ h: 210, s: 0.1, l: 0.9 }, 'light');
  assert.equal(lig(d), 58); assert.equal(sat(d), 75); assert.equal(hue(d), 210);
  assert.equal(lig(l), 42); assert.equal(sat(l), 40);
  assert.equal(sat(readable({ h: 0, s: 0.02, l: 0.4 })), 0);
});
test('deux joueurs rouges : le second prend une teinte éloignée', () => {
  const p = pickPair({ h: 2, s: 0.6, l: 0.4 }, { h: 12, s: 0.7, l: 0.3 });
  assert.ok(hueGap(hue(p.a), hue(p.b)) >= 45);
  assert.ok(FALLBACK_HUES.includes(hue(p.b)));
  assert.equal(hue(p.b), 180, 'la plus éloignée de 2° dans la liste');
  assert.equal(hue(p.a), 2, 'le premier garde sa couleur');
});
test('deux couleurs assez différentes restent telles quelles ; deux gris : le second prend une teinte', () => {
  const p = pickPair({ h: 0, s: 0.6, l: 0.4 }, { h: 220, s: 0.6, l: 0.4 });
  assert.equal(hue(p.b), 220);
  const g = pickPair({ h: 0, s: 0, l: 0.4 }, { h: 0, s: 0.03, l: 0.4 });
  assert.equal(sat(g.a), 0); assert.ok(sat(g.b) >= 40);
  const m = pickPair({ h: 0, s: 0, l: 0.4 }, { h: 0, s: 0.6, l: 0.4 });
  assert.equal(hue(m.b), 0, 'un gris et une couleur : pas de changement');
});

// ------------------------------------------------------------------ segments
const D = (segment, multiplier = 1) => ({ segment, multiplier });
test('segmentsOf : même forme que playerStats().segments', () => {
  const s = segmentsOf([D(20, 3), D(20), D(25, 2), D(25), D(0), D(1, 2)]);
  assert.deepEqual(s[20], [1, 0, 1]); assert.deepEqual(s[25], [1, 1, 0]); assert.deepEqual(s[1], [0, 1, 0]);
  assert.equal(s.total, 6); assert.equal(s.miss, 1);
  assert.equal(sectorHits(s, 25), 2); assert.equal(sectorHits(s, 20), 2);
});
const NOON = new Date(2026, 11, 1, 12).getTime();
const trn = (id, player, darts, over = {}) => ({ id, startedAt: NOON - 86400000, endedAt: NOON - 86400000 + 600000, player, setId: 's', mode: 'coach', exercise: 'groupement', darts, ...over });
test('entraînement : segments des séances comptées de la période, mises de côté exclues', () => {
  const tr = [trn('1', 'A', [D(20), D(20, 3), D(5)]), trn('2', 'A', [D(1)], { excluded: true }), trn('3', 'B', [D(19)]),
    trn('4', 'A', [D(18)], { startedAt: NOON - 40 * 86400000, endedAt: NOON - 40 * 86400000 + 1000 })];
  const all = trainingHeat({ trainings: tr, a: 'A', b: 'B', filters: {}, now: NOON });
  assert.equal(all.a.total, 4, 'la séance mise de côté ne compte pas');
  assert.deepEqual(all.a[20], [1, 0, 1]);
  assert.equal(all.b.total, 1);
  const week = trainingHeat({ trainings: tr, a: 'A', b: 'B', filters: { period: '30j' }, now: NOON });
  assert.equal(week.a.total, 3, 'la période 30 jours écarte la séance de 40 jours');
  assert.equal(trainingHeat({ trainings: [], a: 'A', b: 'B', now: NOON }).a.total, 0);
});
test('partyHeat sans partie : cartes vides', () => {
  assert.equal(partyHeat({ a: 'A', b: 'B' }).a.total, 0);
});
test('tableau miroir : 8 secteurs les plus touchés à eux deux, puis le bull', () => {
  const mk = list => segmentsOf(list.flatMap(([s, n]) => Array.from({ length: n }, () => D(s))));
  const a = mk([[20, 9], [19, 1], [18, 2], [17, 1], [16, 1], [15, 1], [14, 1], [13, 1], [12, 1]]);
  const b = mk([[20, 3], [5, 4], [25, 2]]);
  const rows = heatRows(a, b, 8);
  assert.equal(rows.length, 9);
  assert.deepEqual(rows[0], { sector: 20, a: 9, b: 3 });
  assert.deepEqual(rows[1], { sector: 5, a: 0, b: 4 });
  assert.equal(rows[rows.length - 1].sector, 25);
  assert.equal(rows[rows.length - 1].b, 2);
});

// ------------------------------------------------------------------ jeu par défaut
test('jeu par défaut : le plus de séances, sinon le plus récent', () => {
  const sets = [{ id: 'x', createdAt: 100 }, { id: 'y', createdAt: 300 }, { id: 'z', createdAt: 200 }];
  const tr = [trn('1', 'A', [D(1)], { setId: 'x' }), trn('2', 'A', [D(1)], { setId: 'x' }), trn('3', 'A', [D(1)], { setId: 'z' })];
  assert.equal(defaultSetId(sets, tr, 'A'), 'x');
  assert.equal(defaultSetId(sets, [], 'A'), 'y', 'sans séance : le plus récent');
  assert.equal(defaultSetId(sets, tr, 'B'), 'y', 'les séances d\'un autre joueur ne comptent pas');
  assert.equal(defaultSetId([], tr, 'A'), null);
});
