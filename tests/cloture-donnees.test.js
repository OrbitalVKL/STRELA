// Clôture automatique : AUCUNE PERTE DE DONNÉES (lot C3, revue du 09/12/2026, 0.27.4).
// Verres d'une partie en cours vide (B1), verres sans partie hôte (I1), deux onglets (I2), bandeau sans doublon (I3, I4),
// resaveAll (m1), soirée sans `activeAt` (m2), Cricket d'un ami (m3), séance vide (m4), ROUVRIR et changements de jeu (m5),
// compte du bandeau (m6), REMPLACER TOUT (m8), échec d'écriture à mi-chemin. Playwright, sauté s'il est absent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, reload, readDb, settle, createPlayer } from '../tools/lib/app.mjs';
import { makeBackup, parseBackup, importPlan } from '../src/data/backup.js';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';
const H = 3600000;
const T = (segment, multiplier = 3) => ({ segment, multiplier });
const D = (segment, ring = 'in') => ({ segment, multiplier: 1, ring });

/** Remplace parties, séances et soirée de la base (joueurs gardés) ; `current` : partie en cours (ou null). */
const seed = (page, { games = [], trainings = [], soiree = null, extra = {} }) => page.evaluate(([g, t, s, ex]) => new Promise((res, rej) => {
  const r = indexedDB.open('strela');
  r.onerror = () => rej(r.error);
  r.onsuccess = () => {
    const tx = r.result.transaction(['games', 'trainings', 'settings'], 'readwrite');
    tx.objectStore('games').clear(); tx.objectStore('trainings').clear();
    const st = tx.objectStore('settings');
    st.delete('soiree'); st.delete('autoclose');
    for (const x of g) tx.objectStore('games').put(x);
    for (const x of t) tx.objectStore('trainings').put(x);
    if (s) st.put(s, 'soiree');
    for (const [k, v] of Object.entries(ex)) st.put(v, k);
    tx.oncomplete = () => { r.result.close(); res(); };
  };
}), [games, trainings, soiree, extra]);

const putTr = (page, t) => page.evaluate(t => new Promise(res => { const r = indexedDB.open('strela'); r.onsuccess = () => { const tx = r.result.transaction(['trainings'], 'readwrite'); tx.objectStore('trainings').put(t); tx.oncomplete = () => { r.result.close(); res(); }; }; }), t);

/** Instants de tous les verres de la base (parties closes, partie en cours, soirée, registre des verres 0.35.0) : ce qui ne doit jamais diminuer.
 *  Un verre noté à la fois dans une partie et au registre compte une fois (clé joueur + instant). */
const drinkTimesOf = db => {
  const seen = new Map();
  const add = d => { if (d) for (const [p, l] of Object.entries(d)) for (const x of l) seen.set(`${p}|${typeof x === 'number' ? x : x.t}`, typeof x === 'number' ? x : x.t); };
  for (const g of db.games) add(g.drinks);
  if (db.current) add(db.current.drinks);
  if (db.settings.soiree) add(db.settings.soiree.drinks);
  for (const v of Object.values(db.settings.soirees || {})) for (const e of v.drinks) seen.set(`${e.p}|${e.t}`, e.t);
  return [...seen.values()].sort((a, b) => a - b);
};
/** Verres du registre d'une soirée (0.35.0). */
const regOf = (db, sid) => ((db.settings.soirees || {})[sid] || { drinks: [] }).drinks;

/** Ouvre l'appli avec deux joueurs ; rend la page, la fermeture et les identifiants. */
async function boot(pwl, srv, names = ['Moi', 'Ami']) {
  const browser = await pwl.chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await openApp(page, srv.url);
  for (const n of names) await createPlayer(page, n);
  await settle(page);
  const db = await readDb(page);
  const ids = names.map(n => db.players.find(p => p.name === n).id);
  return { browser, ctx, page, ids };
}
const cfgOf = (a, b) => ({ players: b ? [a, b] : [a], startScore: 301, outMode: 'double', legsToWin: 1 });
/** Avance l'horloge de la page (retour au premier plan plus tard) et attend la fin du contrôle. */
const comeBack = async (page, ms) => {
  await page.evaluate(p => { const r = Date.now; Date.now = () => r() + p; document.dispatchEvent(new Event('visibilitychange')); }, ms);
  await page.waitForTimeout(300);
  await settle(page);
};

