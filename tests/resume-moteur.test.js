// Résumé d'une partie (lot C2) : moteur seul. Cricket comparé par manche et à même nombre de manches, partie abandonnée sans
// flèche, phrase à la 3e personne, un seul calcul par (partie, joueur).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cricketSummaryOf, x01Summary, progressPhrase, cacheInfo } from '../src/engine/resume.js';
import { ds } from './helpers.js';

const H = 3600e3;
const ck = (id, at, text, cfg = {}, over = {}) => ({ id, startedAt: at, endedAt: at + 600e3, abandoned: false, validated: ds(text).length,
  config: { game: 'cricket', players: ['a', 'b'], mode: 'sans', legsToWin: 1, ...cfg }, darts: ds(text), ...over });
const ONE = 'T20 T19 T18 0 0 0 T17 T16 T15 0 0 0 S25 D25';           // « a » ferme tout : 21 marques en 8 fléchettes
const TWO = `${ONE} 0 0 0 T20 T19 T18 0 0 0 T17 T16 T15 0 0 0 S25 D25`; // « b » commence la 2e manche, « a » gagne encore
const tile = (sum, k) => sum.tiles.find(t => t.k === k);

test('Cricket : marques et fléchettes pour finir par manche, comparées à même mode et même nombre de manches', () => {
  const one = ck('k1', 0, ONE);
  const two = ck('k2', 10 * H, TWO, { legsToWin: 2 });
  const two2 = ck('k3', 20 * H, TWO, { legsToWin: 2 });
  // la partie en 2 manches : 21 marques par manche, 8 fléchettes par manche gagnée ; pas d'habitude venant des parties en 1 manche
  const s = cricketSummaryOf(two, 'a', [one, two]);
  assert.equal(tile(s, 'marks').value, 21);
  assert.equal(tile(s, 'dartsToFinish').value, 8);
  assert.equal(tile(s, 'marks').habit, null);
  assert.equal(tile(s, 'marks').sense, null, 'pas de flèche trompeuse entre 1 et 2 manches');
  assert.equal(tile(s, 'dartsToFinish').sense, null);
  // et dans l'autre sens
  assert.equal(tile(cricketSummaryOf(one, 'a', [one, two]), 'marks').habit, null);
  // même nombre de manches : comparaison faite, égale
  const s3 = cricketSummaryOf(two2, 'a', [one, two, two2]);
  assert.equal(tile(s3, 'marks').habit, 21);
  assert.equal(tile(s3, 'marks').sense, 'egal');
  // un autre mode ne compte pas non plus
  const pts = ck('k4', 5 * H, ONE, { mode: 'points' });
  assert.equal(tile(cricketSummaryOf(one, 'a', [pts, one]), 'marks').habit, null);
});

test('Partie abandonnée : valeurs et habitude, jamais de flèche ; phrase vide', () => {
  const before = ck('k1', 0, ONE);
  const gone = ck('k2', 5 * H, 'T20 T19 T18 0 0 0 S17 S16 S15 0 0 0', {}, { abandoned: true });
  const s = cricketSummaryOf(gone, 'a', [before, gone]);
  assert.equal(tile(s, 'marks').habit, 21);
  assert.ok(s.tiles.every(t => t.sense === null));
  assert.equal(s.phrase, '');
});

test('Phrase de progression : 3e personne pour un autre joueur que le profil principal', () => {
  const tiles = [{ dir: 1, value: 60, habit: 50, sense: 'mieux', word: 'ta plus forte volée' }, { dir: 1, value: 1, habit: 2, sense: 'moins', word: 'les doubles' }];
  assert.match(progressPhrase(tiles), /en progrès sur ta plus forte volée/i);
  assert.match(progressPhrase(tiles, { third: true }), /en progrès sur sa plus forte volée/i);
  const egal = [{ dir: 1, value: 1, habit: 1, sense: 'egal', word: 'la moyenne' }];
  assert.equal(progressPhrase(egal), 'Une partie dans ton habitude.');
  assert.equal(progressPhrase(egal, { third: true }), 'Une partie dans son habitude.');
});

test('Un seul calcul de statistiques par (partie, joueur), refait si la partie change', () => {
  const g = { id: 'x1', startedAt: 0, endedAt: 1, abandoned: false, validated: 9, config: { startScore: 301, outMode: 'double', legsToWin: 1, players: ['a', 'b'] }, darts: ds('T20 T20 T20 S1 S1 S1 T20 S11 D25') };
  const h = { ...g, id: 'x0', startedAt: -1e6, darts: ds('T19 T19 T19 S1 S1 S1') };
  const n0 = cacheInfo.computed;
  const first = x01Summary(g, 'a', [h, g]);
  assert.equal(cacheInfo.computed - n0, 2, 'la partie et une partie de l\'habitude : un calcul chacune pour 6 tuiles');
  const again = x01Summary(g, 'a', [h, g]);
  assert.equal(cacheInfo.computed - n0, 2, 'rien recalculé au rafraîchissement');
  assert.deepEqual(again.tiles, first.tiles);
  g.darts = ds('T20 T20 T20 S1 S1 S1 T20 S11 S25');
  x01Summary(g, 'a', [h, g]);
  assert.equal(cacheInfo.computed - n0, 3, 'fléchettes changées : refait');
});
