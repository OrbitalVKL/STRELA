// 0.35.0 : registre des verres d'une soirée (src/engine/soireedrinks.js, docs/kpi-soiree.md §2 et §3), moteur pur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as SD from '../src/engine/soireedrinks.js';
import { makeBackup, parseBackup, importPlan } from '../src/data/backup.js';

const cfg = players => ({ startScore: 301, outMode: 'double', legsToWin: 1, players });
const game = (id, startedAt, players, extra = {}) => ({ id, startedAt, soiree: 's', config: cfg(players), darts: [], ...extra });
const units = (reg, sid, p) => SD.unitsByPlayer(SD.entriesOf(reg, sid))[p] || 0;

test('migration, cas réel du 10/12 : verres retrouvés depuis drinksBefore, sans compter deux fois', () => {
  const games = [
    game('p1', 1000000, ['G', 'J']), // aucun verre
    game('p2', 2000000, ['G', 'J'], { drinksBefore: { G: 2 } }),
    game('p3', 3000000, ['G', 'J'], { drinksBefore: { G: 2, J: 2 } }), // J absent de la partie 2
    game('p4', 4000000, ['G', 'J']), // aucun drinksBefore
  ];
  const r = SD.migrateSoirees({}, { games });
  assert.equal(r.changed, true);
  const list = SD.entriesOf(r.registry, 's');
  assert.equal(list.length, 4);
  assert.ok(list.every(e => e.found === true && e.g === undefined && e.v === undefined));
  assert.deepEqual(list.filter(e => e.p === 'G').map(e => e.t), [2000000 - 1000, 2000000 - 1000], 'G : début de la partie 2 − 1 s');
  assert.deepEqual(list.filter(e => e.p === 'J').map(e => e.t), [3000000 - 1000, 3000000 - 1000], 'J : début de la partie 3 − 1 s');
  assert.equal(units(r.registry, 's', 'G'), 2);
  assert.equal(units(r.registry, 's', 'J'), 2);
  // les parties ne sont jamais touchées
  assert.deepEqual(games[1].drinksBefore, { G: 2 });
});

test('migration : un verre déjà dans une partie d\'avant n\'est pas recréé ; les pintes comptent pour 2', () => {
  const games = [
    game('p1', 1000, ['A', 'B'], { drinks: { A: [{ t: 1100, at: 0 }, { t: 1200, at: 3, v: 0.5 }] } }), // A : 1 verre + 1 pinte = 3
    game('p2', 5000, ['A', 'B'], { drinksBefore: { A: 3, B: 1 }, drinks: { B: [{ t: 5100, at: 1 }] } }),
    game('p3', 9000, ['A', 'B'], { drinksBefore: { A: 3, B: 2 } }),
  ];
  const r = SD.migrateSoirees({}, { games });
  const list = SD.entriesOf(r.registry, 's');
  assert.equal(units(r.registry, 's', 'A'), 3, 'A : rien de retrouvé en plus');
  assert.equal(units(r.registry, 's', 'B'), 2, 'B : 1 retrouvé avant p2, 1 de p2, rien de plus pour p3');
  const found = list.filter(e => e.found);
  assert.equal(found.length, 1);
  assert.deepEqual({ p: found[0].p, t: found[0].t }, { p: 'B', t: 4000 });
  const pint = list.find(e => e.v === 0.5);
  assert.deepEqual(pint, { p: 'A', t: 1200, v: 0.5, g: 'p1', at: 3 });
  assert.deepEqual(list.map(e => e.t), [1100, 1200, 4000, 5100], 'dans l\'ordre du temps');
});

test('migration : idempotente, ne touche pas une soirée déjà dans le registre, reprend les verres hors partie sans doublon', () => {
  const games = [game('p1', 1000, ['A'], { drinks: { A: [{ t: 1100, at: 0 }] } })];
  const live = { id: 's', drinks: { A: [{ t: 1500 }, { t: 1600, v: 0.5 }] } };
  const r1 = SD.migrateSoirees({}, { games, live });
  assert.equal(r1.foldedLive, true);
  assert.equal(units(r1.registry, 's', 'A'), 1 + 1 + 2);
  const r2 = SD.migrateSoirees(r1.registry, { games, live }); // les verres hors partie sont encore dans `live` : pas de doublon
  assert.equal(units(r2.registry, 's', 'A'), 4);
  assert.equal(r2.changed, false);
  const r3 = SD.migrateSoirees(r2.registry, { games, live: { id: 's', drinks: {} } });
  assert.equal(r3.registry, r2.registry);
  assert.equal(r3.foldedLive, false);
  // une soirée en cours sans partie a quand même son registre
  assert.deepEqual(SD.migrateSoirees({}, { games: [], live: { id: 'z', drinks: {} } }).registry, { z: { drinks: [] } });
});

