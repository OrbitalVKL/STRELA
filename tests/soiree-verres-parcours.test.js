// 0.35.0 : registre des verres d'une soirée dans la vraie appli (Playwright, sauté s'il est absent) : toute partie lancée en
// soirée en fait partie, +1 / − au registre et dans la partie, fin de soirée sans perte, rechargement, migration du cas réel
// du 10/12, rattachement des anciennes parties de Cricket, export / import.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, reload, readDb, settle, createPlayer } from '../tools/lib/app.mjs';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';
const H = 3600000;
const T = (segment, multiplier = 1) => ({ segment, multiplier });

async function boot(srv, names = ['Moi', 'Ami']) {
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

const seed = (page, { games = [], soiree = null, extra = {} }) => page.evaluate(([g, s, ex]) => new Promise((res, rej) => {
  const r = indexedDB.open('strela');
  r.onerror = () => rej(r.error);
  r.onsuccess = () => {
    const tx = r.result.transaction(['games', 'settings'], 'readwrite');
    tx.objectStore('games').clear();
    const st = tx.objectStore('settings');
    st.delete('soiree'); st.delete('soirees'); st.delete('autoclose');
    for (const x of g) tx.objectStore('games').put(x);
    if (s) st.put(s, 'soiree');
    for (const [k, v] of Object.entries(ex)) st.put(v, k);
    tx.oncomplete = () => { r.result.close(); res(); };
  };
}), [games, soiree, extra]);

test('soirée : +1 hors partie, partie lancée (X01, Cricket, Killer, cible) dans la soirée, + / − pendant la partie, fin sans perte, rechargement', { skip, timeout: 180e3 }, async () => {
  const srv = await serve();
  const { browser, page, errors, ids: [a, b] } = await boot(srv);
  try {
    const out = await ev(page, async ([a, b]) => {
      const s = await import('/src/ui/store.js');
      const sid = s.startSoiree([a]).id;
      s.soireeAddDrink(a, 1000);          // hors partie
      s.soireeAddDrink(a, 2000, true);    // une pinte
      const r = { sid, outside: s.soireeDrinks(a), registryOutside: s.store.soirees[sid].drinks.length, legacy: Object.keys(s.store.soiree.drinks).length };
      // X01 : le joueur b rejoint la soirée, drinksBefore vient du registre
      s.startGame({ players: [a, b], startScore: 301, outMode: 'double', legsToWin: 1, shuffle: false });
      r.x01Soiree = s.store.current.soiree === sid;
      r.joined = s.store.soiree.players.includes(b);
      r.before = s.store.current.drinksBefore;
      r.noClaim = !s.store.current.drinks;
      s.store.current.darts.push({ segment: 20, multiplier: 3 });
      s.soireeAddDrink(a, 3000);          // pendant la partie, il y joue : registre + g.drinks
      s.soireeAddDrink(b, 3100, true);
      const e = s.store.soirees[sid].drinks;
      r.gDrinks = { a: s.store.current.drinks[a].length, b: s.store.current.drinks[b].length };
      r.entries = e.map(x => ({ p: x.p === a ? 'a' : 'b', g: x.g === s.store.current.id, at: x.at, v: x.v }));
      r.total = s.soireeTotal().units;
      r.tallyA = s.soireeDrinkTally(a);
      r.gameTally = s.gameDrinkTally(s.store.current, a).units;
      // − retire du registre ET de la partie
      s.soireeRemoveDrink(a);
      r.afterRemove = { a: (s.store.current.drinks[a] || []).length, reg: s.soireeDrinks(a) };
      s.soireeRemoveDrink(a);             // le suivant est hors partie (la pinte)
      r.afterRemove2 = { reg: s.soireeDrinks(a), g: (s.store.current.drinks[a] || []).length };
      s.soireeAddDrink(a, 4000);
      s.archiveCurrent(true);             // abandonnée avec une fléchette : rangée
      // Cricket, Killer, cible lancés pendant la soirée : ils en font partie
      s.startCricket({ players: [a, b], ckMode: 'points', legsToWin: 1, shuffle: false });
      r.ck = s.store.ck.soiree === sid;
      s.startKiller({ players: [a, b], shuffle: false });
      r.killer = s.store.pt.soiree === sid;
      s.startCible({ players: [a, b], exercise: s.store.lastSetup && s.store.lastSetup.cibleExercise || 'tour', shuffle: false });
      r.cible = s.store.pt ? s.store.pt.soiree === sid : null;
      // fin de soirée : jamais refusée, rien de perdu
      const unitsBefore = s.soireeDrinkTotal(sid).units;
      const end = s.endSoiree();
      r.end = { blocked: !!(end && end.blocked), soiree: !!s.store.soiree, units: s.soireeDrinkTotal(sid).units, unitsBefore, claims: end.claims.length };
      r.lists = Object.fromEntries(Object.entries(s.soireeDrinkLists(sid)).map(([k, v]) => [k === a ? 'a' : 'b', v.length]));
      return r;
    }, [a, b]);
    assert.equal(out.outside, 3, 'un verre et une pinte = 3');
    assert.equal(out.registryOutside, 2);
    assert.equal(out.legacy, 0, 'store.soiree.drinks n\'est plus alimenté');
    assert.equal(out.x01Soiree, true);
    assert.equal(out.joined, true, 'le joueur de la partie rejoint la soirée');
    assert.deepEqual(out.before, { [a]: 3 }, 'drinksBefore depuis le registre');
    assert.equal(out.noClaim, true, 'plus de déplacement des verres hors partie dans la partie');
    assert.deepEqual(out.gDrinks, { a: 1, b: 1 });
    assert.deepEqual(out.entries.filter(x => x.g).map(x => x.p), ['a', 'b'], 'les verres pris en jeu portent la partie');
    assert.ok(out.entries.filter(x => x.g).every(x => x.at === 1), 'place dans la partie = 1 fléchette');
    assert.equal(out.entries.filter(x => !x.g).length, 2);
    assert.equal(out.total, 3 + 1 + 2);
    assert.equal(out.tallyA.units, 4);
    assert.equal(out.gameTally, 4, 'verres de a jusqu\'à cette partie');
    assert.deepEqual(out.afterRemove, { a: 0, reg: 3 }, '− retire le verre de la partie ET du registre');
    assert.deepEqual(out.afterRemove2, { reg: 1, g: 0 }, 'le suivant (la pinte hors partie) ne touche pas la partie');
    assert.equal(out.ck, true); assert.equal(out.killer, true); assert.equal(out.cible, true);
    assert.equal(out.end.blocked, false); assert.equal(out.end.soiree, false);
    assert.equal(out.end.units, out.end.unitsBefore, 'aucun verre perdu à la fin');
    assert.equal(out.end.claims, 0, 'plus de déplacement de verres à la fin');
    assert.equal(out.lists.a, 2);
    assert.equal(out.lists.b, 1);

    // Rechargement : le registre et les `soiree` des parties sont dans la base.
    await reload(page);
    const db = await readDb(page);
    const sid = out.sid;
    assert.equal(db.settings.soirees[sid].drinks.length, 3);
    assert.equal(db.settings.soiree, undefined);
    const all = [...db.games, ...(db.current ? [db.current] : [])];
    assert.ok(all.filter(g => g.config.game === 'cricket').every(g => g.soiree === sid), 'Cricket rangé dans la soirée, écrit en base');
    assert.ok(all.filter(g => g.config.game === 'killer' || g.config.game === 'cible').every(g => g.soiree === sid), 'Killer et cible aussi');
    const n = await ev(page, async id => (await import('/src/ui/store.js')).soireeDrinkTotal(id).units, sid);
    assert.equal(n, 4, 'comptes relus après rechargement');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('migration du cas réel du 10/12 au chargement, idempotente ; Cricket d\'avant rattaché et écrit ; partie d\'ami jamais réécrite', { skip, timeout: 180e3 }, async () => {
  const srv = await serve();
  const { browser, page, errors, ids: [g, j] } = await boot(srv, ['Guillaume', 'Jeremy']);
  try {
    const t0 = Date.now() - 20 * H;
    const cfg = { players: [g, j], startScore: 301, outMode: 'double', legsToWin: 1 };
    const x01 = (id, at, extra = {}) => ({ id, startedAt: at, endedAt: at + 20 * 60000, config: cfg, darts: [T(20, 3)], validated: 1, abandoned: true, soiree: 's10', ...extra });
    const ck = { players: [g, j], game: 'cricket', mode: 'points', legsToWin: 1 };
    await seed(page, { games: [
      x01('p1', t0),
      x01('p2', t0 + 30 * 60000, { drinksBefore: { [g]: 2 } }),
      x01('p3', t0 + 60 * 60000, { drinksBefore: { [g]: 2, [j]: 2 } }),
      x01('p4', t0 + 90 * 60000),
      { id: 'c1', startedAt: t0 + 100 * 60000, endedAt: t0 + 110 * 60000, config: ck, darts: [T(20, 1)], validated: 1, abandoned: true }, // Cricket « à l'heure »
      { id: 'c-ami', startedAt: t0 + 105 * 60000, endedAt: t0 + 115 * 60000, config: ck, darts: [T(20, 1)], validated: 1, abandoned: true, owner: '00000000-0000-0000-0000-000000000001' },
    ] });
    await reload(page);
    await settle(page);
    let db = await readDb(page);
    const reg = db.settings.soirees.s10.drinks;
    assert.equal(reg.length, 4);
    assert.ok(reg.every(e => e.found === true));
    assert.deepEqual(reg.filter(e => e.p === g).map(e => e.t), [t0 + 30 * 60000 - 1000, t0 + 30 * 60000 - 1000]);
    assert.deepEqual(reg.filter(e => e.p === j).map(e => e.t), [t0 + 60 * 60000 - 1000, t0 + 60 * 60000 - 1000]);
    assert.equal(db.games.find(x => x.id === 'c1').soiree, 's10', 'Cricket rattaché et écrit en base');
    assert.equal(db.games.find(x => x.id === 'c-ami').soiree, undefined, 'partie d\'ami jamais réécrite');
    assert.equal(db.games.find(x => x.id === 'p2').drinksBefore[g], 2, 'rien n\'est retiré des parties');
    // Idempotence : un nouveau chargement ne change rien.
    const snap = JSON.stringify([db.settings.soirees, db.games.map(x => [x.id, x.soiree])]);
    await reload(page);
    await settle(page);
    db = await readDb(page);
    assert.equal(JSON.stringify([db.settings.soirees, db.games.map(x => [x.id, x.soiree])]), snap);
    const again = await ev(page, async () => (await import('/src/ui/store.js')).reconcileSoirees());
    assert.deepEqual(again, { attached: 0, created: 0, folded: 0 });
    const tallies = await ev(page, async () => (await import('/src/ui/store.js')).soireeDrinkTallies('s10'));
    assert.deepEqual(Object.values(tallies).map(t => t.units), [2, 2]);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('export / import : le registre voyage (REMPLACER TOUT, FUSIONNER), une sauvegarde sans registre est reconstruite', { skip, timeout: 180e3 }, async () => {
  const srv = await serve();
  const { browser, page, errors, ids: [a, b] } = await boot(srv);
  try {
    const out = await ev(page, async ([a, b]) => {
      const s = await import('/src/ui/store.js');
      const { parseBackup } = await import('/src/data/backup.js');
      const sid = s.startSoiree([a, b]).id;
      s.soireeAddDrink(a, 1000); s.soireeAddDrink(b, 2000, true);
      s.endSoiree();
      const backup = s.exportBackup('test');
      const r = { exported: backup.settings.soirees[sid].drinks.length };
      const parsed = parseBackup(JSON.stringify(backup));
      // un téléphone où le registre a disparu : FUSIONNER le rend, sans doublon
      s.store.soirees = {};
      s.applyImport(parsed, 'merge');
      r.merged = s.soireeDrinkTotal(sid).units;
      s.applyImport(parsed, 'merge');
      r.mergedTwice = s.soireeDrinkTotal(sid).units;
      s.applyImport(parsed, 'replace');
      r.replaced = s.soireeDrinkTotal(sid).units;
      // ancienne sauvegarde (sans registre) : reconstruit depuis les parties
      const old = JSON.parse(JSON.stringify(backup)); delete old.settings.soirees;
      s.applyImport(parseBackup(JSON.stringify(old)), 'replace');
      r.old = Object.keys(s.store.soirees).length;
      r.sid = sid;
      return r;
    }, [a, b]);
    assert.equal(out.exported, 2);
    assert.equal(out.merged, 3);
    assert.equal(out.mergedTwice, 3, 'pas de doublon');
    assert.equal(out.replaced, 3);
    assert.equal(out.old, 0, 'sans partie ni soirée en cours, rien à reconstruire');
    await settle(page);
    const db = await readDb(page);
    assert.equal(db.settings.soirees, undefined, 'clé retirée quand le registre est vide');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