test('B1 : partie en cours vide avec des verres (REVANCHE) : la clôture ne déplace rien (registre) ; abandon ensuite : rien de perdu', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page, ids: [moi, ami] } = await boot(pw, srv);
  try {
    const last = Date.now() - 7 * H;
    const pint = { t: last - 5 * 60000, at: 0, v: 0.5 };
    await seed(page, {
      soiree: { id: 's', startedAt: last - 3 * H, players: [moi, ami], drinks: {}, activeAt: last },
      games: [
        { id: 'g1', startedAt: last - 2 * H, endedAt: last - H, config: cfgOf(moi, ami), darts: [T(20)], validated: 1, abandoned: true, soiree: 's' },
        // REVANCHE : verres pris hors partie réclamés par la nouvelle partie, aucune fléchette.
        { id: 'g2', startedAt: last, endedAt: null, config: cfgOf(moi, ami), darts: [], validated: 0, abandoned: false, soiree: 's', activeAt: last, drinks: { [moi]: [{ t: last - 10 * 60000, at: 0 }, pint] } },
      ],
    });
    await reload(page);
    await settle(page);
    let db = await readDb(page);
    assert.equal(db.settings.soiree, undefined, 'soirée close automatiquement');
    const g1 = db.games.find(g => g.id === 'g1');
    // 0.35.0 : plus aucun déplacement à la clôture : les verres restent dans la partie en cours et au registre de la soirée.
    assert.equal(g1.drinks, undefined, 'la partie close ne reçoit rien');
    assert.equal(db.current.drinks[moi].length, 2, 'la partie en cours garde ses verres');
    assert.equal(regOf(db, 's').filter(e => e.p === moi).length, 2, 'les 2 verres sont au registre de la soirée');
    assert.ok(regOf(db, 's').some(e => e.v === 0.5), 'la pinte reste une pinte');
    assert.deepEqual(drinkTimesOf(db), [last - 10 * 60000, last - 5 * 60000]);

    // ROUVRIR : la soirée revient, les verres n'ont pas bougé (partie en cours et registre).
    await page.evaluate(() => { location.hash = '#/'; });
    await page.click('.sess-note[data-notice="soiree"] .reopen');
    await settle(page);
    db = await readDb(page);
    assert.equal(db.settings.soiree.id, 's', 'soirée rouverte');
    assert.equal(db.games.find(g => g.id === 'g1').drinks, undefined);
    assert.equal(db.current.drinks[moi].length, 2);
    assert.equal(regOf(db, 's').length, 2);
    assert.deepEqual(drinkTimesOf(db), [last - 10 * 60000, last - 5 * 60000]);

    // Retour à l'état clos, puis abandon de la partie vide : les verres survivent dans la partie close.
    await comeBack(page, 8 * H);
    db = await readDb(page);
    assert.equal(db.settings.soiree, undefined, 'reclose');
    await page.evaluate(async () => { const s = await import('/src/ui/store.js'); s.archiveCurrent(true); });
    await settle(page);
    db = await readDb(page);
    assert.equal(db.current, null);
    assert.deepEqual(drinkTimesOf(db), [last - 10 * 60000, last - 5 * 60000], 'aucun verre perdu après l\'abandon');
    assert.equal(regOf(db, 's').length, 2, 'les verres restent au registre, sans la partie vide');
    assert.ok(regOf(db, 's').every(e => e.g === undefined), 'détachés de la partie supprimée');
  } finally { await browser.close(); await srv.close(); }
});

test('B1 : archiveCurrent d\'une partie vide d\'une soirée déjà close garde ses verres au registre de la soirée (0.35.0)', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page, ids: [moi, ami] } = await boot(pw, srv);
  try {
    const now = Date.now();
    await seed(page, {
      games: [{ id: 'g1', startedAt: now - 3 * H, endedAt: now - 2 * H, config: cfgOf(moi, ami), darts: [T(20)], validated: 1, abandoned: true, soiree: 's' }],
    });
    // Partie en cours vide d'une soirée qui n'existe plus (fin manuelle), avec deux verres.
    await page.evaluate(([m, a, n]) => new Promise(res => {
      const r = indexedDB.open('strela');
      r.onsuccess = () => {
        const tx = r.result.transaction(['games'], 'readwrite');
        tx.objectStore('games').put({ id: 'g2', startedAt: n - 3600000, endedAt: null, config: { players: [m, a], startScore: 301, outMode: 'double', legsToWin: 1 }, darts: [], validated: 0, abandoned: false, soiree: 's', activeAt: n, drinks: { [m]: [{ t: n - 1000, at: 0 }, { t: n - 2000, at: 0, v: 0.5 }] } });
        tx.oncomplete = () => { r.result.close(); res(); };
      };
    }), [moi, ami, now]);
    await reload(page);
    await settle(page);
    await page.evaluate(async () => { const s = await import('/src/ui/store.js'); s.archiveCurrent(true); });
    await settle(page);
    const db = await readDb(page);
    assert.equal(db.current, null);
    // 0.35.0 : la partie vide disparaît, ses verres restent au registre de la soirée (aucun déplacement dans g1).
    assert.equal(db.games.find(g => g.id === 'g1').drinks, undefined);
    assert.equal(regOf(db, 's').filter(e => e.p === moi).length, 2);
    assert.ok(regOf(db, 's').some(e => e.v === 0.5));
  } finally { await browser.close(); await srv.close(); }
});

