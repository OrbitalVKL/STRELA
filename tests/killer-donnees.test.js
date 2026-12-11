// 0.34.0 : Killer et jeux de cible, DONNÉES — aucune perte, aucune fuite. Sauvegarde aller-retour (pur et dans la vraie
// appli), suppression d'un joueur, partie en cours relue au démarrage, jamais dans store.games / ckGames / friendGames
// ni dans les stats, la synchronisation, la clôture automatique.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, reload, readDb, settle, createPlayer } from '../tools/lib/app.mjs';
import { makeBackup, parseBackup, importPlan, BackupError } from '../src/data/backup.js';
import { deletePlayer } from '../src/engine/players.js';
import { computeKiller } from '../src/engine/killer.js';
import { computeCible } from '../src/engine/cible.js';
import { isParty, partyState } from '../src/engine/party.js';
import { ds } from './helpers.js';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';

const KCFG = { game: 'killer', players: ['a', 'b', 'c'] };
const KDARTS = ds('S17 S3 S11  S17 S17 S17  D3 D3 0  S11 0 0  T3 T3 0  S11 T17');
const CCFG = { game: 'cible', exercise: 'serpent', players: ['a', 'b'], seed: 'g-c1' };
const CDARTS = ds('S20 S1 S18  S20 S5 S1  S4 S13 S6');
const KILL = { id: 'gk', startedAt: 1000, endedAt: 5000, config: KCFG, darts: KDARTS, validated: KDARTS.length, abandoned: false };
const CIBLE = { id: 'gc', startedAt: 6000, endedAt: 9000, config: CCFG, darts: CDARTS, validated: CDARTS.length, abandoned: true };
const CUR = { id: 'gp', startedAt: 9500, endedAt: null, config: { game: 'killer', players: ['a', 'b'] }, darts: ds('S5 S9 S5'), validated: 3, abandoned: false, ui: { mult: 3 } };
const P = ['a', 'b', 'c'].map((id, i) => ({ id, name: id.toUpperCase(), avatar: { kind: 'initials', color: i }, archived: false, checkout: { double: 16, avoidBull: false } }));
const LOCAL = { players: P, games: [KILL, CIBLE], current: CUR, display: { theme: 'auto', night: false, vibrate: true, anim: true, sound: true, voice: true }, lastSetup: { players: ['a', 'b'], game: 'cible', cibleExercise: 'serpent', shuffle: false } };
const EMPTY = { players: [], games: [], current: null, display: LOCAL.display, lastSetup: null };

test('moteurs : isParty et partyState reconnaissent Killer et cible, jamais X01 ni Cricket', () => {
  assert.equal(isParty(KILL), true);
  assert.equal(isParty(CIBLE), true);
  assert.equal(isParty({ config: { startScore: 501, players: ['a'] } }), false);
  assert.equal(isParty({ config: { game: 'cricket', players: ['a'] } }), false);
  assert.equal(partyState(KCFG, KDARTS).status, 'finished');
  assert.equal(partyState(CCFG, CDARTS).status, 'playing');
});

test('sauvegarde : aller-retour avec un Killer, un Serpent et un Killer en cours (REMPLACER TOUT)', () => {
  const file = JSON.stringify(makeBackup(LOCAL, { app: '0.34.0', dbVersion: 3, now: new Date(Date.UTC(2026, 11, 10)) }));
  const b = parseBackup(file);
  assert.equal(b.summary.games, 2);
  assert.equal(b.summary.current, true);
  const plan = importPlan(EMPTY, b, 'replace');
  assert.deepEqual(plan.state.games.map(g => g.id).sort(), ['gc', 'gk']);
  assert.deepEqual(plan.state.games.find(g => g.id === 'gk').config, KCFG);
  assert.equal(plan.state.games.find(g => g.id === 'gc').abandoned, true);
  const { ui, ...cur } = CUR;
  assert.deepEqual(plan.state.current, cur);
  assert.equal(plan.state.lastSetup.cibleExercise, 'serpent');
  // FUSIONNER sur un téléphone qui a déjà le Killer : pas de doublon.
  const merged = importPlan({ ...EMPTY, players: P, games: [KILL] }, b, 'merge');
  assert.equal(merged.state.games.filter(g => g.id === 'gk').length, 1);
  assert.ok(merged.state.games.some(g => g.id === 'gc'));
});

