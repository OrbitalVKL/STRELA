// 0.35.0 (bilan de soirée tous jeux) : soireeModel prend toutes les parties de la soirée (X01, Cricket, Killer, jeux de cible),
// classe les joueurs sur toutes les parties, donne à chacun un bloc par jeu joué (HPV, qui n'a joué qu'au Cricket, a ses
// chiffres), liste les parties dans l'ordre et lit les verres dans le registre.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ds } from './helpers.js';
import { soireeModel } from '../src/engine/soiree.js';
import { rankAll, partyOutcome, killerPlayerStats, ciblePlayerStats } from '../src/engine/ranking.js';
import { computeKiller } from '../src/engine/killer.js';
import { SECTORS } from '../src/engine/board.js';

const T0 = 1_700_000_000_000;
const MIN = 60e3;
const x01 = (id, at, players, darts) => ({ id, soiree: 's', startedAt: T0 + at * MIN, endedAt: T0 + (at + 10) * MIN, config: { players, startScore: 101, outMode: 'single', legsToWin: 1 }, darts: ds(darts), validated: ds(darts).length, abandoned: false });
// A gagne : deux volées à 3 fléchettes, puis T20 S20 S18 (98 restants).
const X1 = x01('x1', 0, ['A', 'B'], 'S1 S1 S1  S1 S1 S1  T20 S20 S18');
const X2 = x01('x2', 12, ['B', 'A'], 'S1 S1 S1  S1 S1 S1  T20 S20 S18'); // B gagne
const CK = { id: 'c1', soiree: 's', startedAt: T0 + 30 * MIN, endedAt: T0 + 50 * MIN, config: { game: 'cricket', players: ['A', 'H'], mode: 'cutthroat', legsToWin: 1 }, darts: ds('T20 S20 0  T19 S19 0  T20 0 0'), validated: 9, abandoned: false };
const KFIN = 'S17 S3 S11  S17 S17 S17  D3 D3 0  S11 0 0  T3 T3 0  S11 T17';
const KL = { id: 'k1', soiree: 's', startedAt: T0 + 60 * MIN, endedAt: T0 + 75 * MIN, config: { game: 'killer', players: ['A', 'B', 'C'] }, darts: ds(KFIN), validated: ds(KFIN).length, abandoned: false };
const SERP_FIN = (() => {
  const mine = SECTORS.map(x => `S${x}`);
  const theirs = ['S20 S1 0', 'S18 0 0', '0 0 0', '0 0 0', '0 0 0', '0 0 0', '0 0 S4'];
  const out = [];
  for (let k = 0; k < 7; k++) out.push(mine.slice(k * 3, k * 3 + 3).join(' '), theirs[k]);
  return out.join('  ');
})();
const CI = { id: 'e1', soiree: 's', startedAt: T0 + 90 * MIN, endedAt: T0 + 105 * MIN, config: { game: 'cible', exercise: 'serpent', players: ['B', 'H'], seed: 'e' }, darts: ds(SERP_FIN), validated: ds(SERP_FIN).length, abandoned: false };

const reg = [{ p: 'A', t: T0 + 5 * MIN, g: 'x1', at: 3 }, { p: 'A', t: T0 + 70 * MIN, v: 0.5 }, { p: 'B', t: T0 + 100 * MIN }, { p: 'Z', t: T0 + 101 * MIN, found: true }];
const model = () => soireeModel([X1, X2, CK, KL, CI], id => id, [], { drinks: reg });

test('toutes les parties d\'une soirée y sont, quel que soit le jeu : numéros, liste chronologique, comptes par jeu', () => {
  const m = model();
  assert.equal(m.games, 5);
  assert.deepEqual(m.counts, { x01: 2, cricket: 1, killer: 1, cible: 1 });
  assert.deepEqual(m.gameList.map(g => [g.n, g.id, g.kind, g.label]), [[1, 'x1', 'x01', 'X01'], [2, 'x2', 'x01', 'X01'], [3, 'c1', 'cricket', 'CRICKET'], [4, 'k1', 'killer', 'KILLER'], [5, 'e1', 'cible', 'EXERCICE']]);
  assert.deepEqual(m.gameList.map(g => g.detail), ['101', '101', 'CUT-THROAT', '', 'Serpent']);
  assert.equal(m.gameList[0].winner, 'A');
  assert.equal(m.gameList[1].winner, 'B');
  assert.deepEqual(m.timeline.map(t => t.n), [1, 2, 3], 'la chronologie du rapport garde X01 et Cricket, avec les numéros de tous les jeux');
  assert.deepEqual(m.list.map(x => x.id), ['c1', 'x2', 'x1'], 'la liste (plus récent d\'abord) reste X01 et Cricket');
});

