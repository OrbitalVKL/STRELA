// 0.37.0 : comptage automatique (Autodarts) dans la vraie appli servie en http, face au faux Board Manager
// (tools/lib/autodarts-sim.mjs) : réglage de l'hôte, TESTER, touche AUTO, fléchettes lues par les caméras (cases, score, `pos`),
// VALIDER → RETRAIT → retrait → prête, fléchette caméra corrigée à la main → entrée `fix` au journal, coupure → PERDUE puis
// reprise sans doublon, forme inconnue, forme 2.1 ; touche VOIX masquée d'office. Playwright (sauté s'il est absent).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { startAutodartsSim } from '../tools/lib/autodarts-sim.mjs';
import { openApp, readDb, settle, snapshot, ack, createPlayer, newGame, validate, undo, throwDarts } from '../tools/lib/app.mjs';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';

/** Attend que `fn` (asynchrone) soit vraie, au plus 8 s. */
async function until(fn, what) {
  const t0 = Date.now();
  for (;;) {
    if (await fn()) return;
    if (Date.now() - t0 > 8000) assert.fail(`délai dépassé : ${what}`);
    await new Promise(r => setTimeout(r, 100));
  }
}
const nDarts = async page => { await settle(page); const c = (await readDb(page)).current; return c ? c.darts.length : 0; };
const waitDarts = (page, n) => until(async () => (await nDarts(page)) === n, `${n} fléchette(s) en base`);
const keyClass = page => page.evaluate(() => (document.querySelector('.key.cam') || {}).className || '');
const waitKey = (page, state) => until(async () => (await keyClass(page)).split(/\s+/).includes(state), `touche AUTO « ${state} »`);

