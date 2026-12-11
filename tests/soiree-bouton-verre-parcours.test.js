// 0.35.0 : le bouton verre (verre + total de la soirée) dans la barre de chaque jeu ouvre l'écran Verres ; le Retour ramène à
// la partie, le total est à jour ; rien hors soirée. Écran Verres : rangées − / compte / +1, derniers verres, AJOUTER UN JOUEUR.
// Playwright, sauté s'il est absent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, settle, createPlayer, readDb } from '../tools/lib/app.mjs';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';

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
const glass = page => page.locator('a.sv[href="#/soiree"]');

test('bouton verre : Cricket, X01, Killer et exercice ; ouvre l\'écran Verres, +1, Retour au jeu, total à jour', { skip, timeout: 180e3 }, async () => {
  const srv = await serve();
  const { browser, page, errors, ids: [a, b, c] } = await boot(srv, ['Moi', 'Ami', 'Tiers']);
  try {
    // Hors soirée : aucun bouton.
    await page.evaluate(async ([a, b]) => { const s = await import('/src/ui/store.js'); s.startCricket({ players: [a, b], ckMode: 'points', legsToWin: 1, shuffle: false }); location.hash = '#/cricket'; }, [a, b]);
    await page.waitForSelector('.ckhead');
    assert.equal(await glass(page).count(), 0, 'pas de bouton verre hors soirée');
    // En soirée : Cricket.
    await page.evaluate(async ([a, b]) => {
      const s = await import('/src/ui/store.js');
      s.archiveCk && s.archiveCk(true);
      s.startSoiree([a, b]);
      s.soireeAddDrink(a, Date.now() - 5000);
      s.startCricket({ players: [a, b], ckMode: 'points', legsToWin: 1, shuffle: false });
      location.hash = '#/jeu'; location.hash = '#/cricket';
    }, [a, b]);
    await page.waitForSelector('.ckhead a.sv, .cbhead a.sv');
    assert.equal((await glass(page).textContent()).trim(), '1', 'total de la soirée : 1');
    await glass(page).click();
    await page.waitForSelector('.vrows');
    assert.equal(await page.locator('.vrows li').count(), 2, 'une rangée par joueur de la soirée');
    await page.click(`[data-act="soiree-plus"][data-arg="${b}"]`);
    await page.waitForFunction(() => document.querySelector('.soiree-head').textContent.replace(/\s+/g, ' ').includes('2 verres'));
    // Retour : à la partie de Cricket, total à jour.
    await page.click('header.top a.back');
    await page.waitForSelector('.ckhead a.sv, .cbhead a.sv');
    assert.equal(new URL(page.url()).hash, '#/cricket');
    assert.equal((await glass(page).textContent()).trim(), '2');
    // Killer et exercice (même soirée).
    for (const [game, route] of [['killer', '#/killer'], ['cible', '#/cible']]) {
      await page.evaluate(async ([a, b, c, game]) => {
        const s = await import('/src/ui/store.js');
        if (s.store.ck) s.archiveCk(true);
        if (s.store.pt) s.archivePt(true);
        if (game === 'killer') s.startKiller({ players: [a, b, c], shuffle: false }); else s.startCible({ players: [a, b], exercise: 'serpent', shuffle: false });
        location.hash = `#/${game}`;
      }, [a, b, c, game]);
      await page.waitForSelector('.ckhead a.sv, .cbhead a.sv');
      assert.equal((await glass(page).textContent()).trim(), '2', `${game} : total de la soirée`);
      await glass(page).click();
      await page.waitForSelector('.vrows');
      await page.click('header.top a.back');
      await page.waitForSelector('.ckhead a.sv, .cbhead a.sv');
      assert.equal(new URL(page.url()).hash, route, `${game} : retour à la partie`);
    }
    // X01 : le bouton +1 de la bande du tour reste, et le bouton verre de la barre est là.
    await page.evaluate(async ([a, b]) => {
      const s = await import('/src/ui/store.js');
      if (s.store.pt) s.archivePt(true);
      s.startGame({ players: [a, b], startScore: 301, outMode: 'double', legsToWin: 1, shuffle: false });
      location.hash = '#/jeu';
    }, [a, b]);
    await page.waitForSelector('.gband a.sv');
    assert.equal(await page.locator('.round .glass').count(), 1, 'le bouton +1 de la bande du tour est gardé');
    assert.equal((await page.locator('.gband a.sv').textContent()).trim(), '2');
    await page.click('.gband a.sv');
    await page.waitForSelector('.vrows');
    await page.click(`[data-act="soiree-plus"][data-arg="${a}"]`);
    await page.click('header.top a.back');
    await page.waitForSelector('.gband');
    assert.equal(new URL(page.url()).hash, '#/jeu');
    assert.equal((await page.locator('.gband a.sv').textContent()).trim(), '3');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('écran Verres : bascule pinte, − retire le dernier, derniers verres, AJOUTER UN JOUEUR', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page, errors, ids: [a, b, c] } = await boot(srv, ['Moi', 'Ami', 'Tiers']);
  try {
    await page.evaluate(async ([a, b]) => { const s = await import('/src/ui/store.js'); s.startSoiree([a, b]); location.hash = '#/soiree'; }, [a, b]);
    await page.waitForSelector('.vrows');
    assert.equal((await page.locator('.vrows .num b').allTextContents()).join(','), '0,0');
    assert.equal(await page.locator(`.vrows [data-act="soiree-minus"]`).first().isDisabled(), true, '− désactivé sans verre');
    await page.click(`[data-act="soiree-plus"][data-arg="${a}"]`);
    await page.click('[data-act="drink-size"][data-arg="pinte"]');
    await page.click(`[data-act="soiree-plus"][data-arg="${a}"]`);
    assert.equal((await page.locator('.vrows .num b').first().textContent()).trim(), '3', 'un verre et une pinte = 3');
    assert.equal(await page.locator('.vlast li').count(), 2, 'deux derniers verres');
    await page.click(`[data-act="soiree-minus"][data-arg="${a}"]`);
    assert.equal((await page.locator('.vrows .num b').first().textContent()).trim(), '1', '− retire la pinte');
    assert.equal(await page.locator('.vlast li').count(), 1);
    // Ajouter un joueur existant.
    await page.click('[data-act="soiree-adding"]');
    await page.click(`[data-act="soiree-join"][data-arg="${c}"]`);
    assert.equal(await page.locator('.vrows li').count(), 3, 'le joueur rejoint la soirée');
    await settle(page);
    const db = await readDb(page);
    assert.equal(db.settings.soiree.players.length, 3);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
