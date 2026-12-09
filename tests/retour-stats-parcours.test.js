// 0.30.1 : le retour dans les Stats remonte d'un cran (demande de Guillaume, 09/12) : Stats › Parties → entrée des Stats,
// Exercices → Stats › Entraînement → entrée des Stats → accueil. Ouvertes depuis un autre écran (classement…), les Stats y reviennent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, createPlayer, settle, readDb } from '../tools/lib/app.mjs';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';

test('retour depuis les Stats : on remonte d\'un cran, jamais d\'un coup à l\'accueil', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })).newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    await createPlayer(page, 'Alpha');
    await settle(page);
    const alpha = (await readDb(page)).players.find(p => p.name === 'Alpha').id;
    await page.evaluate(async id => { const s = await import('/src/ui/store.js'); s.saveSetting('profile', id); s.saveSetting('modes', { soiree: true, train: true }); }, alpha);
    const hash = () => page.evaluate(() => location.hash);
    // Écran affiché pour chaque adresse (l'adresse change avant le dessin : on attend l'écran lui-même).
    const SEL = { '#/': '.home2, .home', '#/stats': '.sx-entries', '#/stats/parties': '.spx:not(.sxe), .screen .empty', '#/stats/entrainement': '[data-space="entrainement"]',
      '#/stats/entrainement/exercices': '[data-space="exercices"]', '#/stats/entrainement/parties': '[data-space="parties-solo"]' };
    const at = async h => { await page.waitForFunction(x => location.hash === x || (x === '#/' && location.hash === ''), h); if (SEL[h]) await page.waitForSelector(SEL[h]); };
    const to = async h => { await page.evaluate(x => { location.hash = x; }, h); await at(h); };
    // Lien Retour de la barre du haut (même adresse que le retour d'Android).
    const up = () => page.getAttribute('header.top a.back', 'href');
    const back = async expected => {
      const href = await up();
      assert.equal(href, expected, `retour depuis ${await hash()}`);
      await page.click('header.top a.back');
      await at(expected);
    };

    // Accueil → Stats → Parties → retour : l'entrée des Stats, puis l'accueil.
    await to('#/');
    await to('#/stats');
    await page.click('[data-entry="soiree"]');
    await at('#/stats/parties');
    await back('#/stats');
    await back('#/');

    // Accueil (espace Entraînement : lien direct vers Stats › Entraînement) → Exercices → retour en trois crans.
    await to('#/');
    await to('#/stats/entrainement');
    await page.click('a[href="#/stats/entrainement/exercices"]');
    await at('#/stats/entrainement/exercices');
    await back('#/stats/entrainement');
    await page.click('a[href="#/stats/entrainement/parties"]');
    await at('#/stats/entrainement/parties');
    await back('#/stats/entrainement');
    await back('#/stats');
    await back('#/');

    // Retour d'Android (window.strelaBack) : même chemin.
    await to('#/');
    await to('#/stats');
    await to('#/stats/parties');
    assert.equal(await page.evaluate(() => window.strelaBack()), true);
    await at('#/stats');

    // Ouvertes depuis le classement (lien vers un joueur) : Stats › Parties y revient, puis l'entrée y revient aussi.
    await to('#/');
    await to('#/classement'); await page.waitForSelector('.ranking2, .empty');
    await page.evaluate(x => { location.hash = x; }, `#/stats/parties/${encodeURIComponent(alpha)}`);
    await at('#/stats/parties');
    assert.match(await up(), /^#\/classement/);
    // Remonté à l'entrée puis redescendu dans Parties : le retour reprend le chemin des Stats.
    await to('#/stats');
    assert.match(await up(), /^#\/classement/, 'l\'entrée revient d\'où les Stats ont été ouvertes');
    await to('#/stats/parties');
    assert.equal(await up(), '#/stats');

    // Défilement : chaque page des Stats compte comme un écran (avancer repart du haut, remonter reprend où on était).
    await to('#/');
    await to('#/stats/entrainement');
    await page.evaluate(() => { document.body.style.minHeight = '5000px'; window.scrollTo(0, 300); });
    await page.evaluate(() => document.querySelector('a[href="#/stats/entrainement/exercices"]').click()); // sans défiler jusqu'au lien
    await at('#/stats/entrainement/exercices');
    assert.equal(await page.evaluate(() => Math.round(window.scrollY)), 0, 'une nouvelle page des Stats s\'ouvre en haut');
    await page.evaluate(() => window.scrollTo(0, 900));
    assert.equal(await up(), '#/stats/entrainement');
    await page.evaluate(() => document.querySelector('header.top a.back').click());
    await at('#/stats/entrainement');
    assert.equal(await page.evaluate(() => Math.round(window.scrollY)), 300, 'en remontant, on retrouve l\'endroit laissé');
    await page.evaluate(() => { document.body.style.minHeight = ''; });

    // Un seul mode allumé : le menu des Stats n'est plus sauté (0.33.0 : il a toujours Comparer).
    await page.evaluate(async () => { (await import('/src/ui/store.js')).saveSetting('modes', { soiree: false, train: true }); });
    await to('#/');
    await to('#/stats/entrainement');
    assert.equal(await up(), '#/stats');
    await to('#/stats');
    assert.equal(await up(), '#/');
    await page.evaluate(async () => { (await import('/src/ui/store.js')).saveSetting('modes', { soiree: true, train: true }); });
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
