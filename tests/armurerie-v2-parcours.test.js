// Armurerie v2 (AR2) dans la vraie appli (Playwright, sauté s'il est absent) : fiche d'un jeu de départ avec ses cotes,
// changement de forme et de grip du fût (journal), mesure tapée, tige et empennage en monobloc, rechargement, anciens
// champs plats gardés (double écriture), aucune séance perdue. Spécification : docs/armurerie-v2.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, reload, readDb, settle } from '../tools/lib/app.mjs';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';

test('armurerie v2 : fiche, fût, mesure tapée, monobloc, rechargement, anciens champs, séances intactes', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    const go = async h => { await page.evaluate(x => { location.hash = x; }, h); };
    const before = await readDb(page);
    const sessions = before.trainings.length;

    // Liste : le jeu de départ est au râtelier, en carte ; un seul onglet : pas de barre d'onglets.
    await go('#/armurerie');
    await page.waitForSelector('.arsenal');
    assert.equal(await page.locator('.rack .rk').count(), 2);
    assert.equal(await page.locator('.dscard').count(), 2);
    assert.equal(await page.locator('.dstabs').count(), 0);

    // Fiche : cotes, quatre pièces, journal, mesures.
    await go('#/armurerie/ds-torpedo-22');
    await page.waitForSelector('.dsfiche');
    assert.match(await page.locator('.dsfiche svg text.b').first().textContent(), /MM/);
    assert.equal(await page.locator('.dsfiche a.pc').count(), 4);
    assert.equal(await page.locator('.dsfiche a.prow').count(), 4);
    assert.match(await page.innerText('.dsfiche'), /POIDS MONTÉ/);

    // Fût : forme bombée, grip fraisé au milieu, poids tapé (23,5 g), VALIDER → une ligne de journal par changement.
    await page.click('a.prow[href$="/fut"]');
    await page.waitForSelector('.dspiece');
    await page.click('[data-act="ds-set"][data-arg="barrel.shape|bombe"]');
    await page.click('[data-act="ds-zone"][data-arg="milieu"]');
    await page.click('[data-act="ds-grip"][data-arg="fraise"]');
    await page.click('[data-act="ds-edit"][data-arg="barrel.weight"]');
    await page.fill('#dsedit', '23,5');
    await page.click('[data-act="ds-valid"]');
    await page.waitForSelector('.dsfiche');
    await settle(page);
    const jr = await page.innerText('.dsfiche .journal');
    assert.match(jr, /Fût forme/);
    assert.match(jr, /Grip du fût/);
    assert.match(jr, /Fût poids/);

    // Tige : MONOBLOC → écran « Tige et empennage », la fiche n'a plus que trois pièces, l'empennage redirige vers la tige.
    await page.click('a.prow[href$="/tige"]');
    await page.waitForSelector('.dspiece');
    await page.click('[data-act="ds-set"][data-arg="shaft.system|monobloc"]');
    assert.match(await page.innerText('.top h1'), /TIGE ET EMPENNAGE/i);
    await page.click('[data-act="ds-valid"]');
    await page.waitForSelector('.dsfiche');
    await settle(page);
    assert.equal(await page.locator('.dsfiche a.prow').count(), 3);
    assert.match(await page.innerText('.dsfiche'), /TIGE ET EMPENNAGE/);
    await go('#/armurerie/ds-torpedo-22/empennage');
    await page.waitForSelector('.dspiece');
    assert.match(page.url(), /\/tige$/);

    // Rechargement : tout est gardé.
    await reload(page);
    await go('#/armurerie/ds-torpedo-22');
    await page.waitForSelector('.dsfiche');
    assert.equal(await page.locator('.dsfiche a.prow').count(), 3);
    assert.match(await page.innerText('.dsfiche .journal'), /Grip du fût/);

    // Base : pièces v2 et anciens champs plats recalculés (un ancien lecteur lit toujours le jeu).
    const db = await readDb(page);
    const s = db.dartSets.find(x => x.id === 'ds-torpedo-22');
    assert.equal(s.v, 2);
    assert.equal(s.parts.barrel.shape, 'bombe');
    assert.equal(s.parts.barrel.grip.milieu, 'fraise');
    assert.equal(s.parts.barrel.weight, 23.5);
    assert.equal(s.parts.shaft.system, 'monobloc');
    assert.equal(s.name, '22 g torpedo');
    assert.equal(s.shape, 'bombe');
    assert.equal(s.grip, 'rainures');
    assert.equal(s.barrelWeight, 23.5);
    assert.equal(s.point, 'acier');
    assert.ok(s.log.length >= 3, 'une ligne par changement');
    assert.equal(db.trainings.length, sessions, 'aucune séance perdue');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await srv.close();
  }
});
