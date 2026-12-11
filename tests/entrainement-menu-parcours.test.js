// Menu Entraînement en tuiles dans la vraie appli (Playwright, sauté s'il est absent) : 25 tuiles dans l'ordre, plus
// d'onglets de mode, tuile d'exercice = séance lancée, tuile X01 = feuille de réglages puis JOUER, fermeture par ✕ et
// par le retour, feuille du jeu de fléchettes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, readDb, settle, createPlayer } from '../tools/lib/app.mjs';
import { LEVEL_EXERCISES, FUN_KEYS } from '../src/engine/training.js';

// Ordre voulu (docs/menu-entrainement.md) ; training.js touche au DOM, HUB_KEYS n'est pas importable ici.
const expectedHubKeys = () => [...new Set(['x01', 'cricket', 'libre', ...LEVEL_EXERCISES.debutant, ...LEVEL_EXERCISES.intermediaire, ...FUN_KEYS])];

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';

test('menu Entraînement : tuiles, feuilles X01 et jeu de fléchettes', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    await createPlayer(page, 'Alpha', { color: 0 });
    await page.evaluate(() => { location.hash = '#/entrainement'; });
    await page.waitForSelector('.trhub');

    // 25 tuiles dans l'ordre, plus d'onglets de mode, explication sous le nom.
    const keys = await page.$$eval('.trtile', els => els.map(e => e.dataset.key));
    assert.deepEqual(keys, expectedHubKeys());
    assert.equal(keys.length, 25);
    assert.equal(await page.locator('[data-act="tr-mode"], .trmode').count(), 0);
    assert.equal(await page.locator('.trtile svg.ico').count(), 25, 'une icône par tuile');
    const g = page.locator('.trtile[data-key="groupement"]');
    assert.match(await g.locator('.trx').innerText(), /9 fléchettes sur le 20/);
    const yName = (await g.locator('.trt b').boundingBox()).y, yTxt = (await g.locator('.trx').boundingBox()).y;
    assert.ok(yTxt > yName, 'explication sous le nom');
    assert.match(await page.innerText('.tr-propose b'), /groupement/i);

    // Une tuile d'exercice lance la séance.
    await g.click();
    await page.waitForSelector('.game.train');
    await page.evaluate(() => { location.hash = '#/entrainement'; });
    await page.waitForSelector('.trhub');

    // Tuile X01 : feuille, réglages, JOUER lance un 301 simple. (Une séance est en cours : on la supprime d'abord.)
    await page.click('.tr-resume');
    await page.click('[data-act="tr-pause"]');
    await page.click('[data-act="tr-delete"]');
    await page.click('[data-act="tr-delete-yes"]');
    await page.waitForSelector('.trhub');
    await page.click('[data-act="tr-sheet"][data-arg="x01"]');
    await page.waitForSelector('.trsheet');
    await page.click('[data-act="tr-sheet-close"]');
    assert.equal(await page.locator('.trsheet').count(), 0, 'fermée par ✕');
    await page.click('[data-act="tr-sheet"][data-arg="x01"]');
    assert.equal(await page.evaluate(() => window.strelaBack && window.strelaBack()), true);
    assert.equal(await page.locator('.trsheet').count(), 0, 'fermée par le retour');
    assert.match(page.url(), /#\/entrainement$/, 'le retour ne quitte pas l\'écran');
    await page.click('[data-act="tr-sheet"][data-arg="x01"]');
    await page.click('[data-act="tr-game"][data-arg="start|301"]');
    await page.click('[data-act="tr-game"][data-arg="out|single"]');
    await page.click('.trsheet [data-act="tr-start"][data-arg="x01"]');
    await page.waitForSelector('.game.trgame');
    assert.equal((await page.innerText('.taim .tg')).trim(), '301');
    await settle(page);
    const rec = (await readDb(page)).trainings.find(r => r.exercise === 'x01');
    assert.deepEqual(rec.game, { startScore: 301, outMode: 'single', legs: 1 });

    // Feuille du jeu de fléchettes : choisir un jeu change le jeu et ferme la feuille.
    await page.click('[data-act="tr-pause"]');
    await page.click('[data-act="tr-delete"]');
    await page.click('[data-act="tr-delete-yes"]');
    await page.waitForSelector('.trhub');
    await page.click('.trsetl');
    await page.waitForSelector('.trsheet [data-act="tr-set"]');
    await page.click('.trsheet [data-act="tr-set"][data-arg="ds-droit-22"]');
    assert.equal(await page.locator('.trsheet').count(), 0);
    await settle(page);
    assert.match(await page.innerText('.trsetl .t b'), /./);
    assert.notEqual((await page.innerText('.trsetl .t b')).trim(), 'Sans jeu noté');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await srv.close();
  }
});