test('comptage auto : réglage, touche AUTO, fléchettes des caméras, corrections, coupure, forme 2.1, VOIX masquée', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const sim = await startAutodartsSim({ shape: '2.0' });
  const browser = await pw.chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 410, height: 914 }, reducedMotion: 'reduce' });
    // Un moteur vocal existe : la touche VOIX ne tient donc qu'au réglage `voiceKey`.
    await ctx.addInitScript(() => { window.webkitSpeechRecognition = class { start() {} stop() {} abort() {} }; });
    const page = await ctx.newPage();
    await openApp(page, srv.url);
    await createPlayer(page, 'Ana');
    await createPlayer(page, 'Bob');

    // --- Réglages › Comptage auto : hôte (avec son port), TESTER.
    await page.evaluate(() => { location.hash = '#/reglages/comptage-auto'; });
    await page.waitForSelector('#camhost');
    await page.fill('#camhost', `127.0.0.1:${sim.port}`);
    await page.click('[data-act="cam-test"]');
    await page.waitForFunction(() => /Autodarts|injoignable/.test(document.querySelector('.vibe')?.textContent || ''));
    assert.match(await page.textContent('.vibe'), /Autodarts 2\.0\.2 · forme 2\.0 reconnue/);
    await until(async () => /CONNECTÉ/.test(await page.textContent('.cam-screen')), 'liaison connectée à l\'écran Réglages');
    assert.match(await page.textContent('.cam-screen'), /2\.0\.2 · RECONNUE/);

    // --- Une partie : touche AUTO présente et éteinte, VOIX absente par défaut.
    await newGame(page, ['Ana', 'Bob']);
    assert.ok(await page.$('.pad-k [data-act="cam-toggle"]'), 'touche AUTO au pavé');
    assert.equal(await page.$('[data-act="voice-mic"]'), null, 'VOIX masquée par défaut');
    assert.deepEqual((await keyClass(page)).split(/\s+/).filter(c => ['on', 'hold', 'lost', 'off'].includes(c)), ['off']);
    await page.click('[data-act="cam-toggle"]');
    await waitKey(page, 'on');

    // --- Volée d'Ana vue par les caméras : T20, S5, S1 (repère Autodarts : y vers le 20).
    sim.throw('T20', { x: 0.03, y: 0.6 });
    await waitDarts(page, 1);
    sim.throw('S5', { x: -0.1, y: 0.3 });
    sim.throw('S1', { x: 0.1, y: 0.3 });
    await waitDarts(page, 3);
    let db = await readDb(page);
    assert.deepEqual(db.current.darts.map(d => `${d.multiplier}x${d.segment}`), ['3x20', '1x5', '1x1']);
    assert.deepEqual(db.current.darts[0].pos, [0.03, -0.6], 'point d\'impact enregistré (y vers le bas chez Strela)');
    assert.deepEqual(db.current.darts[1].pos, [-0.1, -0.3]);
    const snap = await snapshot(page);
    assert.equal(snap.total, '66');
    assert.ok(snap.validate, 'volée en attente de VALIDER, comme à la main');

    // Les instantanés répétés ne comptent rien de plus.
    await new Promise(r => setTimeout(r, 700));
    assert.equal(await nDarts(page), 3);

    // --- VALIDER : RETRAIT ; retrait : prête.
    await validate(page);
    await waitKey(page, 'hold');
    assert.match(await page.textContent('.key.cam'), /RETRAIT/);
    sim.takeout();
    await waitKey(page, 'on');

    // --- Une fléchette caméra annulée puis corrigée au pavé : entrée « fix » au journal.
    sim.throw('T20', { x: 0.03, y: 0.6 });
    await waitDarts(page, 4);
    await undo(page);
    await waitDarts(page, 3);
    await throwDarts(page, '19');
    await waitDarts(page, 4);
    await until(async () => (await page.evaluate(() => window.__strelaSettings().autoscoreLog || [])).some(e => e.kind === 'fix'), 'correction au journal');
    const log = await page.evaluate(() => window.__strelaSettings().autoscoreLog);
    const fix = log.find(e => e.kind === 'fix');
    assert.deepEqual(fix.detected, { segment: 20, multiplier: 3 });
    assert.deepEqual(fix.corrected, { segment: 19, multiplier: 1 });
    assert.equal(log.filter(e => e.kind === 'ok').length, 3, 'les 3 fléchettes d\'Ana, gardées telles quelles');
    assert.equal((await readDb(page)).current.darts[3].pos, undefined, 'la fléchette tapée n\'a pas de point d\'impact');

    // --- Forme inconnue : PERDUE ; retour : rien n'est compté pendant.
    sim.setState({ hello: 'monde' });
    await waitKey(page, 'lost');
    sim.setState(null);
    await waitKey(page, 'on');

    // --- Coupure : PERDUE, une fléchette tombe pendant la coupure, retour sans doublon (T20 déjà vue, S20 nouvelle).
    sim.down();
    await waitKey(page, 'lost');
    sim.throw('S20', { x: 0, y: 0.45 });
    sim.up();
    await waitKey(page, 'on');
    await waitDarts(page, 5);
    await new Promise(r => setTimeout(r, 700));
    assert.equal(await nDarts(page), 5, 'pas de doublon après la reprise');
    db = await readDb(page);
    assert.deepEqual(db.current.darts.slice(3).map(d => `${d.multiplier}x${d.segment}`), ['1x19', '1x20']);

    // --- Forme 2.1 en cours de volée : la 3e fléchette de Bob (rang 2, Strela en compte 2).
    sim.setShape('2.1');
    await new Promise(r => setTimeout(r, 600));
    sim.throw('D16', { x: -0.785, y: -0.57 });
    await waitDarts(page, 6);
    db = await readDb(page);
    assert.deepEqual(db.current.darts[5].multiplier + 'x' + db.current.darts[5].segment, '2x16');
    assert.deepEqual(db.current.darts[5].pos, [-0.785, 0.57]);
    assert.equal((await snapshot(page)).total, '71', '19 + 20 + 32 : la caméra et le pavé comptent ensemble');
    await validate(page);
    await waitKey(page, 'hold');

    // --- Touche AUTO éteinte : plus d'interrogation utile ; la touche VOIX revient avec son réglage.
    await page.click('[data-act="cam-toggle"]');
    await waitKey(page, 'off');
    await page.evaluate(() => { location.hash = '#/reglages'; });
    await page.waitForSelector('[data-act="voice-input"]');
    await page.click('[data-act="voice-input"][data-arg="1"]');
    await page.evaluate(() => { location.hash = '#/jeu'; });
    await page.waitForSelector('.pad-k');
    assert.ok(await page.$('.pad-k [data-act="voice-mic"]'), 'VOIX revient avec le réglage');
    assert.ok(await page.$('.pad-k .krow.with-2'), 'deux touches : les mots SIMPLE / DOUBLE / TRIPLE s\'effacent');

    // --- Fiabilité à l'écran des Réglages.
    await page.evaluate(() => { location.hash = '#/reglages/comptage-auto'; });
    await page.waitForSelector('#camhost');
    const txt = await page.textContent('.cam-screen');
    assert.match(txt, /FIABILITÉ · \d+ FLÉCHETTES? VUES?/i);
    assert.match(txt, /Justes sans correction\s*\d+ %/);
  } finally { await browser.close(); await sim.close(); await srv.close(); }
});