test('I1 : verres d\'un spectateur (sans partie close) gardés au registre de la soirée (0.35.0)', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page, ids: [moi, sp] } = await boot(pw, srv, ['Moi', 'Spect']);
  try {
    const last = Date.now() - 7 * H;
    await seed(page, {
      soiree: { id: 's', startedAt: last - 3 * H, players: [moi, sp], drinks: { [sp]: [{ t: last }, { t: last - H }] }, activeAt: last },
      games: [{ id: 'g1', startedAt: last - 2 * H, endedAt: last - H, config: cfgOf(moi), darts: [T(20)], validated: 1, abandoned: true, soiree: 's' }],
    });
    await reload(page);
    await settle(page);
    const db = await readDb(page);
    assert.equal(db.settings.soiree, undefined, 'soirée close');
    assert.equal(regOf(db, 's').filter(e => e.p === sp).length, 2, 'au registre de la soirée (0.35.0), plus déplacés dans une partie');
    assert.equal(db.games.find(g => g.id === 'g1').drinks, undefined);
    assert.deepEqual(drinkTimesOf(db), [last - H, last]);
  } finally { await browser.close(); await srv.close(); }
});

test('I2 : soirée de Cricket seulement : le verre reste au registre (0.35.0), soirée clôturée', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page, ids: [moi, ami] } = await boot(pw, srv);
  try {
    const last = Date.now() - 7 * H;
    const ck = { players: [moi, ami], game: 'cricket', mode: 'points', legsToWin: 1 };
    await seed(page, {
      soiree: { id: 's', startedAt: last - 3 * H, players: [moi, ami], drinks: { [moi]: [{ t: last }] }, activeAt: last },
      games: [{ id: 'c1', startedAt: last - 2 * H, endedAt: last - H, config: ck, darts: [T(20, 1)], validated: 1, abandoned: true }],
    });
    await reload(page);
    await settle(page);
    const db = await readDb(page);
    assert.equal(db.settings.soiree, undefined, 'soirée close');
    assert.equal(db.games.find(g => g.id === 'c1').drinks, undefined, '0.35.0 : rien n\'est rangé dans le Cricket');
    assert.equal(regOf(db, 's').filter(e => e.p === moi).length, 1, 'verre au registre');
    assert.deepEqual(drinkTimesOf(db), [last]);
  } finally { await browser.close(); await srv.close(); }
});

test('I2 : soirée X01 puis Cricket : le verre n\'est jamais dans le Cricket et reste compté au registre de la soirée', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page, ids: [moi, ami] } = await boot(pw, srv);
  try {
    const now = Date.now();
    await seed(page, {
      soiree: { id: 's', startedAt: now - 3 * H, players: [moi, ami], drinks: { [moi]: [{ t: now - 1000 }] }, activeAt: now },
      games: [{ id: 'g1', startedAt: now - 2 * H, endedAt: now - 90 * 60000, config: cfgOf(moi, ami), darts: [T(20)], validated: 1, abandoned: true, soiree: 's' },
        { id: 'c1', startedAt: now - H, endedAt: now - 30 * 60000, config: { players: [moi, ami], game: 'cricket', mode: 'points', legsToWin: 1 }, darts: [T(20, 1)], validated: 1, abandoned: true }],
    });
    await reload(page);
    await settle(page);
    const out = await page.evaluate(async id => {
      const s = await import('/src/ui/store.js');
      const { soireeModel } = await import('/src/engine/soiree.js');
      s.endSoiree();
      // Le tableau de bord de la soirée : mêmes parties (par `soiree`) et mêmes verres (registre) que l'écran.
      const dash = await import('/src/ui/screens/v2/soireedash.js');
      const { games, ck, party } = dash.soireeGamesOf('s');
      const m = soireeModel(games, x => x, ck, { party, drinks: s.soireeDrinkEntries('s') });
      return { inCk: (s.store.ckGames.find(g => g.id === 'c1').drinks || {})[id]?.length || 0, reg: s.soireeDrinkTotal('s').units, dash: m.drinks, cricket: m.counts.cricket };
    }, moi);
    assert.equal(out.inCk, 0, 'jamais dans le Cricket');
    assert.equal(out.reg, 1, 'le registre de la soirée compte le verre');
    assert.equal(out.dash, 1, 'le tableau de bord de la soirée compte le verre');
    assert.equal(out.cricket, 1, 'le Cricket est dans la soirée (par son identifiant, 0.35.0)');
  } finally { await browser.close(); await srv.close(); }
});

