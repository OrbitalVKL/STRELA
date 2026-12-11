// 0.35.0, revue : chaque défaut corrigé a ici un test qui échoue sans sa correction.
// Moteur pur (fusion, rattachement) et vraie appli (Playwright, sauté s'il est absent) pour le reste.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as SD from '../src/engine/soireedrinks.js';
import { makeBackup, parseBackup, importPlan } from '../src/data/backup.js';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, readDb, settle, createPlayer } from '../tools/lib/app.mjs';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';
const MIN = 60000;
const T = (segment, multiplier = 1) => ({ segment, multiplier });

// ------------------------------------------------------------------ 3. FUSIONNER ne ressuscite pas un verre retiré
test('FUSIONNER : add, add, export, remove, fusion → le verre retiré reste retiré', () => {
  let reg = SD.addEntry({}, 's', { p: 'A', t: 1 });
  reg = SD.addEntry(reg, 's', { p: 'A', t: 2 });
  const exported = parseBackup(JSON.stringify(makeBackup({ players: [], games: [], current: null, display: {}, lastSetup: null, soirees: reg }, { app: 't' })));
  const after = SD.removeLast(reg, 's', 'A').registry;
  const local = { players: [], games: [], current: null, display: {}, lastSetup: null, soirees: after };
  const plan = importPlan(local, exported, 'merge');
  assert.equal(plan.state.soirees.s.drinks.length, 1);
  assert.ok(!plan.ops.some(o => o.key === 'soirees'), 'rien n\'est réécrit');
});

// ------------------------------------------------------------------ 7. défaire le rattachement dans le registre (moteur)
test('rattachement : drinkKeys puis unrewireDrinks rend les verres à la fiche de l\'ami, sans toucher ceux du joueur local', () => {
  let reg = { s: { drinks: [{ p: 'u:F', t: 1 }, { p: 'L', t: 2 }, { p: 'u:F', t: 3, g: 'g1', at: 2 }] } };
  const keys = SD.drinkKeys(reg, 'u:F');
  assert.equal(keys.length, 2);
  const wired = SD.rewireDrinks(reg, 'u:F', 'L');
  assert.deepEqual(wired.s.drinks.map(e => e.p), ['L', 'L', 'L']);
  assert.deepEqual(SD.unrewireDrinks(wired, 'L', 'u:F', keys), reg);
  assert.equal(SD.unrewireDrinks(wired, 'L', 'u:F', []), wired);
});

// ------------------------------------------------------------------ vraie appli
async function boot(srv, names) {
  const browser = await pw.chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await openApp(page, srv.url);
  for (const n of names) await createPlayer(page, n);
  await settle(page);
  const db = await readDb(page);
  return { browser, page, errors, ids: names.map(n => db.players.find(p => p.name === n).id) };
}
const ev = (page, fn, arg) => page.evaluate(fn, arg);

