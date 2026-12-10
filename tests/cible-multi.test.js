import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeCible, normalizeCible, isCible, CibleError, CIBLE_GAMES, CIBLE_RACE, cibleRanking } from '../src/engine/cible.js';
import { FUN } from '../src/engine/fun.js';
import { ds } from './helpers.js';

const cfg = (exercise, players = ['A', 'B'], seed = 's') => ({ game: 'cible', exercise, players, seed });
const SERPENT = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
const lap = () => SERPENT.join(' ');

test('configuration', () => {
  assert.deepEqual([...CIBLE_RACE], ['serpent', 'rebours', 'cent']);
  assert.equal(CIBLE_GAMES.length, 9);
  assert.ok(CIBLE_GAMES.every(k => FUN[k]));
  assert.ok(isCible({ config: { game: 'cible' } }));
  assert.throws(() => normalizeCible(cfg('killer')), CibleError);
  assert.throws(() => normalizeCible(cfg('golf', [])), CibleError);
  assert.equal(normalizeCible({ game: 'cible', exercise: 'golf', players: ['A'] }).seed, '');
  assert.ok(Object.isFrozen(normalizeCible(cfg('golf'))));
});

test('volées à tour de rôle', () => {
  const s = computeCible(cfg('golf'), ds('0 0 0 0'));
  assert.equal(s.currentPlayer, 1);
  assert.equal(s.dartNumber, 2);
  assert.equal(s.visits.length, 1);
  assert.equal(s.visits[0].round, 1);
  assert.equal(s.players[1].darts.length, 1);
  assert.equal(s.round, 1);
  const t = computeCible(cfg('golf'), ds('0 0 0 0 0 0'));
  assert.equal(t.currentPlayer, 0);
  assert.equal(t.round, 2);
});

test('golf à deux jusqu\'au bout, classement et égalité', () => {
  // A : T1 puis trous suivants au triple ; B : simples. Un trou = une fléchette si touché.
  const a = [], b = [];
  for (let h = 1; h <= 9; h++) { a.push(`T${h}`); b.push(`S${h}`); }
  // chaque volée d'un joueur est close après 1 fléchette ? non : la volée dure 3 fléchettes, trou fini ou pas.
  // A joue T1 T2 T3 (3 trous), B S1 S2 S3, etc.
  const seq = [];
  for (let v = 0; v < 3; v++) { seq.push(...a.slice(v * 3, v * 3 + 3)); seq.push(...b.slice(v * 3, v * 3 + 3)); }
  const s = computeCible(cfg('golf'), ds(seq.join(' ')));
  assert.equal(s.status, 'finished');
  assert.equal(s.players[0].score, 9);
  assert.equal(s.players[1].score, 27);
  assert.equal(s.winner, 0);
  assert.deepEqual(s.winners, [0]);
  assert.deepEqual(cibleRanking(s), [{ player: 0, place: 1 }, { player: 1, place: 2 }]);
  assert.equal(s.dartNumber, null);
  assert.throws(() => computeCible(cfg('golf'), ds(`${seq.join(' ')} 0`)), e => e.code === 'OVER');
  // égalité
  const eq = [];
  for (let v = 0; v < 3; v++) { eq.push(...a.slice(v * 3, v * 3 + 3)); eq.push(...a.slice(v * 3, v * 3 + 3)); }
  const t = computeCible(cfg('golf'), ds(eq.join(' ')));
  assert.equal(t.winner, null);
  assert.deepEqual(t.winners, [0, 1]);
  assert.deepEqual(t.ranking.map(r => r.place), [1, 1]);
});

test('serpent : fin de tour quand le premier boucle', () => {
  // A boucle en 20 fléchettes = 7 volées (la dernière à 2 fléchettes), B joue 6 volées de 3 ratées avant
  const all = SERPENT.map(x => String(x));
  const aDarts = [...all];
  const seq = [];
  let ai = 0;
  for (let v = 0; v < 7; v++) {
    const take = aDarts.slice(ai, ai + 3); ai += take.length;
    seq.push(...take);
    if (v < 6) seq.push('0 0 0'); else break;
  }
  let s = computeCible(cfg('serpent'), ds(seq.join(' ')));
  assert.equal(s.players[0].done, true);
  assert.equal(s.players[0].score, 20);
  assert.equal(s.status, 'playing'); // B doit encore lancer sa 7e volée
  assert.equal(s.currentPlayer, 1);
  assert.equal(s.visits.at(-1).darts.length, 2);
  s = computeCible(cfg('serpent'), ds(`${seq.join(' ')} 0 0 0`));
  assert.equal(s.status, 'finished');
  assert.equal(s.winner, 0);
  assert.equal(s.players[1].score, null);
  assert.equal(s.ranking[1].place, 2);
});