test('I1 : aucune partie pour accueillir les verres : la soirée est close quand même, le verre est au registre (0.35.0)', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page, ids: [moi, ami] } = await boot(pw, srv);
  try {
    const last = Date.now() - 7 * H;
    await seed(page, { soiree: { id: 's', startedAt: last - 3 * H, players: [moi, ami], drinks: { [moi]: [{ t: last }] }, activeAt: last } });
    await reload(page);
    await settle(page);
    const db = await readDb(page);
    // 0.35.0 : la fin n'est plus refusée pour des verres : la soirée est close, le verre est au registre.
    assert.equal(db.settings.soiree, undefined, 'soirée close');
    assert.equal(regOf(db, 's').filter(e => e.p === moi).length, 1, 'verre intact au registre');
    assert.equal(db.settings.autoclose.length, 1, 'avis de clôture');
  } finally { await browser.close(); await srv.close(); }
});

test('B1 : deux onglets, l\'onglet en retard ne clôt rien et n\'adopte pas la base', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page: a, ids: [moi] } = await boot(pw, srv, ['Moi']);
  try {
    const now = Date.now();
    const t = { id: 't', startedAt: now - 5 * H - 60000, endedAt: null, activeAt: now - 5 * H, player: moi, setId: null, mode: 'coach', exercise: 'groupement', darts: [D(20), D(1)] };
    await seed(a, { trainings: [t] });
    await reload(a);
    await settle(a);
    // L'autre onglet continue la séance : 5 fléchettes, maintenant.
    await putTr(a, { ...t, darts: Array.from({ length: 5 }, () => D(20)), activeAt: now });
    await comeBack(a, 2 * H);
    const db = await readDb(a);
    const rec = db.trainings.find(r => r.id === 't');
    assert.equal(rec.darts.length, 5, 'les 5 fléchettes de la base sont gardées');
    assert.equal(rec.endedAt, null, 'séance toujours ouverte');
    assert.equal(rec.autoClosed, undefined);
    assert.equal(db.settings.autoclose, undefined);
    // La mémoire reste la référence : jamais remplacée par la base.
    assert.equal(await a.evaluate(async () => (await import('/src/ui/store.js')).store.tr.darts.length), 2);
  } finally { await browser.close(); await srv.close(); }
});

test('Écriture refusée à mi-chemin : la base garde l\'état d\'avant ; RÉESSAYER ne double aucun verre', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page, ids: [moi, ami] } = await boot(pw, srv);
  try {
    const now = Date.now();
    const last = now - 5.5 * H;
    await seed(page, {
      soiree: { id: 's', startedAt: last - 3 * H, players: [moi, ami], drinks: { [moi]: [{ t: last }] }, activeAt: last },
      games: [{ id: 'g1', startedAt: last - 2 * H, endedAt: last - H, config: cfgOf(moi, ami), darts: [T(20)], validated: 1, abandoned: true, soiree: 's' }],
    });
    await reload(page);
    await settle(page);
    assert.equal((await readDb(page)).settings.soiree.id, 's', 'à 5 h 30 : encore ouverte');
    // Le stockage refuse l'écriture des réglages (la clôture n'écrit plus de partie depuis la 0.35.0) : la transaction entière est annulée.
    await page.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      window.__failPut = true;
      IDBObjectStore.prototype.put = function (...a) { if (window.__failPut && this.name === 'settings') throw new DOMException('plein', 'QuotaExceededError'); return put.apply(this, a); };
    });
    await comeBack(page, H);
    let db = await readDb(page);
    assert.equal(db.settings.soiree.id, 's', 'rien d\'écrit : la soirée est intacte dans la base');
    assert.equal(regOf(db, 's').filter(e => e.p === moi).length, 1, 'verre toujours au registre');
    assert.equal(db.games.find(g => g.id === 'g1').drinks, undefined);
    assert.equal(db.settings.autoclose, undefined, 'pas d\'avis sans la clôture');
    assert.deepEqual(drinkTimesOf(db), [last]);
    // Le stockage répond de nouveau : RÉESSAYER réécrit tout, sans double comptage.
    await page.evaluate(async () => { window.__failPut = false; const s = await import('/src/ui/store.js'); await s.resaveAll(); });
    await settle(page);
    db = await readDb(page);
    assert.equal(db.settings.soiree, undefined, 'clé « soiree » retirée');
    assert.deepEqual(drinkTimesOf(db), [last], 'un seul verre, pas de double comptage');
    assert.equal(regOf(db, 's').filter(e => e.p === moi).length, 1);
    assert.equal(db.settings.autoclose.length, 1);
  } finally { await browser.close(); await srv.close(); }
});