test('comptage auto : sans hôte réglé, pas de touche AUTO', { skip, timeout: 60e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 410, height: 914 }, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await openApp(page, srv.url);
    await createPlayer(page, 'Ana');
    await newGame(page, ['Ana']);
    assert.equal(await page.$('[data-act="cam-toggle"]'), null);
    assert.equal(await page.$('[data-act="voice-mic"]'), null);
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------------------------------------------------- corrections de relecture

/** Appli + faux boîtier + une partie X01 (Ana, Bob) avec la touche AUTO allumée (ou non). */
async function scene(browser, srv, sim, { on = true, start = 501, legs = 1, before = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 410, height: 914 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await openApp(page, srv.url);
  await createPlayer(page, 'Ana');
  await createPlayer(page, 'Bob');
  await page.evaluate(() => { location.hash = '#/reglages/comptage-auto'; });
  await page.waitForSelector('#camhost');
  await page.fill('#camhost', `127.0.0.1:${sim.port}`);
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await pause(1000); // le champ hôte relance l'interrogation après 700 ms : on laisse passer
  await newGame(page, ['Ana', 'Bob'], { startScore: start, legsToWin: legs });
  if (before) await before();
  if (on) { await page.click('[data-act="cam-toggle"]'); }
  return page;
}
const pause = ms => new Promise(r => setTimeout(r, ms));
const gameDarts = async page => { await settle(page); return (await readDb(page)).current.darts.map(d => `${d.multiplier}x${d.segment}`); };

test('comptage auto C1 : une fléchette tapée au pavé puis vue par les caméras n\'est comptée qu\'une fois', { skip, timeout: 60e3 }, async () => {
  const srv = await serve(); const sim = await startAutodartsSim(); const browser = await pw.chromium.launch();
  try {
    const page = await scene(browser, srv, sim);
    await waitKey(page, 'on');
    await throwDarts(page, 'T20');           // tapée, AUTO allumée
    await waitDarts(page, 1);
    sim.throw('T20', { x: 0.03, y: 0.6 });   // la caméra la voit aussi (rang 0, Strela en compte déjà 1)
    await pause(900);
    assert.deepEqual(await gameDarts(page), ['3x20'], 'pas de doublon');
    sim.throw('S5', { x: -0.1, y: 0.3 });    // rang 1 = Strela en compte 1 : comptée
    await waitDarts(page, 2);
    assert.deepEqual(await gameDarts(page), ['3x20', '1x5']);
  } finally { await browser.close(); await sim.close(); await srv.close(); }
});

test('comptage auto C2 : allumer AUTO avec des fléchettes déjà plantées ne les injecte pas', { skip, timeout: 60e3 }, async () => {
  const srv = await serve(); const sim = await startAutodartsSim(); const browser = await pw.chromium.launch();
  try {
    sim.throw('T20', { x: 0.03, y: 0.6 }); sim.throw('S5', { x: -0.1, y: 0.3 });
    const page = await scene(browser, srv, sim);
    await waitKey(page, 'hold');
    await pause(900);
    assert.deepEqual(await gameDarts(page), [], 'rien injecté');
    sim.takeout();
    await waitKey(page, 'on');
    sim.throw('S1', { x: 0.1, y: 0.3 });
    await waitDarts(page, 1);
  } finally { await browser.close(); await sim.close(); await srv.close(); }
});

test('comptage auto B2 : fin de manche aux caméras, retrait pendant l\'écran de manche, manche suivante comptée', { skip, timeout: 90e3 }, async () => {
  const srv = await serve(); const sim = await startAutodartsSim(); const browser = await pw.chromium.launch();
  try {
    const page = await scene(browser, srv, sim, { start: 101, legs: 2 });
    await waitKey(page, 'on');
    sim.throw('T20', { x: 0.03, y: 0.6 }); await waitDarts(page, 1);   // 41
    sim.throw('S1', { x: 0.1, y: 0.3 });  await waitDarts(page, 2);    // 40
    sim.throw('D20', { x: 0, y: 0.9 });   await waitDarts(page, 3);    // manche à Ana
    await until(async () => (await snapshot(page)).hash === '#/manche', 'écran de fin de manche');
    sim.takeout();                                                      // retrait pendant l'écran de manche
    await pause(600);
    await ack(page);
    await page.click('[data-act="next-leg"]');
    await page.waitForSelector('.game .pad-k');
    await waitKey(page, 'on');
    sim.throw('T20', { x: 0.03, y: 0.6 });
    await until(async () => (await gameDarts(page)).length === 4, 'T20 de la manche 2 comptée');
    assert.equal((await gameDarts(page))[3], '3x20');
    const log = await page.evaluate(() => window.__strelaSettings().autoscoreLog);
    assert.ok(log.filter(e => e.kind === 'ok').length >= 3, 'fléchettes caméra de la manche gardées au journal');
  } finally { await browser.close(); await sim.close(); await srv.close(); }
});

test('comptage auto : révision d\'Autodarts appliquée à la dernière fléchette caméra seulement ; fléchette vue pendant la pause rejouée', { skip, timeout: 90e3 }, async () => {
  const srv = await serve(); const sim = await startAutodartsSim(); const browser = await pw.chromium.launch();
  try {
    const page = await scene(browser, srv, sim);
    await waitKey(page, 'on');
    sim.throw('T20', { x: 0.03, y: 0.6 });
    await waitDarts(page, 1);
    sim.revise(0, 'S20', { x: 0.03, y: 0.3 });                           // dernière de la volée : appliquée
    await until(async () => (await gameDarts(page))[0] === '1x20', 'révision appliquée');
    assert.equal((await gameDarts(page)).length, 1);
    sim.throw('S5', { x: -0.1, y: 0.3 });
    await waitDarts(page, 2);
    sim.revise(0, 'T20', { x: 0.03, y: 0.6 });                           // plus la dernière : ignorée
    await pause(900);
    assert.deepEqual(await gameDarts(page), ['1x20', '1x5']);
    // pause : la fléchette vue n'est ni perdue ni jouée tout de suite.
    await page.click('[data-act="pause"]');
    sim.throw('S1', { x: 0.1, y: 0.3 });
    await pause(900);
    assert.equal((await gameDarts(page)).length, 2, 'rien pendant la pause');
    await page.click('[data-act="resume"]');
    await waitDarts(page, 3);
    assert.equal((await gameDarts(page))[2], '1x1');
  } finally { await browser.close(); await sim.close(); await srv.close(); }
});

test('comptage auto : hostUrl accepte l\'IPv6 entre crochets ; VOIX se rallume même si voiceInput avait été coupé', { skip, timeout: 60e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 410, height: 914 }, reducedMotion: 'reduce' });
    await ctx.addInitScript(() => { window.webkitSpeechRecognition = class { start() {} stop() {} abort() {} }; });
    const page = await ctx.newPage();
    await openApp(page, srv.url);
    const urls = await page.evaluate(async () => {
      const { hostUrl } = await import('/src/ui/autoscore.js');
      return ['[fe80::1]:3181', '[fe80::1]', 'fe80::1', '192.168.1.5', 'boitier:3190'].map(hostUrl);
    });
    assert.deepEqual(urls, ['http://[fe80::1]:3181', 'http://[fe80::1]:3180', 'http://[fe80::1]:3180', 'http://192.168.1.5:3180', 'http://boitier:3190']);
    // voiceInput coupé par une ancienne version : le réglage Touche VOIX le remet.
    await page.evaluate(async () => { const { saveSetting } = await import('/src/ui/store.js'); saveSetting('voiceInput', false); });
    await page.evaluate(() => { location.hash = '#/reglages'; });
    await page.waitForSelector('[data-act="voice-input"]');
    await page.click('[data-act="voice-input"][data-arg="1"]');
    await settle(page);
    const s = await page.evaluate(() => window.__strelaSettings());
    assert.equal(s.voiceKey, true);
    assert.equal(s.voiceInput, true);
  } finally { await browser.close(); await srv.close(); }
});
