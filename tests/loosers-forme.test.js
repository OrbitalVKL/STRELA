// 0.36.0 : palmarès des loosers (grand looser, ex æquo, aucun) et forme selon les verres (niveaux calculés depuis le registre de
// la soirée, verre hors partie compté, verdict, Cricket à part). Spécification : docs/loosers-et-forme.md. Moteur pur, sans DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ds } from './helpers.js';
import { soireeModel } from '../src/engine/soiree.js';
import { soireeMoments, LOOSER_KINDS } from '../src/engine/moments.js';
import { formByDrinks, formVerdict, atLevelText, drinksAtVisit } from '../src/engine/alcohol.js';
import { gameState } from '../src/engine/stats.js';
import { computeCricket } from '../src/engine/cricket.js';
import { LOSER_ART, loserSvg } from '../src/ui/loserart.js';

const T0 = 1_700_000_000_000;
const MIN = 60e3;
const NAMES = { a: 'Angélina', t: 'Tsia', g: 'Guillaume' };
const name = id => NAMES[id] || id;
const x01 = (id, at, players, darts, startScore = 501) => ({ id, startedAt: at, endedAt: at + 20 * MIN, config: { players, startScore, outMode: 'double', legsToWin: 1 }, darts: ds(darts), validated: ds(darts).length, abandoned: false });
const loosersOf = (games, ck = [], drinks = null) => {
  const m = soireeModel(games, name, ck, { drinks });
  return soireeMoments([...games, ...ck], m, { name, drinks }).loosers;
};

// ------------------------------------------------------------------ palmarès des loosers
// Partie à deux : A (Angélina) S5 S6 S7 : moto ; T (Tsia) 1 5 1 : roi des uns ; A 60 ; T 6 : sous 20 ; A bust (T20 sur 23) ; T 6 : série.
const D1 = 'S5 S6 S7  S1 S5 S1  S20 S20 S20  S3 S2 S1  T20  S2 S3 S1';
const G1 = x01('g1', T0, ['a', 't'], D1, 101);

test('grand looser : le joueur qui a le plus de moqueries, ses moqueries par sorte', () => {
  const lo = loosersOf([G1]);
  assert.equal(lo.total, 5);
  // Tsia : roi des uns, sous 20, série = 3 moqueries ; Angélina : moto, bust = 2.
  assert.deepEqual(lo.grand.names, ['Tsia']);
  assert.equal(lo.grand.count, 3);
  assert.match(lo.grand.detail, /1 roi des uns/);
  assert.equal(formByDrinks([], [], 'z').best, null);
  assert.equal(lo.cards.length, 6);
  assert.deepEqual(lo.cards.map(c => c.kind), LOOSER_KINDS.map(k => k[0]));
});

test('palmarès : titres dans l\'ordre, catégorie vide = PERSONNE et « bravo à tous »', () => {
  const lo = loosersOf([G1]);
  assert.deepEqual(lo.cards.map(c => c.title), ['MOTO DANS LE FOSSÉ', 'ROI DES UNS', 'ROI DU BUST', 'SÉRIE NOIRE', 'CHAMPION DU SOUS-20', 'VOLÉE À ZÉRO']);
  const zero = lo.cards.find(c => c.kind === 'zero');
  assert.equal(zero.count, 0); assert.equal(zero.who, 'PERSONNE'); assert.equal(zero.detail, 'bravo à tous');
  const uns = lo.cards.find(c => c.kind === 'uns');
  assert.equal(uns.who, 'TSIA'); assert.match(uns.detail, /1 · 5 · 1 = 7 points/);
  const moto = lo.cards.find(c => c.kind === 'moto');
  assert.equal(moto.who, 'ANGÉLINA'); assert.match(moto.detail, /partie 1/);
});

test('ex æquo : tous les noms, ordre du classement ; « ×n » seulement pour un seul plus touché', () => {
  const lo = loosersOf([G1]);
  const grand = lo.grand;
  assert.ok(grand.ids.length >= 1);
  const low = lo.cards.find(c => c.kind === 'low');
  assert.equal(low.top, 1);
  assert.ok(low.ids.length >= 2 ? !/×/.test(low.who) : true);
  // Même nombre de moqueries pour deux joueurs : les deux sont nommés.
  const two = x01('g2', T0, ['a', 't'], 'S1 S1 S1  S1 S1 S1', 101);
  const e = loosersOf([two]);
  assert.equal(e.grand.ids.length, 2);
  assert.match(e.grand.detail, /ex æquo à 1 moquerie/);
});