test('m1 : resaveAll retire les clés « soiree » et « autoclose » devenues vides', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page, ids: [moi, ami] } = await boot(pw, srv);
  try {
    await seed(page, { extra: { autoclose: [{ kind: 'training', id: 'x', closedAt: Date.now(), at: Date.now() }], soiree: { id: 's', startedAt: Date.now() - 1000, players: [moi, ami], drinks: { [moi]: [{ t: 1 }] } } } });
    await page.evaluate(async () => { const s = await import('/src/ui/store.js'); s.store.soiree = null; s.store.autoNotices = []; await s.resaveAll(); });
    await settle(page);
    const db = await readDb(page);
    assert.equal(db.settings.soiree, undefined);
    assert.equal(db.settings.autoclose, undefined);
  } finally { await browser.close(); await srv.close(); }
});

test('m2 : une soirée d\'avant la 0.27.4 (sans activeAt) reçoit « maintenant » à la première ouverture, rien n\'est clos', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page, ids: [moi, ami] } = await boot(pw, srv);
  try {
    const old = Date.now() - 20 * H;
    await seed(page, { soiree: { id: 's', startedAt: old, players: [moi, ami], drinks: {} } });
    await reload(page);
    await settle(page);
    const db = await readDb(page);
    assert.equal(db.settings.soiree.id, 's', 'pas close à l\'aveugle');
    assert.ok(Math.abs(db.settings.soiree.activeAt - Date.now()) < 60000, `activeAt = maintenant (${db.settings.soiree.activeAt})`);
  } finally { await browser.close(); await srv.close(); }
});

test('m3 : une partie de Cricket reçue d\'un ami ne compte pas dans l\'activité de la soirée', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page, ids: [moi, ami] } = await boot(pw, srv);
  try {
    const last = Date.now() - 7 * H;
    const ck = { players: [moi, ami], game: 'cricket', mode: 'points', legsToWin: 1 };
    await seed(page, {
      soiree: { id: 's', startedAt: last - 3 * H, players: [moi, ami], drinks: {}, activeAt: last },
      games: [
        { id: 'g1', startedAt: last - 2 * H, endedAt: last - H, config: cfgOf(moi, ami), darts: [T(20)], validated: 1, abandoned: true, soiree: 's' },
        { id: 'c-ami', startedAt: Date.now() - 2 * H, endedAt: Date.now() - H, config: ck, darts: [T(20, 1)], validated: 1, abandoned: true, owner: '123e4567-e89b-12d3-a456-426614174000' },
      ],
    });
    await reload(page);
    await settle(page);
    assert.equal((await readDb(page)).settings.soiree, undefined, 'soirée close malgré la partie récente de l\'ami');
  } finally { await browser.close(); await srv.close(); }
});

test('m4 : séance vide supprimée par la clôture : l\'écran est redessiné (plus d\'écran de saisie)', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page, ids: [moi] } = await boot(pw, srv, ['Moi']);
  try {
    const now = Date.now();
    await seed(page, { trainings: [{ id: 't', startedAt: now - 60000, endedAt: null, activeAt: now - 30000, player: moi, setId: null, mode: 'coach', exercise: 'groupement', darts: [] }] });
    await reload(page);
    await page.evaluate(() => { location.hash = '#/entrainement'; });
    await page.waitForSelector('.screen');
    await page.evaluate(() => { document.querySelector('.screen').dataset.mark = 'avant'; });
    await comeBack(page, 7 * H);
    const db = await readDb(page);
    assert.equal(db.trainings.length, 0, 'séance vide supprimée');
    assert.equal(await page.evaluate(async () => (await import('/src/ui/store.js')).store.tr), null);
    assert.equal(await page.evaluate(() => document.querySelector('.screen').dataset.mark || null), null, 'l\'écran a été redessiné');
  } finally { await browser.close(); await srv.close(); }
});

test('m5 : ROUVRIR une séance restitue les changements de jeu retirés au rangement', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page, ids: [moi] } = await boot(pw, srv, ['Moi']);
  try {
    const last = Date.now() - 7 * H;
    await seed(page, { trainings: [{ id: 't', startedAt: last - 60000, endedAt: null, activeAt: last, player: moi, setId: null, mode: 'coach', exercise: 'groupement', darts: [D(20), D(1)], setChanges: [{ at: 2, setId: 'ds-droit-22' }] }] });
    await reload(page);
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForSelector('.sess-note[data-notice="training"]');
    await settle(page);
    let db = await readDb(page);
    assert.equal(db.trainings[0].setChanges, undefined, 'retiré au rangement (aucune fléchette avec ce jeu)');
    await page.click('.sess-note[data-notice="training"] .reopen');
    await settle(page);
    db = await readDb(page);
    assert.deepEqual(db.trainings[0].setChanges, [{ at: 2, setId: 'ds-droit-22' }], 'restitué à la réouverture');
    assert.equal(db.trainings[0].endedAt, null);
  } finally { await browser.close(); await srv.close(); }
});

