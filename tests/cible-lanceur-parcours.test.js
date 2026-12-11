// 0.36.0 : écran des jeux de cible à plusieurs (Serpent à 3) : bandeau du lanceur, cible mise en valeur sur le secteur
// visé, progression dans l'ordre du tour à partir du lanceur ; la main passe au suivant après une volée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, createPlayer } from '../tools/lib/app.mjs';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';

const names = page => page.$$eval('.ptcible .ptrow .nm', els => els.map(e => e.textContent.trim()));

test('Serpent à trois : bandeau, secteur visé sur la cible, ordre du tour', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    for (const [n, c] of [['Alpha', 0], ['Bravo', 3], ['Charlie', 5]]) await createPlayer(page, n, { color: c });
    await page.evaluate(() => { location.hash = '#/nouvelle'; });
    await page.waitForSelector('[data-act="launch"]');
    while (await page.locator('.order [data-act="remove"]').count()) await page.click('.order [data-act="remove"] >> nth=0');
    await page.click('[data-act="game"][data-arg="cible"]');
    for (const n of ['Alpha', 'Bravo', 'Charlie']) await page.click(`.pool button[data-act="add"]:has(.nm:text-is("${n}"))`);
    await page.click('[data-act="shuffle"][data-arg="non"]');
    await page.click('[data-act="cible-ex"][data-arg="serpent"]');
    await page.click('[data-act="launch"]');
    await page.waitForSelector('.ptcible');

    assert.match(await page.textContent('.cbhead'), /À ALPHA/i, 'bandeau : le lanceur');
    assert.match(await page.textContent('.cbhead'), /FLÉCHETTE 1\/3/);
    assert.equal(await page.textContent('.cbboard .fnum'), '20', 'cible : secteur visé mis en valeur');
    assert.equal(await page.locator('.cbboard .foc-n').count(), 2, 'deux secteurs suivants en pointillés');
    assert.match(await page.textContent('.cbaim'), /PUIS 1 · 18/);
    assert.deepEqual(await names(page), ['Alpha', 'Bravo', 'Charlie']);
    assert.match(await page.textContent('.ptrow.on'), /ALPHA/i);

    // Alpha : 20, 1, 18 ; la main passe à Bravo, qui est maintenant en tête de la progression.
    for (const t of [20, 1, 18]) await page.click(`[data-act="pt-hit"][data-arg="${t}"]`);
    assert.match(await page.textContent('.cbhead'), /À BRAVO/i, 'bandeau : le joueur suivant');
    assert.deepEqual(await names(page), ['Bravo', 'Charlie', 'Alpha'], 'ordre du tour depuis le lanceur');
    assert.match(await page.textContent('.ptrow.on'), /BRAVO/i);
    assert.equal(await page.textContent('.cbboard .fnum'), '20', 'Bravo vise encore le 20');
    await page.click('[data-act="pt-hit"][data-arg="20"]');
    assert.match(await page.textContent('.cbhead'), /FLÉCHETTE 2\/3/);
    assert.equal(await page.textContent('.cbboard .fnum'), '1', 'Bravo vise maintenant le 1');
    assert.equal(await page.locator('.ptk.aim').count(), 1);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await srv.close();
  }
});

// Relecture 0.36.0 : pile 100 (visée libre), nombre de fléchettes du serpent, volées complètes, joueurs finis en fin de liste.
const start = async (page, exercise, names = ['Alpha', 'Bravo']) => {
  await page.evaluate(() => { location.hash = '#/nouvelle'; });
  await page.waitForSelector('[data-act="launch"]');
  while (await page.locator('.order [data-act="remove"]').count()) await page.click('.order [data-act="remove"] >> nth=0');
  await page.click('[data-act="game"][data-arg="cible"]');
  for (const n of names) await page.click(`.pool button[data-act="add"]:has(.nm:text-is("${n}"))`);
  await page.click('[data-act="shuffle"][data-arg="non"]');
  await page.click(`[data-act="cible-ex"][data-arg="${exercise}"]`);
  await page.click('[data-act="launch"]');
  await page.waitForSelector('.ptcible');
};

test('Jeux de cible : visée libre, fléchettes du serpent, volées complètes, joueurs finis', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    for (const [n, c] of [['Alpha', 0], ['Bravo', 3]]) await createPlayer(page, n, { color: c });

    // Pile 100 : visée libre, cible normale.
    await start(page, 'cent');
    assert.equal(await page.locator('.cbboard .fdim').count(), 0, 'cent : cible non estompée');
    assert.match(await page.textContent('.cbaim'), /LIBRE/);
    assert.doesNotMatch(await page.textContent('.cbaim'), /—/);
    assert.match(await page.textContent('.ptrow.on .pq'), /LIBRE/);
    assert.equal(await page.locator('.cbwho[role="status"]').count(), 1);
    assert.match(await page.getAttribute('.cbwho', 'aria-label'), /À Alpha, visée libre/);

    // Shanghai : une fléchette jouée ne remplit pas la barre (nouvelle page : une seule partie en cours).
    const page2 = await (await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })).newPage();
    await openApp(page2, srv.url);
    for (const [n, c] of [['Alpha', 0], ['Bravo', 3]]) await createPlayer(page2, n, { color: c });
    await start(page2, 'shanghai');
    await page2.click('[data-act="pt-hit"][data-arg="1"]');
    assert.equal(await page2.locator('.ptrow.on .cbtrack i.on').count(), 0, 'shanghai : volée entamée non comptée');
    await page2.click('[data-act="pt-hit"][data-arg="1"]');
    await page2.click('[data-act="pt-hit"][data-arg="1"]');
    assert.equal(await page2.locator('.ptrow .cbtrack i.on').count(), 1, 'une volée complète = une case');

    // Serpent : « 3 FL. » sur la ligne d'Alpha après trois fléchettes.
    const page3 = await (await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })).newPage();
    await openApp(page3, srv.url);
    for (const [n, c] of [['Alpha', 0], ['Bravo', 3]]) await createPlayer(page3, n, { color: c });
    await start(page3, 'serpent');
    for (const t of [20, 1, 18]) await page3.click(`[data-act="pt-hit"][data-arg="${t}"]`);
    const alpha = await page3.$$eval('.ptrow', rs => rs.map(r => r.textContent.replace(/\s+/g, ' ')).find(t => /ALPHA/i.test(t)));
    assert.match(alpha, /3 FL\./);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await srv.close();
  }
});
