// Entrée des Stats et socle d'interface (lot C1a) dans la vraie appli (Playwright, sauté s'il est absent) : accueil → Stats
// → cartes → retour ; feuille FILTRES (ouverture, fermeture, application) ; filtre mémorisé après rechargement ; bloc replié.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, reload, settle, createPlayer, newGame, throwDarts, validate, ack } from '../tools/lib/app.mjs';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';
const hash = page => page.evaluate(() => location.hash);
const idb = (page, store, fn) => page.evaluate(([s, f]) => new Promise(res => {
  const r = indexedDB.open('strela');
  r.onsuccess = () => { const q = r.result.transaction(s).objectStore(s).getAll(); q.onsuccess = () => { r.result.close(); res(new Function('rows', `return (${f})(rows)`)(q.result)); }; };
}), [store, fn.toString()]);

test('Stats : entrée, cartes, retour, filtres mémorisés, bloc replié', { skip, timeout: 180e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })).newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    await createPlayer(page, 'Patrick');
    await createPlayer(page, 'Gilles');
    await newGame(page, ['Patrick', 'Gilles'], { startScore: 301 });
    await throwDarts(page, 'T20 T20 D10'); await validate(page);
    await throwDarts(page, 'S1 S1 S1'); await validate(page);
    await throwDarts(page, 'T20 T19 S20'); await validate(page);
    await throwDarts(page, 'S1 S1 S1'); await validate(page);
    await throwDarts(page, 'D12');
    await page.waitForSelector('[data-act="undo-end"]');
    await ack(page);
    await page.click('[data-act="finish-home"]');
    await settle(page);

    // Accueil → Stats : l'entrée, deux cartes (cible ≥ 44 px, texte entier), dernier événement lu du moteur.
    await page.waitForSelector('.home2 .tile3');
    await page.click('.tile3[href="#/stats"]');
    await page.waitForSelector('.sx-entries .sx-entry.soiree');
    assert.equal(await hash(page), '#/stats');
    const parties = await page.innerText('.sx-entry.soiree');
    assert.match(parties, /PARTIES/i);
    assert.match(parties, /Aujourd'hui · 1\spartie de 301/);
    assert.match(parties, /1\svictoire pour toi/);
    assert.equal(await page.locator('.sx-entry.train').count(), 1);
    assert.match(await page.innerText('.sx-entry.train'), /Aucune séance/);
    for (const el of await page.$$('.sx-entry')) assert.ok((await el.boundingBox()).height >= 44);

    // Carte PARTIES → Stats › Parties (lot C1b), puis retour → l'entrée.
    await page.click('.sx-entry.soiree');
    await page.waitForSelector('.spx .spx-grid');
    assert.equal(await hash(page), '#/stats/parties');
    await page.click('header.top a.back');
    await page.waitForSelector('.sx-entries');
    assert.equal(await hash(page), '#/stats');
    // Carte ENTRAÎNEMENT → Stats › Entraînement (lot D1).
    await page.click('.sx-entry.train');
    await page.waitForSelector('.sxe[data-space="entrainement"]');
    assert.equal(await hash(page), '#/stats/entrainement');
    // Les anciens liens vers un joueur marchent toujours.
    const pid = await idb(page, 'players', rows => rows.find(p => p.name === 'Patrick').id);
    await page.evaluate(i => { location.hash = `#/stats/${i}`; }, pid);
    await page.waitForFunction(() => location.hash === '#/stats/parties'); // lot C1b

    // Banc d'essai : ligne d'état par défaut, RÉINITIALISER grisé, pas de marque rouge.
    await page.evaluate(() => { location.hash = '#/stats/essai'; });
    await page.waitForSelector('.sx-stat');
    assert.match(await page.innerText('.sx-sum'), /Période : tout · tous les départs/);
    assert.equal(await page.isDisabled('.sx-rst'), true);
    assert.equal(await page.locator('.sx-fbtn .sx-dot').count(), 0);
    for (const sel of ['.sx-rst', '.sx-fbtn', '.sx-psel']) assert.ok((await (await page.$(sel)).boundingBox()).height >= 44, sel);

    // Feuille FILTRES : s'ouvre, se ferme (✕), se rouvre, le retour d'Android la ferme d'abord.
    assert.equal(await page.locator('.sx-sheet').count(), 0);
    await page.click('.sx-fbtn');
    await page.waitForSelector('.sx-sheet[aria-label="Filtres"]');
    await page.click('.sx-sheet .sx-x');
    assert.equal(await page.locator('.sx-sheet').count(), 0);
    await page.click('.sx-fbtn');
    await page.waitForSelector('.sx-sheet');
    assert.equal(await page.evaluate(() => window.strelaBack()), true);
    assert.equal(await page.locator('.sx-sheet').count(), 0);
    assert.equal(await hash(page), '#/stats/essai');

    // Choisir 30 J et 301, mais fermer sans appliquer : rien ne change.
    await page.click('.sx-fbtn');
    await page.click('.sx-sheet [data-act="sf-period"][data-arg="30j"]');
    await page.click('.sx-sheet [data-act="sf-start"][data-arg="301"]');
    assert.equal(await page.getAttribute('.sx-sheet [data-act="sf-start"][data-arg="301"]', 'aria-pressed'), 'true');
    await page.click('.sx-sheet .sx-x');
    assert.match(await page.innerText('.sx-sum'), /Période : tout/);
    // Les appliquer.
    await page.click('.sx-fbtn');
    await page.click('.sx-sheet [data-act="sf-period"][data-arg="30j"]');
    await page.click('.sx-sheet [data-act="sf-start"][data-arg="301"]');
    assert.match(await page.innerText('[data-act="sf-apply"]'), /APPLIQUER \(2\)/);
    await page.click('[data-act="sf-apply"]');
    assert.equal(await page.locator('.sx-sheet').count(), 0);
    assert.match(await page.innerText('.sx-sum'), /Période : 30 jours · départ 301/);
    assert.equal(await page.locator('.sx-fbtn .sx-dot').count(), 1);
    assert.equal(await page.isDisabled('.sx-rst'), false);

    // Mémorisé après rechargement, aussi dans la base.
    await settle(page);
    await reload(page);
    await page.waitForSelector('.sx-stat');
    assert.match(await page.innerText('.sx-sum'), /Période : 30 jours · départ 301/);
    const saved = await idb(page, 'settings', rows => rows.find(r => r.statsFilters).statsFilters);
    assert.deepEqual(saved, { period: '30j', start: 301, source: 'toutes', exercise: 'tous', set: 'tous' });

    // Plage de dates, puis RÉINITIALISER de la ligne d'état.
    await page.click('.sx-fbtn');
    await page.click('.sx-sheet [data-act="sf-range"]');
    await page.waitForSelector('.sx-rng input');
    await page.fill('.sx-rng input[data-input="sf-from"]', '2026-11-01');
    await page.fill('.sx-rng input[data-input="sf-to"]', '2026-11-30');
    await page.click('[data-act="sf-apply"]');
    assert.match(await page.innerText('.sx-sum'), /Période : du 01\/11 au 30\/11/);
    await page.click('.sx-rst');
    assert.match(await page.innerText('.sx-sum'), /Période : tout · tous les départs/);
    assert.equal(await page.isDisabled('.sx-rst'), true);

    // Sélecteur de joueur : profil principal d'abord, un choix change l'avatar affiché.
    await page.click('.sx-psel');
    await page.waitForSelector('.sx-sheet[aria-label="Choisir le joueur"]');
    const rows = await page.$$eval('.sx-prow .sx-nm', a => a.map(x => x.textContent));
    assert.deepEqual(rows, ['Patrick', 'Gilles']);
    await page.click('.sx-prow:has-text("Gilles")');
    assert.equal(await page.locator('.sx-sheet').count(), 0);
    assert.match(await page.getAttribute('.sx-psel', 'aria-label'), /Gilles/);

    // Bloc replié : s'ouvre et se ferme sans redessiner l'écran (l'élément reste le même), état gardé.
    await page.evaluate(() => { document.querySelector('.sx-fold').dataset.mark = 'x'; });
    const body = '.sx-fold[data-fold="essai-score"] .fold-body';
    const head = '.sx-fold[data-fold="essai-score"] .fold';
    assert.equal(await page.isVisible(body), false);
    await page.click(head);
    assert.equal(await page.isVisible(body), true);
    assert.equal(await page.getAttribute(head, 'aria-expanded'), 'true');
    assert.equal(await page.getAttribute('.sx-fold[data-fold="essai-score"]', 'data-mark'), 'x');
    await page.click('.sx-fbtn'); await page.click('.sx-sheet .sx-x'); // un rendu complet
    assert.equal(await page.isVisible(body), true, 'état gardé');
    await page.click(head);
    assert.equal(await page.isVisible(body), false);

    assert.deepEqual(errors, []);
  } finally { await browser.close(); srv.close(); }
});