/** Ouvre l'accueil de l'entraînement (rendu neuf). */
const hub = async page => { await page.evaluate(() => { location.hash = '#/'; }); await page.evaluate(() => { location.hash = '#/entrainement'; }); await page.waitForSelector('.trhub'); };

test('menu Entraînement : feuille remise à zéro en quittant l\'écran, confirmation d\'une séance en cours', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    await createPlayer(page, 'Alpha', { color: 0 });
    await hub(page);

    // La feuille ne survit pas à une sortie de l'écran (lien ARMURERIE de la feuille du jeu de fléchettes).
    await page.click('.trsetl');
    await page.waitForSelector('.trsheet');
    assert.equal(await page.locator('.trsheet[aria-modal="true"]').count(), 1);
    await page.click('.trsheet a[href="#/armurerie"]');
    await page.waitForSelector('.arsenal');
    await page.evaluate(() => { location.hash = '#/entrainement'; });
    await page.waitForSelector('.trhub');
    assert.equal(await page.locator('.trsheet').count(), 0, 'feuille fermée au retour');

    // Ouvrir une feuille n'écrit pas le réglage ; un ancien réglage Cricket mémorisé ne fausse pas la feuille X01.
    await page.evaluate(async () => { const { store } = await import('/src/ui/store.js'); store.trSetup = { mode: 'jeu', game: { kind: 'cricket' } }; });
    await hub(page);
    await page.click('[data-act="tr-sheet"][data-arg="x01"]');
    await page.waitForSelector('.trsheet');
    assert.match(await page.innerText('.trsheet header h1'), /X01/i);
    assert.equal(await page.locator('.trsheet [data-act="tr-game"][data-arg="start|501"]').count(), 1, 'réglages du X01 (départ)');
    await page.click('[data-act="tr-sheet-close"]');

    // Cricket : 3 manches depuis sa feuille.
    await page.click('[data-act="tr-sheet"][data-arg="cricket"]');
    assert.equal(await page.locator('.trsheet [data-act="tr-game"][data-arg="start|501"]').count(), 0, 'pas de départ au Cricket');
    await page.click('[data-act="tr-game"][data-arg="legs|3"]');
    await page.click('.trsheet [data-act="tr-start"][data-arg="cricket"]');
    await page.waitForSelector('.game.trgame');
    await page.click('[data-act="tr-key"][data-arg="20"]');
    if (await page.locator('[data-act="tr-zonepick"]').count()) await page.locator('[data-act="tr-zonepick"]').first().click();
    // une séance sans fléchette est oubliée à l'arrêt : on en lance une
    await settle(page);
    assert.equal((await readDb(page)).trainings.find(r => r.exercise === 'cricket').game.legs, 3);

    // Séance en cours : un appui sur une tuile demande confirmation ; ANNULER garde la séance.
    await hub(page);
    await page.click('.trtile[data-key="groupement"]');
    await page.waitForSelector('.trsheet [data-act="tr-start-yes"]');
    assert.match(await page.innerText('.trsheet .confirm'), /Cricket/);
    assert.match(await page.innerText('.trsheet .confirm'), /groupement/i);
    await page.click('[data-act="tr-start-no"]');
    assert.equal(await page.locator('.trsheet').count(), 0);
    await settle(page);
    let tr = (await readDb(page)).trainings;
    assert.equal(tr.length, 1);
    assert.ok(!tr[0].stopped && tr[0].exercise === 'cricket');
    // Le bouton proposé demande aussi confirmation ; ARRÊTER ET COMMENCER range l'ancienne et lance la nouvelle.
    await page.click('.tr-propose');
    await page.waitForSelector('[data-act="tr-start-yes"]');
    await page.click('[data-act="tr-start-yes"]');
    await page.waitForSelector('.game.train');
    await settle(page);
    tr = (await readDb(page)).trainings;
    assert.equal(tr.length, 2);
    assert.equal(tr.find(r => r.exercise === 'cricket').stopped, true);
    assert.ok(tr.find(r => r.exercise !== 'cricket'));

    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await srv.close();
  }
});

test('menu Entraînement : Libre jusqu\'à VISER', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    await createPlayer(page, 'Alpha', { color: 0 });
    await hub(page);
    await page.click('[data-act="tr-sheet"][data-arg="libre"]');
    await page.waitForSelector('.trsheet [data-act="tr-start"][data-arg="libre"]');
    await page.click('.trsheet [data-act="tr-start"][data-arg="libre"]');
    await page.waitForSelector('.game.train');
    await settle(page);
    const rec = (await readDb(page)).trainings.find(r => r.exercise === 'libre');
    assert.ok(rec && rec.blocks && rec.blocks.length === 1);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await srv.close();
  }
});