test('sauvegarde : une partie Killer abîmée est refusée', () => {
  const bad = makeBackup({ ...LOCAL, games: [{ ...KILL, darts: [...KDARTS, ...ds('S1')] }] });
  assert.throws(() => parseBackup(JSON.stringify(bad)), BackupError);
  const bad2 = makeBackup({ ...LOCAL, games: [{ ...CIBLE, config: { ...CCFG, exercise: 'inconnu' } }] });
  assert.throws(() => parseBackup(JSON.stringify(bad2)), BackupError);
});

test('suppression d\'un joueur : ses parties Killer et cible restent, anonymisées, et se relisent', () => {
  const r = deletePlayer(P, [KILL, CIBLE], 'b');
  assert.deepEqual(r.kept.sort(), ['gc', 'gk']);
  const k = r.games.find(g => g.id === 'gk');
  assert.deepEqual(k.config.players, ['a', '~1', 'c']);
  assert.doesNotThrow(() => computeKiller(k.config, k.darts));
  const c = r.games.find(g => g.id === 'gc');
  assert.doesNotThrow(() => computeCible(c.config, c.darts));
  // Joueur seul dans sa partie de cible : la partie disparaît.
  const solo = { ...CIBLE, id: 'gs', config: { ...CCFG, players: ['a'] } };
  assert.deepEqual(deletePlayer(P, [solo], 'a').removed, ['gs']);
});

async function boot(srv) {
  const browser = await pw.chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await openApp(page, srv.url);
  for (const [n, c] of [['Alpha', 0], ['Bravo', 3], ['Charlie', 6]]) await createPlayer(page, n, { color: c });
  return { browser, page, errors };
}

const putGames = (page, games) => page.evaluate(g => new Promise(res => {
  const r = indexedDB.open('strela');
  r.onsuccess = () => { const tx = r.result.transaction(['games'], 'readwrite'); g.forEach(x => tx.objectStore('games').put(x)); tx.oncomplete = () => { r.result.close(); res(); }; };
}), games);

test('dans l\'appli : lecture au démarrage, rangement à part, sauvegarde et REMPLACER TOUT, suppression d\'un joueur', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page, errors } = await boot(srv);
  try {
    const ids = await page.evaluate(() => window.__strelaPlayers().map(p => p.id));
    const [a, b, c] = ids;
    const kill = { ...KILL, config: { game: 'killer', players: [a, b, c] } };
    const cible = { ...CIBLE, config: { ...CCFG, players: [a, b] } };
    const cur = { id: 'gp', startedAt: Date.now(), endedAt: null, config: { game: 'killer', players: [a, b] }, darts: ds('S5 S9 S5').map(d => ({ ...d })), validated: 3, abandoned: false };
    const x01 = { id: 'gx', startedAt: 2000, endedAt: 3000, config: { startScore: 301, outMode: 'double', legsToWin: 1, players: [a, b] }, darts: ds('T20 T20 T20 T20 T20 T20 T20 T19 D12'), validated: 9, abandoned: false };
    await putGames(page, [kill, cible, cur, x01]);
    await reload(page);
    const mem = await page.evaluate(() => ({ pt: window.__strelaPt(), g: window.__strelaGames() }));
    assert.deepEqual(mem.pt.games.map(g => g.id).sort(), ['gc', 'gk']);
    assert.equal(mem.pt.current && mem.pt.current.id, 'gp');
    assert.deepEqual(mem.g.games.map(g => g.id), ['gx'], 'seule la partie X01 est une partie X01');
    assert.deepEqual(mem.g.friendGames, []);
    // L'accueil propose de reprendre le Killer, et la reprise mène au jeu.
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForSelector('a.resume');
    assert.match(await page.textContent('a.resume'), /KILLER/);
    await page.click('a.resume');
    await page.waitForSelector('.ptplay');
    // Sauvegarde : tout y est, aller-retour dans la vraie appli.
    const file = await page.evaluate(async () => { const s = await import('/src/ui/store.js'); return JSON.stringify(s.exportBackup('0.34.0')); });
    const b1 = parseBackup(file);
    assert.equal(b1.summary.games, 3, 'X01 + Killer + cible clos');
    assert.equal(b1.summary.current, true);
    await page.evaluate(async f => { const s = await import('/src/ui/store.js'); const { parseBackup: pb } = await import('/src/data/backup.js'); s.applyImport(pb(f), 'replace'); }, file);
    await settle(page);
    const after = await page.evaluate(() => ({ pt: window.__strelaPt(), g: window.__strelaGames() }));
    assert.deepEqual(after.pt.games.map(g => g.id).sort(), ['gc', 'gk']);
    assert.equal(after.pt.current && after.pt.current.id, 'gp');
    assert.deepEqual(after.g.games.map(g => g.id), ['gx']);
    const db = await readDb(page);
    assert.equal(db.games.length, 3);
    assert.equal(db.current && db.current.id, 'gp');
    // Stats et historique : le Killer n'est jamais compté dans les parties de Alpha, mais il est dans l'historique.
    await page.evaluate(() => { location.hash = '#/historique'; });
    await page.click('[data-act="h2-all"][data-arg="1"]');
    await page.waitForSelector('a.hrow[href^="#/partie-jeu/"]');
    assert.equal(await page.locator('a.hrow[href^="#/partie-jeu/"]').count(), 2);
    // Suppression d'un joueur du Killer en cours : refusée (il est en partie).
    const refused = await page.evaluate(async id => { const s = await import('/src/ui/store.js'); return s.deletePlayer(id); }, a);
    assert.equal(refused, false);
    // Charlie n'est que dans le Killer clos : sa suppression garde la partie, anonymisée.
    const ok = await page.evaluate(async id => { const s = await import('/src/ui/store.js'); return s.deletePlayer(id); }, c);
    assert.equal(ok, true);
    await settle(page);
    const gk = (await readDb(page)).games.find(g => g.id === 'gk');
    assert.deepEqual(gk.config.players, [a, b, '~2']);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await srv.close();
  }
});