test('m6 : le bandeau compte une partie solo (séance de jeu) ou les séries (exercices)', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page, ids: [moi] } = await boot(pw, srv, ['Moi']);
  try {
    const out = await page.evaluate(async id => {
      const s = await import('/src/ui/store.js');
      const now = Date.now();
      const D = n => ({ segment: n, multiplier: 1, ring: 'in' });
      s.store.tr = { id: 'a', mode: 'jeu', exercise: 'x01', startedAt: now, darts: [], player: id };
      const jeu = s.openSessions().find(x => x.kind === 'training');
      s.store.tr = { id: 'b', mode: 'coach', exercise: 'groupement', startedAt: now, darts: [D(20), D(1), D(5), D(20)], player: id };
      const ex = s.openSessions().find(x => x.kind === 'training');
      s.store.tr = null;
      return { jeu: [jeu.count, jeu.unit], ex: [ex.count, ex.unit] };
    }, moi);
    assert.deepEqual(out.jeu, [1, ['partie solo', 'parties solo']]);
    assert.equal(out.ex[1][0], 'série');
    assert.ok(out.ex[0] >= 1);
  } finally { await browser.close(); await srv.close(); }
});

test('I3 / I4 : un seul bandeau (pas de bouton « en cours » en double) ; dans Stats, pas de nombre de parties', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page, ids: [moi, ami] } = await boot(pw, srv);
  try {
    await page.evaluate(async id => { const s = await import('/src/ui/store.js'); s.saveSetting && s.saveSetting('profile', id); }, moi);
    const now = Date.now();
    await seed(page, {
      soiree: { id: 's', startedAt: now - 2 * H, players: [moi, ami], drinks: {}, activeAt: now },
      games: [
        { id: 'g1', startedAt: now - 90 * 60000, endedAt: now - 60 * 60000, config: cfgOf(moi, ami), darts: [T(20), T(20), T(20)], validated: 3, abandoned: true, soiree: 's' },
        { id: 'g2', startedAt: now - 20 * 60000, endedAt: null, config: cfgOf(moi, ami), darts: [T(20), T(19)], validated: 2, abandoned: false, soiree: 's', activeAt: now },
      ],
      trainings: [{ id: 't', startedAt: now - 30 * 60000, endedAt: null, activeAt: now, player: moi, setId: null, mode: 'coach', exercise: 'groupement', darts: [D(20), D(1)] }],
    });
    await reload(page);
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForSelector('.sess');
    assert.equal(await page.locator('.soiree-btn.on, .tr-btn.on').count(), 0, 'accueil : pas de bouton « en cours » en plus du bandeau');
    assert.equal(await page.locator('.sess').count(), 2);
    assert.equal(await page.locator('.sess a.btn[href="#/soiree"]').count(), 1, 'OUVRIR la soirée');
    assert.match(await page.textContent('.sess[data-sess="soiree"]'), /\d\sparties?/, 'accueil : le nombre de parties reste affiché');
    for (const hash of ['#/stats', '#/stats/parties']) {
      await page.evaluate(h => { location.hash = h; }, hash);
      await page.waitForSelector('.sess');
      for (const el of await page.locator('.sess').all()) {
        const txt = (await el.textContent()).replace(/\s+/g, ' ');
        assert.match(txt, /depuis \d\d:\d\d/, `durée et heure de début dans ${hash}`);
        assert.doesNotMatch(txt, /\d+ (partie|parties|série|séries|exercice|exercices)\b/, `pas de nombre de parties dans ${hash} : ${txt}`);
      }
    }
  } finally { await browser.close(); await srv.close(); }
});

test('m8 : REMPLACER TOUT vide la clé « autoclose » (pur)', () => {
  const empty = { players: [], games: [], current: null, display: {}, lastSetup: null, trainings: [], training: null, dartSets: [] };
  const b = parseBackup(JSON.stringify(makeBackup({ players: [], games: [], current: null, display: {}, lastSetup: null }, { app: 'test' })));
  const plan = importPlan(empty, b, 'replace');
  assert.ok(plan.ops.some(o => o.store === 'settings' && o.del === 'autoclose'), 'la clé est supprimée');
  const merge = importPlan(empty, b, 'merge');
  assert.ok(!merge.ops.some(o => o.del === 'autoclose'), 'FUSIONNER ne touche pas aux avis');
});

