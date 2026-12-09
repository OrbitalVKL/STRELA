// Lot C4 (0.28.1), revue : une seule règle pour rattacher le Cricket à une soirée (engine/soiree.js), partagée par le tableau de
// bord, Stats › Parties et l'Historique ; seules comptent les parties jouées (aucune coquille) et les joueurs de la soirée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { g1, g2, ck1 } from './stats-reference.fixtures.js';
import { store, tourneeDrinks } from '../src/ui/store.js';
import { soireeModel, soireeCricketGames, cricketBySoiree, cricketSoireeMap } from '../src/engine/soiree.js';
import { groupSessions, sessionWinner, gameRow } from '../src/engine/statsparties.js';

const T0 = new Date(2026, 11, 5, 21, 0).getTime();
const MIN = 60e3, H = 3600e3;
const at = (g, min, extra = {}) => ({ ...g, startedAt: T0 + min * MIN, endedAt: T0 + (min + 15) * MIN, ...extra });
const shell = (g, min, extra = {}) => at({ ...g, darts: [] }, min, extra);

test('séance (Stats), Historique et tableau de bord annoncent les mêmes parties et le même vainqueur', () => {
  const x1 = at(g1, 0, { soiree: 's1' }), x2 = at(g2, 20, { soiree: 's1' }), c = at(ck1, 40);
  const ck = soireeCricketGames([x1, x2], [c]);
  assert.deepEqual(ck.map(g => g.id), ['ck1'], 'le Cricket est rattaché à la soirée');
  const m = soireeModel([x1, x2], id => id, ck);
  const map = cricketSoireeMap([x1, x2], [c]);
  assert.equal(map.get('ck1'), 's1');
  const sessions = groupSessions([x1, x2, c], 'A', map);
  assert.equal(sessions.length, 1, 'une seule séance : la soirée');
  assert.equal(sessions[0].soiree, 's1');
  assert.equal(sessions[0].games.length, m.games, 'même nombre de parties');
  // Sans la carte, le Cricket restait seul dans une séance du jour (l'ancien écart avec le tableau de bord).
  assert.equal(groupSessions([x1, x2, c], 'A').length, 2);
  // Même vainqueur : le classement de la soirée (victoires X01 + Cricket) et celui de la séance.
  const w = sessionWinner(sessions[0].games.map((g, i) => gameRow(g, 'A', i + 1)));
  assert.deepEqual([...w.ids].sort(), m.ranking.filter(r => r.won === m.ranking[0].won).map(r => r.id).sort());
});

test('un Cricket joué après minuit, moins de six heures après la fin, reste de la soirée', () => {
  // Soirée finie après minuit ; Cricket à 1 h 30 du matin : « jour de soirée » identique, mais aussi vrai à cheval sur deux jours.
  const x1 = at(g1, 0, { soiree: 's1' });
  const late = at(ck1, 4 * 60 + 40); // 01 h 40 le lendemain, moins de 6 h après la fin
  const map = cricketSoireeMap([x1], [late]);
  assert.equal(map.get('ck1'), 's1');
});

test('un Cricket sans joueur de la soirée n\'y est pas rattaché', () => {
  const x1 = at(g1, 0, { soiree: 's1' });
  const other = at({ ...ck1, id: 'ckX', config: { ...ck1.config, players: ['Z', 'Y'] } }, 30);
  assert.deepEqual(soireeCricketGames([x1], [other]).map(g => g.id), []);
  const partly = at({ ...ck1, id: 'ckP', config: { ...ck1.config, players: ['B', 'Y'] } }, 30);
  assert.deepEqual(soireeCricketGames([x1], [partly]).map(g => g.id), ['ckP'], 'un seul joueur en commun suffit');
});

test('une partie sans fléchette ne compte pas : ni rattachée, ni numérotée, ni dans la fenêtre de six heures', () => {
  const x1 = at(g1, 0, { soiree: 's1' });
  const s = shell({ ...ck1, id: 'ckS', abandoned: true }, 30);
  const m = soireeModel([x1], id => id, soireeCricketGames([x1], [s]));
  assert.equal(m.games, 1, 'la coquille de Cricket n\'est pas une partie de la soirée');
  assert.deepEqual(soireeCricketGames([x1], [s]), []);
  // Une coquille X01 dans la soirée : listée (abandon) mais hors du compte et des numéros.
  const sx = shell({ ...g2, id: 'gS', abandoned: true }, 20, { soiree: 's1' });
  const m2 = soireeModel([x1, sx], id => id);
  assert.equal(m2.games, 1);
  assert.deepEqual(m2.timeline.map(t => t.n), [1]);
  assert.ok(m2.list.some(x => x.id === 'gS' && x.abandoned), 'elle reste visible en abandon');
  // Fenêtre : une coquille à + 5 h ne fait pas le pont jusqu'à une vraie partie à + 10 h.
  const bridge = shell({ ...ck1, id: 'ckB' }, 5 * 60);
  const far = at({ ...ck1, id: 'ckF' }, 10 * 60);
  assert.deepEqual(soireeCricketGames([x1], [bridge, far]).map(g => g.id), [], 'l\'inactivité se compte depuis la dernière vraie partie');
  // Séance : une coquille n'y compte pas non plus.
  assert.equal(groupSessions([x1, s], 'A')[0].games.length, 1);
});

test('un Cricket joué avant la première partie X01 est rattaché (fenêtre de six heures, après la soirée précédente)', () => {
  const c = at(ck1, 0), x1 = at(g1, 20, { soiree: 's1' });
  assert.deepEqual(soireeCricketGames([x1], [c]).map(g => g.id), ['ck1']);
  // Trop tôt (plus de six heures avant) : non.
  assert.deepEqual(soireeCricketGames([at(g1, 7 * 60, { soiree: 's1' })], [c]).map(g => g.id), []);
  // Après la fin de la soirée précédente seulement : le Cricket de 0 h vient après la soirée s0 (finie à -1 h) ? Il lui appartient.
  const s0 = at(g2, -2 * 60, { soiree: 's0', id: 'g0' }); // finit à -1 h 45
  const cBetween = at({ ...ck1, id: 'ckM' }, -30);        // juste avant s1, après s0
  const map = cricketSoireeMap([s0, x1], [cBetween]);
  assert.equal(map.get('ckM'), 's0', 'la soirée qui précède le prend d\'abord (elle finit à moins de six heures)');
  // Si la soirée précédente est finie depuis longtemps, il va à la suivante.
  const old = at(g2, -20 * 60, { soiree: 's0', id: 'g0' });
  assert.equal(cricketSoireeMap([old, x1], [cBetween]).get('ckM'), 's1');
  // Jamais à deux soirées.
  const all = cricketBySoiree([s0, x1], [cBetween]);
  assert.equal([...all.values()].flat().length, 1);
});

test('tournées notées : le numéro de la partie est celui du tableau de bord (X01 et Cricket ensemble)', () => {
  const x = (id, min, drinks) => ({ ...at(g1, min, { soiree: 'sT', id }), drinks });
  const tour = { A: [{ t: 7, at: 1 }], B: [{ t: 7, at: 1 }] };
  store.soiree = null;
  store.games = [x('a', 0, {}), x('b', 40, tour)];
  store.ckGames = [at(ck1, 20, { id: 'c1' })]; // jouée entre les deux : la partie b est la 3e du soir
  const { groups } = tourneeDrinks('sT');
  assert.equal(groups.length, 1);
  assert.equal(groups[0].n, 3);
  store.ckGames = []; store.games = [];
});