test('plusieurs moqueries d\'un même joueur : « NOM ×2 » et les suivants en « puis … »', () => {
  // T fait deux volées sous 20 ; A une.
  const g = x01('g3', T0, ['a', 't'], 'S5 S6 S7  S3 S2 S1  S20 S20 S20  S3 S2 S1', 501);
  const lo = loosersOf([g]);
  const low = lo.cards.find(c => c.kind === 'low' || c.kind === 'serie');
  assert.ok(low);
  const c = lo.cards.find(k => k.top === 2);
  assert.ok(c, 'une catégorie a un joueur à ×2');
  assert.match(c.who, /×2$/);
});

test('aucune moquerie : pas de grand looser, toutes les cartes vides', () => {
  const g = x01('g4', T0, ['a', 't'], 'T20 T20 T20  T20 T20 T20', 501);
  const lo = loosersOf([g]);
  assert.equal(lo.grand, null);
  assert.equal(lo.total, 0);
  assert.ok(lo.cards.every(c => c.count === 0 && c.who === 'PERSONNE'));
});

test('grand looser et roi de la soirée : mention « et pourtant roi de la soirée »', () => {
  // A finit la partie (101 : T20 T20 D... ) mais fait deux volées sous 20 avant.
  const g = x01('g5', T0, ['a', 't'], 'S1 S1 S1  T20 T20 T20  S2 S2 S2  S20 S20 S20  T20 D20', 101);
  const m = soireeModel([g], name, [], {});
  const lo = soireeMoments([g], m, { name }).loosers;
  assert.ok(lo.grand);
  if (m.ranking[0] && m.ranking[0].id === lo.grand.ids[0] && m.ranking[0].won) assert.match(lo.grand.detail, /et pourtant roi de la soirée/);
  else assert.doesNotMatch(lo.grand.detail, /roi de la soirée/);
});