test('m8 : REMPLACER TOUT vide les avis en mémoire', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page } = await boot(pw, srv);
  try {
    const n = await page.evaluate(async () => {
      const s = await import('/src/ui/store.js');
      s.store.autoNotices = [{ kind: 'training', id: 'x', closedAt: Date.now(), at: Date.now() }];
      const { parseBackup } = await import('/src/data/backup.js');
      s.applyImport(parseBackup(JSON.stringify(s.exportBackup('test'))), 'replace');
      return s.store.autoNotices.length;
    });
    await settle(page);
    assert.equal(n, 0);
    assert.equal((await readDb(page)).settings.autoclose, undefined);
  } finally { await browser.close(); await srv.close(); }
});

test('B1 : écriture refusée puis une petite écriture réussie : la fléchette seulement en mémoire n\'est jamais effacée', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page, ids: [moi, ami] } = await boot(pw, srv);
  try {
    const now = Date.now();
    await seed(page, {
      games: [{ id: 'g', startedAt: now - 60000, endedAt: null, config: cfgOf(moi, ami), darts: [T(20), T(20)], validated: 0, abandoned: false, activeAt: now }],
      trainings: [{ id: 't', startedAt: now - 5 * H - 60000, endedAt: null, activeAt: now - 5 * H, player: moi, setId: null, mode: 'coach', exercise: 'groupement', darts: [D(20)] }],
    });
    await reload(page);
    await settle(page);
    await page.evaluate(async () => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...a) { if (window.__fail && this.name === 'games') throw new DOMException('plein', 'QuotaExceededError'); return put.apply(this, a); };
      window.__fail = true;
      const s = await import('/src/ui/store.js');
      s.store.current.darts.push({ segment: 19, multiplier: 3 }); s.saveCurrent(); // refusée : n'existe qu'en mémoire
    });
    await settle(page);
    await page.evaluate(async () => { const s = await import('/src/ui/store.js'); s.saveSetting('heatScale', 'x'); }); // une petite écriture réussit
    await settle(page);
    await comeBack(page, 2 * H);
    assert.equal(await page.evaluate(async () => (await import('/src/ui/store.js')).store.current.darts.length), 3, 'fléchette gardée en mémoire');
    const db = await readDb(page);
    assert.equal(db.trainings[0].endedAt, null, 'rien n\'est clos tant que la mémoire n\'est pas écrite');
    // RÉESSAYER réécrit tout : la fléchette arrive dans la base.
    await page.evaluate(async () => { window.__fail = false; const s = await import('/src/ui/store.js'); await s.resaveAll(); });
    await settle(page);
    assert.equal((await readDb(page)).current.darts.length, 3);
  } finally { await browser.close(); await srv.close(); }
});

test('B2 : fin manuelle sans partie close puis abandon de la partie vide : les verres survivent (registre)', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page, ids: [moi, ami] } = await boot(pw, srv);
  try {
    const now = Date.now();
    await seed(page, {
      soiree: { id: 's', startedAt: now - H, players: [moi, ami], drinks: {}, activeAt: now },
      games: [{ id: 'g2', startedAt: now - 1000, endedAt: null, config: cfgOf(moi, ami), darts: [], validated: 0, abandoned: false, soiree: 's', activeAt: now, drinks: { [moi]: [{ t: now - 5000, at: 0 }, { t: now - 4000, at: 0, v: 0.5 }] } }],
    });
    await reload(page);
    await settle(page);
    await page.evaluate(async () => { const s = await import('/src/ui/store.js'); s.endSoiree(); s.archiveCurrent(true); });
    await settle(page);
    const db = await readDb(page);
    assert.equal(drinkTimesOf(db).length, 2, 'verres gardés');
    assert.equal(db.current, null);
    assert.ok(regOf(db, 's').some(e => e.v === 0.5), '0.35.0 : les verres sont au registre de la soirée, pinte comprise');
  } finally { await browser.close(); await srv.close(); }
});