test('ajout, retrait du dernier verre d\'un joueur, retrait précis', () => {
  let reg = {};
  reg = SD.addEntry(reg, 's', { p: 'A', t: 10 });
  reg = SD.addEntry(reg, 's', { p: 'B', t: 20, v: 0.5 });
  reg = SD.addEntry(reg, 's', { p: 'A', t: 30, g: 'g1', at: 4 });
  assert.equal(SD.countEntries(reg, 's'), 3);
  const a = SD.removeLast(reg, 's', 'A');
  assert.deepEqual(a.removed, { p: 'A', t: 30, g: 'g1', at: 4 }, 'le dernier de A porte sa partie');
  assert.equal(SD.countEntries(a.registry, 's'), 2);
  assert.equal(reg.s.drinks.length, 3, 'le registre d\'origine n\'est pas modifié');
  assert.equal(SD.removeLast(a.registry, 's', 'Z').removed, null);
  const b = SD.removeMatching(reg, 's', { p: 'B', t: 20 });
  assert.equal(b.removed.v, 0.5);
  assert.equal(SD.unitsByPlayer(SD.entriesOf(reg, 's')).B, 2, 'pinte = 2');
  assert.deepEqual(SD.tallyOf(SD.entriesOf(reg, 's'), 'B'), { units: 2, glasses: 0, pints: 1, liters: 0.5 });
});

test('fusion : seules les soirées absentes du registre local sont reprises (une soirée présente garde son registre)', () => {
  const a = { s: { drinks: [{ p: 'A', t: 1 }, { p: 'A', t: 2 }] } };
  const b = { s: { drinks: [{ p: 'A', t: 2 }, { p: 'B', t: 3 }] }, z: { drinks: [{ p: 'C', t: 9 }] } };
  const m = SD.mergeSoirees(a, b);
  assert.deepEqual(m.s.drinks.map(e => `${e.p}${e.t}`), ['A1', 'A2']);
  assert.equal(m.z.drinks.length, 1);
  assert.deepEqual(SD.mergeSoirees(m, b), m, 'idempotente');
  assert.equal(SD.mergeSoirees(a, b) !== a, true);
});

test('retrait avec `g` : détacher une partie, sortir des parties, drinksBefore calculé depuis le registre', () => {
  const g1 = game('g1', 1000, ['A', 'B']);
  const g2 = game('g2', 5000, ['A', 'B']);
  const g3 = game('g3', 9000, ['A']);
  let reg = {};
  reg = SD.addEntry(reg, 's', { p: 'A', t: 500 }); // hors partie, avant g1
  reg = SD.addEntry(reg, 's', { p: 'A', t: 1100, g: 'g1', at: 2 });
  reg = SD.addEntry(reg, 's', { p: 'B', t: 1200, v: 0.5, g: 'g1', at: 3 });
  reg = SD.addEntry(reg, 's', { p: 'A', t: 5500, g: 'g2', at: 1 });
  const games = [g1, g2, g3];
  const entries = () => SD.entriesOf(reg, 's');
  assert.deepEqual(SD.drinksBeforeOf(entries(), g1, games), { A: 1 }, 'le verre hors partie d\'avant g1');
  assert.deepEqual(SD.drinksBeforeOf(entries(), g2, games), { A: 2, B: 2 });
  assert.deepEqual(SD.drinksBeforeOf(entries(), g3, games), { A: 3 });
  // retirer le dernier verre de A (celui de g2) recalcule le cumul de g3
  const r = SD.removeLast(reg, 's', 'A');
  assert.equal(r.removed.g, 'g2');
  reg = r.registry;
  assert.deepEqual(SD.drinksBeforeOf(entries(), g3, games), { A: 2 });
  // verres de A jusqu'à la fin de g1 : ceux d'avant + ceux de la partie
  assert.equal(SD.tallyOf(SD.entriesUpTo(entries(), g1, games, 'A')).units, 2);
  assert.equal(SD.entriesBefore(entries(), g2, games).length, 3);
  // une partie supprimée : ses verres restent à la soirée, sans la partie
  const d = SD.detachGame(reg, 's', 'g1');
  assert.ok(SD.entriesOf(d, 's').every(e => e.g === undefined));
  assert.equal(SD.entriesOf(d, 's').length, 3);
  assert.equal(SD.detachGame(d, 's', 'g1'), d, 'rien à détacher : même objet');
  // une partie qui quitte la soirée emmène ses verres
  const t = SD.takeGames(reg, 's', ['g1']);
  assert.equal(t.taken.length, 2);
  assert.equal(SD.countEntries(t.registry, 's'), 1);
});

