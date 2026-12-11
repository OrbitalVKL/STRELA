// 0.35.0 (export de soirée) : les moments d'une soirée, recalculés depuis les fléchettes (src/engine/moments.js) — moto d'Angélina,
// roi des uns 1·5·1, série de volées sous 20, bust, 100+, meilleure volée de Cricket, défis, verres du registre. Rien n'est enregistré.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ds } from './helpers.js';
import { soireeModel } from '../src/engine/soiree.js';
import { soireeMoments, MOCK_KINDS, QUOTED_KINDS } from '../src/engine/moments.js';
import { motoFlop, isAngelina, flop } from '../src/engine/ranking.js';
import { computeCricket } from '../src/engine/cricket.js';
import { computeState } from '../src/engine/x01.js';
import { gameDefis } from '../src/engine/defis.js';
import { SPEECH } from '../src/ui/feedback.js';

const T0 = 1_700_000_000_000;
const MIN = 60e3;
const NAMES = { a: 'Angélina', t: 'Tsia' };
const name = id => NAMES[id] || id;
// Partie courte à deux (101, double) : A = Angélina, B = Tsia ; une volée à la fois, A puis B.
//  A1 S5 S6 S7 = 18 → moto ; B1 S1 S5 S1 = 7 → roi des uns ; A2 60 ; B2 S3 S2 S1 = 6 → sous 20 ; A3 T20 sur 23 → bust ;
//  B3 S2 S3 S1 = 6 → 3e volée de suite sous 20 : série.
const D1 = 'S5 S6 S7  S1 S5 S1  S20 S20 S20  S3 S2 S1  T20  S2 S3 S1';
const G1 = { id: 'g1', startedAt: T0, endedAt: T0 + 20 * MIN, config: { players: ['a', 't'], startScore: 101, outMode: 'double', legsToWin: 1 }, darts: ds(D1), validated: ds(D1).length, abandoned: false, defis: 'souvent' };
// Solo à 501 : T20 T20 S20 = 140 → volée à 100+.
const D2 = 'T20 T20 S20';
const G2 = { id: 'g2', startedAt: T0 + 60 * MIN, endedAt: T0 + 70 * MIN, config: { players: ['a'], startScore: 501, outMode: 'double', legsToWin: 1 }, darts: ds(D2), validated: 3, abandoned: false };
const CKD = 'T20 S20 0  T19 S19 0  T20 0 0';
const CK = { id: 'c1', startedAt: T0 + 80 * MIN, endedAt: T0 + 95 * MIN, config: { game: 'cricket', players: ['a', 't'], mode: 'cutthroat', legsToWin: 1 }, darts: ds(CKD), validated: ds(CKD).length, abandoned: false };
const REG = [{ p: 'a', t: T0 + MIN, g: 'g1' }, { p: 't', t: T0 - 5 * MIN }, { p: 't', t: T0 + 65 * MIN, v: 0.5 }];

const build = (quote = null) => {
  const all = [G1, G2, CK];
  const m = soireeModel([G1, G2], name, [CK], { drinks: REG });
  return soireeMoments(all, m, { name, drinks: REG, quote });
};

test('la règle de la moto est unique (moteur) : l\'écran de jeu l\'importe, il ne la redéfinit pas', () => {
  assert.equal(isAngelina('  Angélina '), true);
  assert.equal(isAngelina('Tsia'), false);
  const st = computeState(G1.config, ds('S5 S6 S7'));
  assert.deepEqual(flop(st), { kind: 'low', value: 18 });
  assert.deepEqual(motoFlop(flop(st), st.lastVisit, () => 'Angélina'), { kind: 'moto', value: 18 });
  assert.deepEqual(motoFlop(flop(st), st.lastVisit, () => 'Tsia'), { kind: 'low', value: 18 });
  const src = readFileSync(new URL('../src/ui/screens/game.js', import.meta.url), 'utf8');
  assert.ok(!/function motoFlop|const isAngelina/.test(src), 'plus de seconde règle dans game.js');
  assert.match(src, /import \{[^}]*motoFlop[^}]*\} from '..\/..\/engine\/ranking.js'/);
});