test('démarrer un Killer range l\'autre partie en cours ; une partie X01 aussi (une seule en cours)', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page, errors } = await boot(srv);
  try {
    const r = await page.evaluate(async () => {
      const s = await import('/src/ui/store.js');
      const ids = s.store.players.map(p => p.id);
      s.startKiller({ players: [ids[0], ids[1]], shuffle: false });
      s.store.pt.darts = [{ segment: 5, multiplier: 1 }, { segment: 9, multiplier: 1 }];
      s.savePt();
      s.startGame({ players: [ids[0], ids[1]], startScore: 301, outMode: 'double', legsToWin: 1, shuffle: false });
      const afterX01 = { pt: s.store.pt, ptGames: s.store.ptGames.map(g => ({ abandoned: g.abandoned })), current: !!s.store.current };
      s.store.current.darts = [{ segment: 20, multiplier: 3 }];
      s.saveCurrent();
      s.startCible({ players: [ids[0]], exercise: 'golf', shuffle: false });
      return { afterX01, x01Archived: s.store.games.length, pt: s.store.pt.config.exercise, seed: s.store.pt.config.seed === s.store.pt.id, current: s.store.current };
    });
    assert.equal(r.afterX01.pt, null, 'le Killer est rangé par X01');
    assert.deepEqual(r.afterX01.ptGames, [{ abandoned: true }]);
    assert.equal(r.x01Archived, 1, 'le X01 est rangé par le jeu de cible');
    assert.equal(r.pt, 'golf');
    assert.equal(r.seed, true, 'graine = identifiant de la partie');
    assert.equal(r.current, null);
    await settle(page);
    const db = await readDb(page);
    assert.equal(db.current && db.current.config.game, 'cible', 'une seule partie en cours dans la base');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await srv.close();
  }
});

test('lastSetup nul : lancer un Killer garde legsToWin à 1, un X01 lancé ensuite se relit', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page, errors } = await boot(srv);
  try {
    const r = await page.evaluate(async () => {
      const s = await import('/src/ui/store.js');
      const ids = s.store.players.map(p => p.id);
      s.store.lastSetup = null;
      s.startKiller({ players: [ids[0], ids[1]], shuffle: false });
      const legs = s.store.lastSetup.legsToWin;
      s.startGame({ players: [ids[0], ids[1]], startScore: 301, outMode: 'double', legsToWin: s.store.lastSetup.legsToWin, shuffle: false });
      return { legs, cfgLegs: s.store.current.config.legsToWin };
    });
    assert.equal(r.legs, 1);
    assert.equal(r.cfgLegs, 1);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await srv.close();
  }
});

test('groupWinners ignore les parties Killer / cible ; ptd-del-no ferme', async () => {
  const fs = await import('node:fs');
  assert.match(fs.readFileSync(new URL('../src/ui/screens/v2/history2.js', import.meta.url), 'utf8'), /g\.abandoned \|\| isParty\(g\)/);
  assert.match(fs.readFileSync(new URL('../src/ui/back.js', import.meta.url), 'utf8'), /'ptd-del-no'/);
});