test('1. Cricket joué hors soirée après la mise à jour : jamais rattaché ; l\'instant est noté à la première ouverture', { skip, timeout: 180e3 }, async () => {
  const srv = await serve();
  const { browser, page, errors, ids: [a, b] } = await boot(srv, ['Moi', 'Ami']);
  try {
    const out = await ev(page, async ([a, b]) => {
      const s = await import('/src/ui/store.js');
      const t0 = Date.now() - 10 * 3600000;
      const cfg = { players: [a, b], startScore: 301, outMode: 'double', legsToWin: 1 };
      const ckc = { players: [a, b], game: 'cricket', mode: 'points', legsToWin: 1 };
      const mk = (id, at, config, extra = {}) => ({ id, startedAt: at, endedAt: at + 20 * 60000, config, darts: [{ segment: 20, multiplier: 1 }], validated: 1, abandoned: true, ...extra });
      s.store.games = [mk('x1', t0, cfg, { soiree: 's10' })];
      s.store.ckGames = [mk('before', t0 + 25 * 60000, ckc), mk('after', t0 + 120 * 60000, ckc)];
      s.store.soirees = {};
      s.store.settings.soireeAttachUntil = t0 + 60 * 60000; // la mise à jour s'est faite entre les deux
      const r = { run1: s.reconcileSoirees() };
      r.before = s.store.ckGames.find(g => g.id === 'before').soiree || null;
      r.after = s.store.ckGames.find(g => g.id === 'after').soiree || null;
      // Première ouverture : l'instant est noté (maintenant) et sert de limite.
      delete s.store.settings.soireeAttachUntil;
      s.store.ckGames = [mk('late', Date.now() + 60000, ckc)];
      r.run2 = s.reconcileSoirees();
      r.until = s.store.settings.soireeAttachUntil;
      r.now = Date.now();
      return r;
    }, [a, b]);
    assert.equal(out.run1.attached, 1);
    assert.equal(out.before, 's10');
    assert.equal(out.after, null, 'Cricket postérieur : pas rattaché');
    assert.equal(out.run2.attached, 0);
    assert.ok(out.until > out.now - 5000 && out.until <= out.now, 'instant noté à la première ouverture');
    await settle(page);
    const db = await readDb(page);
    assert.equal(db.settings.display.soireeAttachUntil, out.until, 'noté en base (voyage avec la sauvegarde)');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('2, 6 et 8. retirer un verre hors partie recalcule drinksBefore ; total = tout le registre ; +1 en jeu = une seule écriture', { skip, timeout: 180e3 }, async () => {
  const srv = await serve();
  const { browser, page, errors, ids: [a, b] } = await boot(srv, ['Moi', 'Ami']);
  try {
    const out = await ev(page, async ([a, b]) => {
      const s = await import('/src/ui/store.js');
      const t0 = Date.now() - 5 * 3600000;
      const cfg = { players: [a], startScore: 301, outMode: 'double', legsToWin: 1 };
      const mk = (id, at, extra = {}) => ({ id, startedAt: at, endedAt: at + 10 * 60000, config: cfg, darts: [{ segment: 20, multiplier: 1 }], validated: 1, abandoned: true, soiree: 'S', ...extra });
      s.store.soiree = { id: 'S', startedAt: t0, players: [a], drinks: {} };
      s.store.games = [mk('g2', t0 + 60 * 60000, { drinksBefore: { [a]: 1 } }), mk('g1', t0)];
      s.store.soirees = { S: { drinks: [{ p: a, t: t0 - 1000 }] } }; // un verre hors partie, avant les deux parties
      s.soireeRemoveDrink(a);
      const r = { before: s.store.games.find(g => g.id === 'g2').drinksBefore || null, reg: s.store.soirees.S.drinks.length };
      // 6 : le total compte aussi un joueur absent de soiree.players
      s.store.soirees = { S: { drinks: [{ p: a, t: 1 }, { p: b, t: 2 }, { p: b, t: 3, v: 0.5 }] } };
      r.total = s.soireeTotal().units;
      // 8 : une seule transaction d'écriture pour un +1 en jeu
      s.store.soirees = {};
      s.store.games = [];
      s.startSoiree([a]);
      s.startGame({ players: [a], startScore: 301, outMode: 'double', legsToWin: 1, shuffle: false });
      s.store.current.darts.push({ segment: 20, multiplier: 3 });
      await new Promise(res => setTimeout(res, 400));
      const txs = [];
      const orig = IDBDatabase.prototype.transaction;
      IDBDatabase.prototype.transaction = function (...args) { if (args[1] === 'readwrite') txs.push([].concat(args[0])); return orig.apply(this, args); };
      s.soireeAddDrink(a, Date.now());
      await new Promise(res => setTimeout(res, 400));
      IDBDatabase.prototype.transaction = orig;
      r.joint = txs.some(t => t.includes('games') && t.includes('settings'));
      r.gDrinks = (s.store.current.drinks[a] || []).length;
      r.regDrinks = s.store.soirees[s.store.soiree.id].drinks.length;
      return r;
    }, [a, b]);
    assert.equal(out.reg, 0);
    assert.equal(out.before, null, 'drinksBefore de la partie suivante recalculé');
    assert.equal(out.total, 4, 'tout le registre : 1 + 1 + une pinte (2)');
    assert.equal(out.gDrinks, 1);
    assert.equal(out.regDrinks, 1);
    assert.equal(out.joint, true, 'la partie et le registre dans une même transaction');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('4. EN FAIRE UNE SOIRÉE / SORTIR DE LA SOIRÉE : X01, Cricket et Killer ensemble, jamais une partie d\'ami', { skip, timeout: 180e3 }, async () => {
  const srv = await serve();
  const { browser, page, errors, ids: [a, b] } = await boot(srv, ['Moi', 'Ami']);
  try {
    const out = await ev(page, async ([a, b]) => {
      const s = await import('/src/ui/store.js');
      const t0 = Date.now() - 5 * 3600000;
      const mk = (id, at, config, extra = {}) => ({ id, startedAt: at, endedAt: at + 10 * 60000, config, darts: [{ segment: 20, multiplier: 1 }], validated: 1, abandoned: true, ...extra });
      const x01 = mk('x1', t0, { players: [a, b], startScore: 301, outMode: 'double', legsToWin: 1 }, { drinks: { [a]: [{ t: t0 + 1000, at: 1 }] } });
      const ck = mk('c1', t0 + 20 * 60000, { players: [a, b], game: 'cricket', mode: 'points', legsToWin: 1 });
      const kl = mk('k1', t0 + 40 * 60000, { players: [a, b], game: 'killer' });
      const ami = mk('c-ami', t0 + 60 * 60000, { players: [a, b], game: 'cricket', mode: 'points', legsToWin: 1 }, { owner: '00000000-0000-0000-0000-000000000001' });
      s.store.games = [x01]; s.store.ckGames = [ck, ami]; s.store.ptGames = [kl]; s.store.soirees = {};
      const sid = s.setGamesSoiree(['x1', 'c1', 'k1', 'c-ami'], 'N');
      const all = () => [...s.store.games, ...s.store.ckGames, ...s.store.ptGames];
      const r = { sid, attached: all().filter(g => g.soiree === 'N').map(g => g.id).sort(), reg: (s.store.soirees.N?.drinks || []).map(e => e.g) };
      const mid = await new Promise(res => setTimeout(() => res(true), 300));
      r.mid = mid;
      s.setGamesSoiree(['x1', 'c1', 'k1'], null);
      r.detached = all().filter(g => g.soiree).map(g => g.id);
      r.regAfter = (s.store.soirees.N?.drinks || []).length;
      s.setGamesSoiree(['x1', 'c1', 'k1'], 'N');
      await new Promise(res => setTimeout(res, 300));
      return r;
    }, [a, b]);
    assert.deepEqual(out.attached, ['c1', 'k1', 'x1']);
    assert.deepEqual(out.reg, ['x1'], 'le verre de la partie suit dans le registre');
    assert.deepEqual(out.detached, []);
    assert.equal(out.regAfter, 0);
    const db = await readDb(page);
    for (const id of ['x1', 'c1', 'k1']) assert.equal(db.games.find(g => g.id === id)?.soiree, 'N', `${id} écrit en base`);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('7. annuler une fusion d\'ami rend aussi les verres du registre à sa fiche', { skip, timeout: 180e3 }, async () => {
  const srv = await serve();
  const { browser, page, errors, ids: [a, b] } = await boot(srv, ['Moi', 'Local']);
  try {
    const out = await ev(page, async ([a, b]) => {
      const s = await import('/src/ui/store.js');
      const L = s.store.players.find(p => p.id === b);
      const uuid = '11111111-1111-1111-1111-111111111111';
      s.store.players.push({ id: `u:${uuid}`, name: 'Zed', avatar: { ...L.avatar }, archived: false, friend: uuid, seen: 0, sets: [] });
      s.store.soirees = { S: { drinks: [{ p: `u:${uuid}`, t: 1 }, { p: b, t: 2 }] } };
      const m = s.mergeFriend(b, uuid);
      const r = { merged: s.store.soirees.S.drinks.map(e => e.p) };
      s.undoMergeFriend(m);
      r.undone = s.store.soirees.S.drinks.map(e => e.p);
      r.uid = `u:${uuid}`;
      return r;
    }, [a, b]);
    assert.deepEqual(out.merged, [b, b]);
    assert.deepEqual(out.undone, [out.uid, b], 'le verre du joueur local reste à lui');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('5. écran Verres : un seul nombre, « dont n pinte », « dernier : hh:mm » ; « +1 » avec PINTE en mode pinte', { skip, timeout: 180e3 }, async () => {
  const srv = await serve();
  const { browser, page, errors, ids: [a, b] } = await boot(srv, ['Moi', 'Ami']);
  try {
    await ev(page, async ([a, b]) => {
      const s = await import('/src/ui/store.js');
      s.startSoiree([a, b]);
      s.soireeAddDrink(a, Date.now() - 60000);
      s.soireeAddDrink(a, Date.now() - 30000, true);
      location.hash = '#/soiree';
    }, [a, b]);
    await page.waitForSelector('.vrows');
    const row = await page.$eval('.vrows li', li => ({ text: li.textContent, num: li.querySelector('.num').textContent.trim(), glass: li.querySelectorAll('.dpair').length }));
    assert.equal(row.num, '3', 'un verre + une pinte = 3, affiché une seule fois');
    assert.equal(row.glass, 0, 'plus de « [verre] x1 »');
    assert.match(row.text, /dont 1\spinte/);
    assert.match(row.text, /dernier : \d\d:\d\d/);
    assert.doesNotMatch(row.text, /VERRES/);
    assert.equal(await page.$eval('.vrows .mv.add', e => e.textContent.trim()), '+1');
    await page.click('[data-act="drink-size"][data-arg="pinte"]');
    assert.equal(await page.$eval('.vrows .mv.add', e => e.textContent.replace(/\s+/g, '')), '+1PINTE');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
