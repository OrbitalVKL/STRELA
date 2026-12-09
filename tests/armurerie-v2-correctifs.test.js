// Armurerie v2 : correctifs de la relecture (sécurité du dessin d'un jeu d'ami, longueur affichée, séances, envoi aux amis,
// sauvegarde, anciennes valeurs, montage d'une pièce). Aucun navigateur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  dartSetRecord, dartSetSummary, sharedSet, displayLength, fmtMm, mountOnSet, assembled, armoryRecord, toLegacy, MODELS, SEED_SETS,
} from '../src/engine/dartsets.js';
import { dartSvg, spareSvg, dartLayout } from '../src/ui/dartdraw.js';
import { friendFromServer } from '../src/engine/cloud.js';
import { makeBackup, parseBackup, importPlan } from '../src/data/backup.js';
import { countSessions, setResults } from '../src/engine/armorycompare.js';

const EVIL = 'x)"/><image href="z" onerror="alert(1)"/><path d="';
const evilSet = extra => ({ id: 'x', name: 'n', v: 2, parts: { barrel: { color: EVIL, dia: 1e9, shape: EVIL }, point: { color: EVIL, len: 'abc' }, shaft: { color: EVIL, ring: EVIL }, flight: { color: EVIL, shape: EVIL } }, ...extra });

// ---- B1 : un jeu d'ami déjà au format v2 ne met jamais de texte brut dans le SVG
test('B1 : dessin d\'un jeu d\'ami v2 neutralisé (couleurs, nombres, formes)', () => {
  for (const dia of [1e9, 'abc', -5]) {
    const set = evilSet();
    set.parts.barrel.dia = dia;
    for (const svg of [dartSvg(set, { s: 2.6, dims: true, balance: true }), dartSvg(set, { mini: 96 }), dartSvg(set, { outline: true, links: { point: '#/a' } })]) {
      assert.ok(!/<image|onerror|alert|href="z"/.test(svg), svg.slice(0, 300));
      for (const m of svg.matchAll(/var\(--dart-([^)]*)\)/g)) assert.match(m[1], /^[a-z]+$/, 'couleur de la liste seulement');
      for (const m of svg.matchAll(/(?:width|height)="([^"]*)"/g)) assert.ok(Number(m[1]) < 5000 && Number.isFinite(Number(m[1])), `taille ${m[1]}`);
    }
    assert.ok(dartLayout(set, { s: 2.6 }).W < 2000, 'largeur bornée');
  }
  // sans `v` mais avec des pièces : nettoyé de la même façon
  const noV = evilSet(); delete noV.v;
  assert.ok(!/<image|onerror/.test(dartSvg(noV)));
  // pièce de rechange : mêmes garanties
  for (const k of ['flight', 'shaft', 'point', 'barrel', 'mono']) {
    const svg = spareSvg(k, { color: EVIL, ring: EVIL, shape: EVIL, len: 'abc', profile: 'droite', shaft: { color: EVIL }, flight: { shape: EVIL } });
    assert.ok(!/<image|onerror|alert/.test(svg), k);
    assert.ok(!/NaN/.test(svg), `${k} sans NaN`);
  }
});

test('B1 : jeux reçus d\'un ami nettoyés à la réception, résumé compris', () => {
  const f = friendFromServer({ id: '11111111-1111-4111-8111-111111111111', pseudo: 'Ami', etat: 'acceptee', jeux: [evilSet({ parts: { barrel: { weight: 22, color: EVIL, dia: 1e9 } } }), { id: 'sans-nom' }, 5, null] });
  assert.equal(f.sets.length, 1);
  assert.deepEqual(f.sets[0].parts.barrel, { weight: 22 }, 'couleur et diamètre fous retirés');
  assert.ok(!/<|onerror/.test(dartSetSummary(evilSet())));
});