test('HPV, qui n\'a joué qu\'au Cricket (et à un exercice), a ses chiffres', () => {
  const m = model();
  const h = m.rows.find(r => r.id === 'H');
  assert.equal(h.by.x01, null, 'pas de bloc X01');
  assert.equal(h.by.cricket.played, 1);
  assert.ok(h.by.cricket.marks > 0 && h.by.cricket.mpr > 0, 'marques et MPR');
  assert.equal(h.by.cricket.bestVisit, h.ck.bestVisit);
  assert.equal(h.by.killer, null);
  assert.equal(h.by.cible.played, 1);
  assert.equal(h.by.cible.list[0].exercise, 'serpent');
  assert.equal(h.by.cible.list[0].place, 2);
  assert.equal(h.played, 2);
});

test('Killer : vainqueur = dernier en vie, éliminations et volées killer comptées par joueur', () => {
  const s = computeKiller(KL.config, KL.darts);
  assert.equal(s.status, 'finished');
  const winner = KL.config.players[s.winner];
  const o = partyOutcome(KL);
  assert.deepEqual(o.winners, [winner]);
  const by = Object.fromEntries(['A', 'B', 'C'].map(id => [id, killerPlayerStats([KL], id)]));
  assert.equal(by[winner].won, 1);
  assert.equal(['A', 'B', 'C'].reduce((n, id) => n + by[id].won, 0), 1);
  const kills = ['A', 'B', 'C'].reduce((n, id) => n + by[id].kills, 0);
  assert.equal(kills, s.stats.filter((x, q) => x.outBy !== null && x.outBy !== q).length, 'éliminations = joueurs éliminés par un autre');
  const m = model();
  assert.deepEqual(m.rows.find(r => r.id === winner).by.killer.won, 1);
  assert.equal(m.rows.find(r => r.id === 'A').by.killer.played, 1);
  assert.equal(m.rows.find(r => r.id === 'H').by.killer, null);
});

test('jeux de cible : vainqueur = première place du classement de la partie', () => {
  const o = partyOutcome(CI);
  assert.equal(o.finished, true);
  assert.deepEqual(o.winners, ['B'], 'B boucle le tour, H non');
  assert.equal(ciblePlayerStats([CI], 'B').won, 1);
  assert.equal(ciblePlayerStats([CI], 'B').list[0].place, 1);
  assert.equal(ciblePlayerStats([CI], 'H').won, 0);
});

test('classement tous jeux : victoires et parties de chaque jeu', () => {
  const m = model();
  const r = Object.fromEntries(m.ranking.map(x => [x.id, x]));
  assert.deepEqual(r.A.x01, { played: 2, won: 1, average: r.A.x01.average });
  assert.equal(r.A.cricket.played, 1);
  assert.equal(r.A.killer.played, 1);
  assert.equal(r.H.played, 2);
  // victoires = X01 + Cricket + Killer + cible
  for (const id of ['A', 'B', 'C', 'H']) assert.equal(r[id].won, r[id].x01.won + r[id].cricket.won + r[id].killer.won + r[id].cible.won, id);
  assert.equal(m.ranking.reduce((n, x) => n + x.won, 0), 2 + 0 + 1 + 1, 'deux X01 + un Cricket (non fini : 0) + Killer + cible');
  // l'ordre du classement fixe celui des rangées
  assert.deepEqual(m.rows.map(x => x.id), m.ranking.map(x => x.id));
  // sans parties de Killer ni de cible : même classement que rankAll sur X01 + Cricket
  assert.deepEqual(rankAll([X1, X2], [CK]).map(x => [x.id, x.won]), soireeModel([X1, X2, CK], id => id).ranking.map(x => [x.id, x.won]));
});

test('verres lus dans le registre : total, litres, buveurs, par joueur, par heure', () => {
  const m = model();
  assert.equal(m.drinks, 5, '1 + pinte (2) + 1 + 1');
  assert.equal(m.tally.pints, 1);
  assert.equal(m.liters, 0.25 + 0.5 + 0.25 + 0.25, 'verre = 0,25 L ; pinte = 0,5 L');
  assert.equal(m.drinkers, 3);
  assert.deepEqual(Object.fromEntries(m.drinkRows.filter(r => r.units).map(r => [r.id, r.units])), { A: 3, B: 1, Z: 1 });
  assert.equal(m.rows.find(r => r.id === 'A').drinks, 3);
  assert.ok(m.drinkRows.some(r => r.id === 'Z'), 'un buveur sans partie compte aussi');
  assert.equal(m.drinkByHour.reduce((n, x) => n + x.units, 0), 5);
  assert.ok(m.drinkByHour.length >= 2);
  // sans registre : les verres des parties X01 comme avant
  const old = soireeModel([{ ...X1, drinks: { A: [{ t: T0, at: 0 }] } }], id => id);
  assert.equal(old.drinks, 1);
});