test('une partie courte : moto, roi des uns, sous 20, bust et série, dans l\'ordre des volées, une moquerie par volée', () => {
  const r = build();
  const g1 = r.games[0];
  assert.deepEqual(g1.moments.filter(m => MOCK_KINDS.includes(m.kind)).map(m => [m.kind, m.name, m.value]),
    [['moto', 'Angélina', 18], ['uns', 'Tsia', 7], ['low', 'Tsia', 6], ['bust', 'Angélina', 23], ['serie', 'Tsia', 3]]);
  const moto = g1.moments[0];
  assert.deepEqual(moto.darts, ['S5', 'S6', 'S7']);
  assert.deepEqual(moto.values, [5, 6, 7]);
  assert.equal(moto.remaining, 101);
  assert.deepEqual(g1.moments.find(m => m.kind === 'uns').darts, ['S1', 'S5', 'S1']);
  assert.equal(g1.moments.find(m => m.kind === 'bust').remaining, 23);
  assert.equal(r.mockeries.total, 5);
  assert.deepEqual(r.mockeries.byPlayer, { a: 2, t: 3 });
  assert.deepEqual(Object.fromEntries(Object.entries(r.palmares).map(([k, v]) => [k, v.count])), { moto: 1, uns: 1, low: 1, bust: 1, serie: 1, ton: 1, volee: 1, ...(r.palmares.defi ? { defi: r.palmares.defi.count } : {}) });
  assert.deepEqual(r.palmares.bust.byPlayer, { a: 1 });
});

test('100+ en X01, meilleure volée de Cricket, numéros et jeu de chaque partie', () => {
  const r = build();
  assert.deepEqual(r.games.map(g => [g.n, g.kind, g.id]), [[1, 'x01', 'g1'], [2, 'x01', 'g2'], [3, 'cricket', 'c1']]);
  const ton = r.games[1].moments.find(m => m.kind === 'ton');
  assert.deepEqual([ton.name, ton.value, ton.darts], ['Angélina', 140, ['T20', 'T20', 'S20']]);
  const st = computeCricket(CK.config, CK.darts);
  const best = Math.max(...st.visits.map(v => v.marks));
  const v = r.games[2].moments.find(m => m.kind === 'volee');
  assert.equal(v.value, best);
  assert.equal(v.player, CK.config.players[st.visits.find(x => x.marks === best).player]);
  assert.equal(r.games[0].darts, ds(D1).length);
});

test('défis réussis (ceux de gameDefis) et verres du registre rangés dans la partie en cours', () => {
  const r = build();
  const ok = gameDefis(G1, computeState(G1.config, G1.darts)).filter(d => d.ok);
  assert.equal(r.games[0].moments.filter(m => m.kind === 'defi').length, ok.length);
  ok.forEach(d => assert.ok(r.games[0].moments.some(m => m.kind === 'defi' && m.key === d.key && m.player === G1.config.players[d.player])));
  const verres = r.games.map(g => (g.moments.find(m => m.kind === 'verres') || {}).byPlayer || null);
  // g (partie 1) ; verre avant la première partie → partie 1 ; pinte à l'heure de la partie 2 → 2 verres de 25 cl dans la partie 2
  assert.deepEqual(verres, [{ a: 1, t: 1 }, { t: 2 }, null]);
});

test('phrases citées : la première réplique de la liste, seulement pour moto, roi des uns et bust', () => {
  assert.deepEqual([...QUOTED_KINDS], ['moto', 'uns', 'bust']);
  const r = build((k, n, v) => SPEECH.flop(k, n, v, 0));
  const q = Object.fromEntries(r.games[0].moments.filter(m => m.quote).map(m => [m.kind, m.quote]));
  assert.deepEqual(q, {
    moto: 'Et Angélina part dans le fossé !',
    uns: 'Atila, le roi des uns ! Là où passe Tsia, le vingt ne repousse pas.',
    bust: 'Bust ! On applaudit Angélina !',
  });
  assert.ok(r.games[0].moments.filter(m => !QUOTED_KINDS.includes(m.kind)).every(m => !('quote' in m)));
  // la même soirée dessinée deux fois cite les mêmes phrases
  assert.deepEqual(build((k, n, v) => SPEECH.flop(k, n, v, 0)).games[0].moments, r.games[0].moments);
});

test('sans parties : rien (liste vide, palmarès vide)', () => {
  const m = soireeModel([], name, [], {});
  const r = soireeMoments([], m);
  const { loosers, ...rest } = r;
  assert.deepEqual(rest, { games: [], palmares: {}, mockeries: { total: 0, byPlayer: {} } });
  assert.equal(loosers.grand, null); // 0.36.0 : pas de moquerie, pas de grand looser
});