// ---- C1, C2 : une seule longueur affichée, un seul arrondi
test('C1 / C2 : longueur affichée = mesurée sinon montée (≈ si estimée), même arrondi partout', () => {
  const torpedo = dartSetRecord(SEED_SETS[0]);
  const dl = displayLength(torpedo);
  assert.deepEqual([dl.mm, dl.measured, dl.estimated], [161, true, false]);
  assert.notEqual(dl.built, 161, 'la longueur montée des pièces n\'est pas la longueur mesurée');
  const built = dartSetRecord({ id: 'b', name: 'b', v: 2, parts: { point: { len: 30 }, barrel: { len: 50.5 }, shaft: { len: 34 } } });
  const db = displayLength(built);
  assert.deepEqual([db.mm, db.measured, db.estimated], [142.5, false, true]);
  assert.equal(fmtMm(142.5), '142,5');
  assert.equal(fmtMm(161), '161');
  assert.equal(fmtMm(142.54), '142,5');
  // la cote du dessin et la valeur des Mesures viennent de la même fonction : 161 sur la cote du jeu de départ
  const cote = svg => /class="svgt b">([^<]*) MM</.exec(svg)[1];
  assert.equal(cote(dartSvg(torpedo, { dims: true })), '161');
  assert.equal(cote(dartSvg(built, { dims: true })), '≈ 142,5');
  // jeu ancien (champ plat `length`) : lu aussi
  assert.equal(displayLength({ id: 'a', name: 'a', length: 150 }).mm, 150);
  // résumé : mesurée, sinon montée avec ≈
  assert.match(dartSetSummary(torpedo), /· 161 mm ·/);
  assert.match(dartSetSummary(built), /≈ 142,5 mm/);
  // modèles : pièces cohérentes, pas de longueur mesurée
  assert.equal(assembled(MODELS['torpedo-22']).total, 161);
  assert.equal(assembled(MODELS['droit-22']).total, 135);
  assert.equal(MODELS['torpedo-22'].measuredLength, undefined);
});

// ---- C3 : « séances » = séances du profil principal, mises de côté exclues
test('C3 : countSessions = setResults().sessions (séances, pas journées ; mises de côté exclues)', () => {
  const hit = { segment: 20, multiplier: 1 };
  const T = (id, at, extra = {}) => ({ id, startedAt: at, endedAt: at + 1000, player: 'me', setId: 's', mode: 'coach', exercise: 'groupement', darts: [hit, hit, hit], ...extra });
  const day = new Date(2026, 11, 1, 12).getTime();
  const trs = [T('a', day), T('b', day + 3600e3), T('c', day + 2 * 3600e3, { excluded: true }), T('d', day, { player: 'ami' }), T('e', day, { setId: 'autre' })];
  assert.equal(countSessions(trs, 'me', 's'), 2, 'deux séances le même jour : 2, pas 1 journée');
  assert.equal(setResults(trs, 'me', 's').sessions, 2);
  assert.equal(countSessions(trs, 'me', 'autre'), 1);
});

// ---- C4 : le profil envoyé n'emporte pas le journal
test('C4 : sharedSet sans journal, 7 jeux au journal plein < 100 000 caractères', () => {
  const log = Array.from({ length: 200 }, (_, i) => ({ at: i, part: 'barrel', text: `Fût poids : ${i} g → ${i + 1} g, changement noté pour le journal du jeu` }));
  const sets = Array.from({ length: 7 }, (_, i) => dartSetRecord({ ...MODELS['torpedo-22'], id: `s${i}`, name: `Jeu ${i}`, brand: 'Marque', log, weightGuess: true }));
  assert.ok(sets.every(s => s.log.length === 200));
  assert.ok(JSON.stringify(sets).length > 100000, 'avec le journal : trop gros (le défaut de départ)');
  const sent = sets.map(sharedSet);
  assert.ok(JSON.stringify(sent).length < 100000, String(JSON.stringify(sent).length));
  for (const s of sent) {
    assert.equal(s.log, undefined);
    assert.equal(s.weightGuess, undefined);
    assert.equal(s.brand, 'Marque');
    assert.ok(s.parts.barrel && s.name && s.weight && s.shape, 'pièces, nom et anciens champs gardés');
  }
  assert.equal(sharedSet({ name: 'sans id' }), null);
  // l'envoi lit bien sharedSet (profilePayload n'est pas importable sans DOM)
  assert.match(readFileSync(new URL('../src/ui/cloud.js', import.meta.url), 'utf8'), /map\(sharedSet\)/);
});

// ---- C6 : sauvegarde de l'armurerie
const state = armory => ({ players: [], games: [], current: null, display: {}, lastSetup: null, trainings: [], dartSets: [], armory });
const local = armory => ({ players: [], games: [], current: null, display: {}, lastSetup: null, trainings: [], training: null, dartSets: [], armory });
test('C6 : une armurerie vide est écrite et vide celle du téléphone ; une ancienne sauvegarde la garde', () => {
  const part = { id: 'p', kind: 'flight', qty: 2, createdAt: 1, data: { shape: 'slim' } };
  const mine = armoryRecord({ parts: [part] });
  const empty = parseBackup(JSON.stringify(makeBackup(state({ parts: [] }))));
  assert.deepEqual(empty.settings.armory, { parts: [] });
  const rep = importPlan(local(mine), empty, 'replace');
  assert.deepEqual(rep.state.armory, { parts: [] }, 'REMPLACER TOUT avec une armurerie vide la vide');
  assert.ok(rep.ops.some(o => o.store === 'settings' && o.del === 'armory'), 'clé retirée de la base');
  const old = parseBackup(JSON.stringify(makeBackup(state(null))));
  assert.equal(old.settings.armory, null);
  const keep = importPlan(local(mine), old, 'replace');
  assert.deepEqual(keep.state.armory, mine);
  assert.ok(!keep.ops.some(o => o.key === 'armory' || o.del === 'armory'));
  const mrg = importPlan(local(mine), empty, 'merge');
  assert.deepEqual(mrg.state.armory, mine, 'FUSIONNER ne vide rien');
});

