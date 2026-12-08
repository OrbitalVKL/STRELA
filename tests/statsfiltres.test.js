// Filtres communs des écrans Stats (lot C1a) : période, départ, source, plage, description, mémorisation. Pur, sans DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FILTERS, normalizeFilters, isDefault, applyFilters, describeFilters, activeCount, periodText, startText, dayBounds, isoDay,
} from '../src/engine/statsfilter.js';

const DAY = 86400000;
const NOW = new Date(2026, 11, 8, 12, 0, 0).getTime();
const x01 = (id, daysAgo, start, extra = {}) => ({ id, startedAt: NOW - daysAgo * DAY, config: { players: ['a', 'b'], startScore: start }, darts: [], ...extra });
const ck = (id, daysAgo, extra = {}) => ({ id, startedAt: NOW - daysAgo * DAY, config: { players: ['a', 'b'], game: 'cricket' }, darts: [], ...extra });
const GAMES = [x01('g1', 1, 301), x01('g2', 10, 501), x01('g3', 40, 301, { online: { code: 'X' } }), x01('g4', 3, 101)];
const CK = [ck('c1', 2), ck('c2', 20, { online: {} })];
const ids = r => [r.games.map(g => g.id), r.ckGames.map(g => g.id)];

test('valeurs par défaut : tout, tous les départs, toutes les sources', () => {
  assert.deepEqual(normalizeFilters(undefined), DEFAULT_FILTERS);
  assert.deepEqual(normalizeFilters(null), DEFAULT_FILTERS);
  assert.ok(isDefault(undefined));
  assert.equal(DEFAULT_FILTERS.period, 'tout');
  assert.deepEqual(ids(applyFilters(GAMES, CK, undefined, 'a', NOW)), [['g1', 'g2', 'g3', 'g4'], ['c1', 'c2']]);
  assert.deepEqual(describeFilters(DEFAULT_FILTERS), []);
});

test('réglage abîmé ou ancien : repli sur les valeurs par défaut, sans exception', () => {
  assert.deepEqual(normalizeFilters({ period: 'hier', start: 999, source: 'x', exercise: 4, set: '' }), DEFAULT_FILTERS);
  assert.deepEqual(normalizeFilters({ period: { from: 5, to: 1 } }).period, 'tout'); // plage à l'envers
  assert.equal(normalizeFilters({ start: '301' }).start, 301); // nombre écrit en texte
  assert.equal(normalizeFilters('n\'importe quoi').period, 'tout');
});

test('période : 7 jours, 30 jours, tout', () => {
  assert.deepEqual(ids(applyFilters(GAMES, CK, { period: '7j' }, 'a', NOW)), [['g1', 'g4'], ['c1']]);
  assert.deepEqual(ids(applyFilters(GAMES, CK, { period: '30j' }, 'a', NOW)), [['g1', 'g2', 'g4'], ['c1', 'c2']]);
  assert.deepEqual(ids(applyFilters(GAMES, CK, { period: 'tout' }, 'a', NOW)), [['g1', 'g2', 'g3', 'g4'], ['c1', 'c2']]);
});

test('plage de dates : jours entiers, bornes comprises', () => {
  const from = dayBounds('2026-11-28').from; // g2 est à J-10 = 28/11
  const to = dayBounds('2026-12-06').to; // g4 (J-3 = 5/12) et c1 (J-2 = 6/12) dedans, g1 (J-1 = 7/12) dehors
  const r = applyFilters(GAMES, CK, { period: { from, to } }, 'a', NOW);
  assert.deepEqual(ids(r), [['g2', 'g4'], ['c1']]);
  assert.equal(dayBounds('pas une date'), null);
  assert.equal(isoDay(from), '2026-11-28');
  assert.equal(periodText({ from, to }), 'du 28/11 au 06/12');
});

test('départ : un départ écarte le Cricket, « cricket » écarte le X01', () => {
  assert.deepEqual(ids(applyFilters(GAMES, CK, { start: 301 }, 'a', NOW)), [['g1', 'g3'], []]);
  assert.deepEqual(ids(applyFilters(GAMES, CK, { start: 101 }, 'a', NOW)), [['g4'], []]);
  assert.deepEqual(ids(applyFilters(GAMES, CK, { start: 'cricket' }, 'a', NOW)), [[], ['c1', 'c2']]);
  assert.deepEqual(ids(applyFilters(GAMES, CK, { start: 'tous' }, 'a', NOW)), [['g1', 'g2', 'g3', 'g4'], ['c1', 'c2']]);
});

test('départ d\'un joueur à handicap : le départ du joueur choisi compte', () => {
  const h = x01('h', 1, 501, { config: { players: ['a', 'b'], startScore: 501, starts: [301, 501] } });
  assert.deepEqual(ids(applyFilters([h], [], { start: 301 }, 'a', NOW)), [['h'], []]);
  assert.deepEqual(ids(applyFilters([h], [], { start: 301 }, 'b', NOW)), [[], []]);
});

test('source : locales ou en ligne (champ online)', () => {
  assert.deepEqual(ids(applyFilters(GAMES, CK, { source: 'enligne' }, 'a', NOW)), [['g3'], ['c2']]);
  assert.deepEqual(ids(applyFilters(GAMES, CK, { source: 'locales' }, 'a', NOW)), [['g1', 'g2', 'g4'], ['c1']]);
});

test('filtres combinés, listes d\'origine intactes', () => {
  const before = JSON.stringify([GAMES, CK]);
  assert.deepEqual(ids(applyFilters(GAMES, CK, { period: '30j', start: 301, source: 'locales' }, 'a', NOW)), [['g1'], []]);
  assert.equal(JSON.stringify([GAMES, CK]), before);
});

test('describeFilters : seulement les filtres actifs, dans l\'ordre', () => {
  assert.deepEqual(describeFilters({ period: '30j' }), ['Période : 30 jours']);
  assert.deepEqual(describeFilters({ period: '7j', start: 301, source: 'enligne' }), ['Période : 7 jours', 'Départ : 301', 'Source : en ligne']);
  assert.deepEqual(describeFilters({ start: 'cricket', exercise: 'vingt', set: 'ds-1' }), ['Départ : Cricket', 'Exercice : vingt', 'Jeu : ds-1']);
  assert.equal(activeCount({ period: '30j', start: 301 }), 2);
  assert.equal(isDefault({ period: '30j' }), false);
  assert.equal(isDefault({ period: 'tout', start: 'tous' }), true);
  assert.equal(startText('tous'), 'tous les départs');
  assert.equal(startText(301), 'départ 301');
  assert.equal(periodText('30j'), '30 jours');
});

test('mémorisation : le réglage est un objet JSON qui revient identique', () => {
  const f = normalizeFilters({ period: { from: 1000, to: 2000 }, start: 501, source: 'locales' });
  assert.deepEqual(normalizeFilters(JSON.parse(JSON.stringify(f))), f);
  assert.deepEqual(normalizeFilters(f), f);
});