test('serpent : B boucle aussi, le tour se termine, meilleur score gagne', () => {
  // B (plus rapide) : 20 en 20 fléchettes aussi ; A 21 (un raté)
  const seq = [];
  const aList = ['0', ...SERPENT];
  const bList = [...SERPENT];
  // volées de 3 en alternance
  let ai = 0, bi = 0;
  while (ai < aList.length || bi < bList.length) {
    if (ai < aList.length) { const t = aList.slice(ai, ai + 3); ai += t.length; seq.push(...t); }
    if (bi < bList.length) { const t = bList.slice(bi, bi + 3); bi += t.length; seq.push(...t); }
  }
  const s = computeCible(cfg('serpent'), ds(seq.join(' ')));
  assert.equal(s.status, 'finished');
  assert.equal(s.players[0].score, 21);
  assert.equal(s.players[1].score, 20);
  assert.equal(s.winner, 1);
});

test('volée close dès fs.done et saut du joueur fini', () => {
  // Plus haut : A ne fait que 0 (1re volée, puis 3 ratées → perd une vie à chaque fois) : 3 vies = 4 volées
  // B joue T20 à chaque volée : toujours pas mieux que 180 non plus (égalité → perte). Ils finissent chacun.
  const seq = [];
  for (let v = 0; v < 4; v++) seq.push('0 0 0', '0 0 0'); // A, B alternent
  const s = computeCible(cfg('plushaut'), ds(seq.join(' ')));
  assert.equal(s.status, 'finished');
  assert.equal(s.players[0].score, 0);
  assert.deepEqual(s.winners, [0, 1]);
  assert.equal(s.winner, null);
  // A finit seul avant B : B enchaîne
  const t = [];
  t.push('0 0 0', 'T20 T20 T20'); // A 0 ; B 180
  t.push('0 0 0', '0 0 0');       // A 0 (vie 2), B 0 (vie 2)
  t.push('0 0 0', '0 0 0');       // A vie 1 ; B vie 1
  t.push('0 0 0', 'T20 T20 T20'); // A vie 0 → fini ; B 180 pas > 0... prev 0 → réussi
  const u = computeCible(cfg('plushaut'), ds(t.join(' ')));
  assert.equal(u.players[0].done, true);
  assert.equal(u.currentPlayer, 1);
  const v = computeCible(cfg('plushaut'), ds(`${t.join(' ')} 0 0 0`));
  assert.equal(v.currentPlayer, 1); // A est sauté
  assert.equal(v.round, 5);
});

test('Pile 100 : course à deux, reste le plus petit pour ceux qui n\'ont pas fini', () => {
  const s = computeCible(cfg('cent'), ds('T20 20 20'));
  assert.equal(s.players[0].done, true);
  assert.equal(s.players[0].score, 3);
  assert.equal(s.status, 'playing');
  assert.equal(s.currentPlayer, 1);
  const t = computeCible(cfg('cent'), ds('T20 20 20 20 20 20'));
  assert.equal(t.status, 'finished');
  assert.equal(t.winner, 0);
  assert.equal(t.players[1].fs.extra.remaining, 40);
  assert.equal(t.players[1].score, null);
  const u = computeCible(cfg('cent'), ds('T20 0 0 20 0 0'));
  assert.equal(u.status, 'playing');
  assert.equal(u.winners.length, 0);
  assert.deepEqual(u.order, [0, 1]);
});

test('roulette : même tirage pour tous', () => {
  const s = computeCible(cfg('roulette', ['A', 'B', 'C']), ds('0 0 0 0 0 0 0 0 0'));
  const l = s.players.map(p => p.fs.extra.list.join());
  assert.equal(new Set(l).size, 1);
  const t = computeCible(cfg('roulette', ['A', 'B'], 'autre'), ds('0'));
  assert.notEqual(t.players[0].fs.extra.list.join(), l[0]);
});

test('solo (un joueur) et fléchette invalide', () => {
  const s = computeCible(cfg('golf', ['A']), ds('0 0 0 0'));
  assert.equal(s.currentPlayer, 0);
  assert.equal(s.round, 2);
  assert.throws(() => computeCible(cfg('golf'), [{ segment: 21, multiplier: 1 }]), e => e.code === 'DART');
});

test('Pile 100 : un dépassement ferme la volée, la main passe', () => {
  const s = computeCible(cfg('cent'), ds('20 20 20 0 0 0 T20'));
  assert.equal(s.visits.length, 3, 'la volée de A est close au dépassement');
  assert.equal(s.currentPlayer, 1, 'la main passe à B');
  assert.equal(s.players[0].fs.extra.remaining, 40, 'A reste à 60');
});

test('classement d\'une partie abandonnée sans course : score courant, dans le bon sens', () => {
  const g = computeCible(cfg('golf'), ds('S1'));
  assert.doesNotThrow(() => g.ranking);
  const sh = computeCible(cfg('shanghai'), ds('S1 S1 S1 0 0 0'));
  assert.equal(sh.ranking[0].player, 0);
});