test('I1 : TERMINER pendant la première partie : les verres du spectateur restent au registre ; sans aucune partie : la fin n\'est plus refusée (0.35.0)', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page, ids: [moi, ami, sp] } = await boot(pw, srv, ['Moi', 'Ami', 'Spect']);
  try {
    const now = Date.now();
    await seed(page, {
      soiree: { id: 's', startedAt: now - H, players: [moi, ami, sp], drinks: { [sp]: [{ t: now - 9000 }, { t: now - 8000, v: 0.5 }] }, activeAt: now },
      games: [{ id: 'g2', startedAt: now - 60000, endedAt: null, config: cfgOf(moi, ami), darts: [T(20)], validated: 1, abandoned: false, soiree: 's', activeAt: now }],
    });
    await reload(page);
    await settle(page);
    await page.evaluate(() => { location.hash = '#/'; });
    await page.click('.sess[data-sess="soiree"] [data-act="sess-end"]');
    await page.click('[data-act="sess-end-yes"]');
    await settle(page);
    let db = await readDb(page);
    assert.equal(db.settings.soiree, undefined);
    assert.equal(drinkTimesOf(db).length, 2, 'verres du spectateur gardés');
    assert.equal(regOf(db, 's').filter(e => e.p === sp).length, 2, 'au registre (0.35.0)');
    // Aucune partie du tout : la fin n'est plus refusée (0.35.0).
    await seed(page, { soiree: { id: 's2', startedAt: now - H, players: [moi, ami], drinks: { [moi]: [{ t: now - 1000 }] }, activeAt: now } });
    await reload(page);
    await page.evaluate(() => { location.hash = '#/'; });
    await page.click('.sess[data-sess="soiree"] [data-act="sess-end"]');
    await page.click('[data-act="sess-end-yes"]');
    await settle(page);
    db = await readDb(page);
    assert.equal(db.settings.soiree, undefined, 'soirée close sans refus');
    assert.equal(regOf(db, 's2').filter(e => e.p === moi).length, 1, 'verre gardé au registre');
  } finally { await browser.close(); await srv.close(); }
});

test('m1 : deux retours au premier plan de suite : une seule vérification, aucun verre compté deux fois', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page, ids: [moi, ami] } = await boot(pw, srv);
  try {
    const last = Date.now() - 5 * H;
    await seed(page, {
      soiree: { id: 's', startedAt: last - 3 * H, players: [moi, ami], drinks: { [moi]: [{ t: last }] }, activeAt: last },
      games: [{ id: 'g1', startedAt: last - 2 * H, endedAt: last - H, config: cfgOf(moi, ami), darts: [T(20)], validated: 1, abandoned: true, soiree: 's' }],
    });
    await reload(page);
    await settle(page);
    await page.evaluate(() => { const r = Date.now; Date.now = () => r() + 2 * 3600000; document.dispatchEvent(new Event('visibilitychange')); document.dispatchEvent(new Event('visibilitychange')); });
    await page.waitForTimeout(500);
    await settle(page);
    assert.equal(await page.evaluate(async () => !!(await import('/src/ui/store.js')).store.soiree), false);
    await page.evaluate(async id => { const s = await import('/src/ui/store.js'); s.soireeAddDrink(id); }, moi); // sans soirée : ne fait rien
    await settle(page);
    const db = await readDb(page);
    assert.equal(drinkTimesOf(db).length, 1, 'un seul verre au total');
    assert.equal(db.settings.soiree, undefined);
  } finally { await browser.close(); await srv.close(); }
});

test('m3 / m4 : bandeau d\'une soirée de Cricket (compte X01 + Cricket) ; pas de bandeau d\'entraînement si le mode est coupé', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page, ids: [moi, ami] } = await boot(pw, srv);
  try {
    const now = Date.now();
    const ck = { players: [moi, ami], game: 'cricket', mode: 'points', legsToWin: 1 };
    await seed(page, {
      soiree: { id: 's', startedAt: now - 2 * H, players: [moi, ami], drinks: {}, activeAt: now },
      games: [{ id: 'c1', startedAt: now - H, endedAt: now - 30 * 60000, config: ck, darts: [T(20, 1)], validated: 1, abandoned: true }],
      trainings: [{ id: 't', startedAt: now - 30 * 60000, endedAt: null, activeAt: now, player: moi, setId: null, mode: 'coach', exercise: 'groupement', darts: [D(20)] }],
    });
    await reload(page);
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForSelector('.sess[data-sess="soiree"]');
    assert.match(await page.textContent('.sess[data-sess="soiree"]'), /1\sparties?/, 'une partie de Cricket compte');
    await page.evaluate(async () => { const s = await import('/src/ui/store.js'); s.setMode('train', false); s.setMode('soiree', true); });
    assert.equal(await page.evaluate(async () => (await import('/src/ui/store.js')).openSessions().some(x => x.kind === 'training')), false);
  } finally { await browser.close(); await srv.close(); }
});

test('m5 : une activité notée dans le futur est ramenée à maintenant', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page, ids: [moi, ami] } = await boot(pw, srv);
  try {
    const now = Date.now();
    await seed(page, { soiree: { id: 's', startedAt: now - H, players: [moi, ami], drinks: {}, activeAt: now + 3 * H } });
    await reload(page);
    await settle(page);
    const db = await readDb(page);
    assert.ok(db.settings.soiree.activeAt <= Date.now(), `activeAt = ${db.settings.soiree.activeAt}`);
  } finally { await browser.close(); await srv.close(); }
});