test('visuels : un dessin par catégorie, en SVG sans couleur en dur', () => {
  for (const [kind] of LOOSER_KINDS) assert.ok(LOSER_ART[kind], kind);
  for (const k of ['grand', 'verre']) assert.ok(LOSER_ART[k]);
  for (const k of Object.keys(LOSER_ART)) {
    const svg = loserSvg(k);
    assert.match(svg, /^<svg class="lo-ico/);
    assert.doesNotMatch(svg, /#[0-9a-f]{3,6}|rgb\(/i);
  }
  const css = readFileSync(new URL('../assets/app.css', import.meta.url), 'utf8');
  assert.match(css, /\.lo-ico \{[^}]*stroke: currentColor/);
});

// ------------------------------------------------------------------ forme selon les verres
// Deux parties de 9 fléchettes de A : la 2e après un verre pris HORS partie (registre, sans `g`).
const FA = x01('f1', T0, ['a'], 'S10 S10 S10  S10 S10 S10  S10 S10 S10');          // 30 de moyenne à jeun
const FB = x01('f2', T0 + 60 * MIN, ['a'], 'S20 S20 S20  S20 S20 S20  S20 S20 S20'); // 60 après un verre
const withState = gs => gs.map(g => ({ game: g, state: gameState(g) }));

test('niveaux : un verre pris hors partie compte (registre), moyenne par niveau, au top', () => {
  const reg = [{ p: 'a', t: T0 + 30 * MIN }];
  const f = formByDrinks(reg, withState([FA, FB]), 'a');
  assert.equal(f.levels[0].darts, 9); assert.equal(f.levels[1].darts, 9);
  assert.equal(f.levels[0].average, 30); assert.equal(f.levels[1].average, 60);
  assert.equal(f.best, 1); assert.equal(f.sober, 30); assert.equal(f.gain, 30);
  // sans le verre hors partie : un seul niveau, pas de « au top »
  const none = formByDrinks([], withState([FA, FB]), 'a');
  assert.equal(none.best, null); assert.equal(none.levels[0].darts, 18);
});

test('niveaux : une pinte compte pour 2 verres, un niveau sous 9 fléchettes ne compte pas', () => {
  const reg = [{ p: 'a', t: T0 + 30 * MIN, v: 0.5 }];
  const f = formByDrinks(reg, withState([FA, FB]), 'a');
  assert.equal(f.levels[2].darts, 9);
  assert.equal(f.best, 2);
  const short = x01('f3', T0 + 120 * MIN, ['a'], 'S20 S20 S20');
  const g = formByDrinks([{ p: 'a', t: T0 + 30 * MIN }, { p: 'a', t: T0 + 90 * MIN }], withState([FA, FB, short]), 'a');
  assert.equal(g.levels[2].darts, 3);
  assert.equal(g.best, 1, 'le niveau 2 n\'a que 3 fléchettes : il ne compte pas');
});

test('un verre de la partie est compté à partir de sa place (at), un verre sans place à la partie suivante', () => {
  const entries = [{ p: 'a', t: T0 + MIN, g: 'f1', at: 3 }];
  const starts = new Map([['f1', FA.startedAt], ['f2', FB.startedAt]]);
  assert.equal(drinksAtVisit(entries, FA, starts, 0), 0);
  assert.equal(drinksAtVisit(entries, FA, starts, 3), 1);
  assert.equal(drinksAtVisit(entries, FB, starts, 0), 1);
  const noPlace = [{ p: 'a', t: T0 + MIN, g: 'f1' }];
  assert.equal(drinksAtVisit(noPlace, FA, starts, 6), 0);
  assert.equal(drinksAtVisit(noPlace, FB, starts, 0), 1);
});

test('soireeModel : levels lit le registre (opts.drinks), formVerdict est calculé', () => {
  const m = soireeModel([FA, FB], name, [], { drinks: [{ p: 'a', t: T0 + 30 * MIN }] });
  assert.equal(m.levels.a.best, 1);
  assert.equal(m.formVerdict.level, 1);
  assert.equal(m.formVerdict.total, 1);
  // sans registre : comme avant (g.drinks / drinksBefore), la forme existe encore
  const old = soireeModel([FA, { ...FB, drinksBefore: { a: 1 } }], name, [], {});
  assert.equal(old.levels.a.best, 1);
});

test('verdict : le niveau où le plus de joueurs sont au top ; ex æquo, le plus entouré, puis le plus haut', () => {
  const mk = best => ({ best });
  assert.equal(formVerdict({ a: mk(2), b: mk(2), c: mk(1) }, ['a', 'b', 'c']).level, 2);
  const tie = formVerdict({ a: mk(3), b: mk(1) }, ['a', 'b']);
  assert.equal(tie.level, 3);
  // la maquette validée : tops 2, 3, 1, 0 → le 2e verre (1, 2 et 3 autour de lui)
  const mq = formVerdict({ g: mk(2), t: mk(3), j: mk(1), a: mk(0) }, ['g', 't', 'j', 'a'], { a: 'Angélina' });
  assert.equal(mq.level, 2);
  assert.equal(mq.text, '3 joueurs sur 4 au top entre le 1er et le 3e verre ; Angélina joue mieux à jeun');
  assert.equal(formVerdict({ a: mk(null), b: mk(null) }, ['a', 'b']), null);
  assert.equal(atLevelText(0), 'à jeun'); assert.equal(atLevelText(1), 'au 1er verre'); assert.equal(atLevelText(3), 'au 3e verre');
});

test('verdict : phrase « 3 joueurs sur 4 au top entre le 1er et le 3e verre », cas à part à jeun', () => {
  const v = formVerdict({ g: { best: 2 }, t: { best: 3 }, j: { best: 2 }, a: { best: 0 } }, ['g', 't', 'j', 'a'], { a: 'Angélina' });
  assert.equal(v.level, 2);
  assert.equal(v.text, '3 joueurs sur 4 au top entre le 2e et le 3e verre ; Angélina joue mieux à jeun');
  assert.deepEqual(v.apart, ['a']);
  const s = formVerdict({ g: { best: 2 }, t: { best: 2 }, j: { best: 5 } }, ['g', 't', 'j']);
  assert.equal(s.text, '2 joueurs sur 3 au top au 2e verre');
});

test('Cricket à part : marques par volée par niveau, sans toucher à la moyenne X01', () => {
  // A joue 6 volées, T passe ; un verre pris en pleine partie à la place 18 (avant la 4e volée de A).
  const a = ['S20 0 0', 'S20 0 0', 'S20 0 0', 'S19 S19 S19', 'S18 S18 S18', 'S17 S17 S17'];
  const darts = a.flatMap(v => [v, '0 0 0']).join('  ');
  const ck = { id: 'c1', startedAt: T0, endedAt: T0 + 30 * MIN, config: { game: 'cricket', players: ['a', 't'], mode: 'sans', legsToWin: 1 }, darts: ds(darts), validated: ds(darts).length, abandoned: false };
  const st = computeCricket(ck.config, ck.darts);
  assert.equal(st.visits.filter(v => v.player === 0).length, 6);
  const reg = [{ p: 'a', t: T0 + 10 * MIN, g: 'c1', at: 18 }];
  const f = formByDrinks(reg, [{ game: ck, state: st }], 'a');
  assert.equal(f.cricket.levels[0].darts, 9); assert.equal(f.cricket.levels[1].darts, 9);
  assert.equal(f.cricket.levels[0].marks, 3); assert.equal(f.cricket.levels[1].marks, 9);
  assert.equal(f.cricket.best, 1);
  assert.equal(f.best, null, 'aucune fléchette de X01 : pas de forme X01');
  const m = soireeModel([], name, [ck], { drinks: reg });
  assert.equal(m.levels.a.cricket.best, 1);
});