// ---- C7 : anciennes valeurs gardées
test('C7 : flightMm hors des quatre épaisseurs types et poids de fût de 1 à 5 g gardés', () => {
  const r = dartSetRecord({ id: 'a', name: 'a', flightMm: 0.12, barrelWeight: 3, weight: 3 });
  assert.equal(r.flightMm, 0.12, 'valeur exacte dans l\'ancien champ');
  assert.equal(r.parts.flight.microns, 120, 'épaisseur libre affichée telle quelle');
  assert.equal(r.barrelWeight, 3);
  assert.equal(r.parts.barrel.weight, 3);
  assert.equal(dartSetRecord(r).flightMm, 0.12, 'idempotent');
  for (const m of [75, 100, 150, 180]) assert.equal(dartSetRecord({ id: 'a', name: 'a', flightMm: m / 1000 }).flightMm, m / 1000);
  assert.equal(dartSetRecord({ id: 'a', name: 'a', v: 2, parts: { flight: { microns: 12 } } }).parts.flight.microns, 12);
  assert.equal(dartSetRecord({ id: 'a', name: 'a', v: 2, parts: { flight: { microns: 9 } } }).parts.flight, undefined);
  assert.equal(dartSetRecord({ id: 'a', name: 'a', v: 2, parts: { flight: { microns: 501 } } }).parts.flight, undefined);
  const w = assembled({ id: 'a', name: 'a', v: 2, parts: { barrel: { weight: 22 }, flight: { microns: 120 } } }).weight;
  assert.ok(Number.isFinite(w), 'poids monté calculable avec une épaisseur libre');
});

// ---- C8 et M6 (côté moteur) : monter une pièce
test('C8 : monter un fût remet weightGuess à faux ; une pièce déjà montée n\'écrit rien', () => {
  const guess = dartSetRecord(SEED_SETS[0]);
  assert.equal(guess.weightGuess, true);
  const barrel = { shape: 'droit', weight: 21, material: 'tungstene', tungsten: 90 };
  const next = mountOnSet(guess, 'barrel', barrel, 1000);
  assert.equal(dartSetRecord(next).weightGuess, undefined);
  assert.equal(next.parts.barrel.weight, 21);
  assert.match(next.log.at(-3).text + next.log.map(l => l.text).join('|'), /Fût : pièce de rechange montée/);
  // une autre pièce ne touche pas à l'indicateur
  assert.equal(mountOnSet(guess, 'flight', { shape: 'slim', microns: 150 }, 1).weightGuess, true);
  assert.equal(mountOnSet(next, 'barrel', barrel, 2), null, 'déjà montée : rien à écrire');
});

// ---- M4, M5
test('M4 : résumé avec l\'épaisseur de l\'empennage, tout en minuscules', () => {
  const s = dartSetSummary({ ...MODELS['torpedo-22'], id: 'm' });
  assert.match(s, /empennage standard 100 µm$/);
  assert.equal(s, s.replace(/[A-Z]/g, c => c.toLowerCase()).replace(/^(.)/, '$1'), `minuscules : ${s}`);
  const n6 = dartSetSummary({ id: 'n', name: 'n', v: 2, parts: { flight: { shape: 'no6', microns: 75 } } });
  assert.match(n6, /empennage petit standard 75 µm/);
});

test('M5 : monobloc, l\'ancien champ colors.flight est la couleur de la tige', () => {
  const r = dartSetRecord({ id: 'm', name: 'm', v: 2, parts: { shaft: { system: 'monobloc', color: 'rouge' }, flight: { shape: 'kite', color: 'bleu' } } });
  assert.equal(r.colors.shaft, 'rouge');
  assert.equal(r.colors.flight, 'rouge');
  const sans = dartSetRecord({ id: 'm', name: 'm', v: 2, parts: { shaft: { system: 'monobloc' }, flight: { shape: 'kite', color: 'bleu' } } });
  assert.equal(sans.colors, undefined, 'tige sans couleur : pas de couleur d\'empennage inventée');
  assert.equal(toLegacy(dartSetRecord({ id: 'm', name: 'm', v: 2, parts: { shaft: { system: 'separe', color: 'rouge' }, flight: { color: 'bleu' } } })).colors.flight, 'bleu');
});