test('nettoyage d\'un enregistrement lu, rattachement et suppression de joueur', () => {
  const raw = { s: { drinks: [{ p: 'A', t: 1, v: 0.5, g: 'g', at: 2, found: true, x: 1 }, { p: 'A' }, null, { p: 'B', t: 5, v: 0.33 }, { p: 'C', t: 6, at: 3 }] }, bad: 3, bad2: { drinks: 'non' } };
  const c = SD.cleanSoirees(raw);
  assert.deepEqual(Object.keys(c), ['s']);
  assert.deepEqual(c.s.drinks, [{ p: 'A', t: 1, v: 0.5, g: 'g', at: 2, found: true }, { p: 'B', t: 5 }, { p: 'C', t: 6 }]);
  assert.deepEqual(SD.cleanSoirees(null), {});
  assert.deepEqual(SD.cleanSoirees('x'), {});
  const w = SD.rewireDrinks(c, 'A', 'U');
  assert.equal(w.s.drinks[0].p, 'U');
  assert.equal(SD.rewireDrinks(c, 'Z', 'U'), c);
  assert.deepEqual(SD.dropPlayer(c, 'A').s.drinks.map(e => e.p), ['B', 'C']);
});

test('sauvegarde : export, relecture, REMPLACER TOUT et FUSIONNER du registre', () => {
  const reg = { s: { drinks: [{ p: 'A', t: 1 }, { p: 'A', t: 2, v: 0.5, g: 'g1', at: 1, found: true }] } };
  const b = makeBackup({ players: [], games: [], current: null, display: {}, lastSetup: null, soirees: reg }, { app: 't' });
  assert.deepEqual(b.settings.soirees, reg);
  const parsed = parseBackup(JSON.stringify(b));
  assert.deepEqual(parsed.settings.soirees, reg);
  const none = makeBackup({ players: [], games: [], current: null, display: {}, lastSetup: null }, { app: 't' });
  assert.equal('soirees' in none.settings, false, 'rien d\'exporté si le registre est vide');
  assert.equal(parseBackup(JSON.stringify(none)).settings.soirees, null, 'une sauvegarde sans registre reste lue');

  const local = { players: [], games: [], current: null, display: {}, lastSetup: null, soirees: { s: { drinks: [{ p: 'A', t: 1 }] }, k: { drinks: [{ p: 'K', t: 7 }] } } };
  const rep = importPlan(local, parsed, 'replace');
  assert.deepEqual(rep.state.soirees, reg, 'REMPLACER TOUT : remplacé');
  assert.ok(rep.ops.some(o => o.key === 'soirees' && JSON.stringify(o.put) === JSON.stringify(reg)));
  const repOld = importPlan(local, parseBackup(JSON.stringify(none)), 'replace');
  assert.deepEqual(repOld.state.soirees, {}, 'sans registre dans la sauvegarde : vidé, la migration le reconstruit');
  assert.ok(repOld.ops.some(o => o.store === 'settings' && o.del === 'soirees'));
  const mer = importPlan(local, parsed, 'merge');
  assert.deepEqual(mer.state.soirees.s.drinks.map(e => `${e.p}${e.t}`), ['A1'], 'FUSIONNER : une soirée déjà présente garde son registre local');
  assert.equal(mer.state.soirees.k.drinks.length, 1, 'le reste est gardé');
  assert.ok(!mer.ops.some(o => o.key === 'soirees'), 'rien à écrire');
  const local2 = { ...local, soirees: { k: local.soirees.k } };
  const mer2 = importPlan(local2, parsed, 'merge');
  assert.deepEqual(mer2.state.soirees.s.drinks.map(e => `${e.p}${e.t}`), ['A1', 'A2'], 'une soirée absente ici est reprise');
  assert.ok(mer2.ops.some(o => o.key === 'soirees'));
  const mer3 = importPlan({ ...local2, soirees: mer2.state.soirees }, parsed, 'merge');
  assert.ok(!mer3.ops.some(o => o.key === 'soirees'), 'deuxième fusion : rien à écrire');
});
