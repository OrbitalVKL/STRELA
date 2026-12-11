// 0.34.0 : un jeu de cible à plusieurs (Serpent) dans la vraie appli (Playwright, sauté s'il est absent) — choisi dans
// « Nouvelle partie › Exercices », une volée chacun à tour de rôle, rechargement au milieu = reprise, course (le tour
// se termine quand le premier boucle), classement, rangée dans l'historique ; puis un Golf (score au trou).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, reload, readDb, settle, createPlayer } from '../tools/lib/app.mjs';
import { SECTORS } from '../src/engine/board.js';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';

const hit = async (page, notation) => {
  for (const t of notation.trim().split(/\s+/)) {
    const m = /^([DT]?)(\d+)$/.exec(t);
    if (m[1]) await page.click(`[data-act="pt-mult"][data-arg="${m[1] === 'T' ? 3 : 2}"]`);
    await page.click(`[data-act="pt-hit"][data-arg="${m[2]}"]`);
  }
};

const launch = async (page, names, exercise) => {
  await page.evaluate(() => { location.hash = '#/nouvelle'; });
  await page.waitForSelector('[data-act="launch"]');
  while (await page.locator('.order [data-act="remove"]').count()) await page.click('.order [data-act="remove"] >> nth=0');
  await page.click('[data-act="game"][data-arg="cible"]');
  assert.equal(await page.locator('.exlist button').count(), 9, 'neuf jeux de cible');
  for (const n of names) await page.click(`.pool button[data-act="add"]:has(.nm:text-is("${n}"))`);
  await page.click('[data-act="shuffle"][data-arg="non"]');
  await page.click(`[data-act="cible-ex"][data-arg="${exercise}"]`);
  await page.click('[data-act="launch"]');
  await page.waitForSelector('.ptcible');
};

test('Serpent à deux : tour par tour, reprise, course, classement, historique ; puis Golf', { skip, timeout: 180e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    for (const [n, c] of [['Alpha', 0], ['Bravo', 3]]) await createPlayer(page, n, { color: c });
    await launch(page, ['Alpha', 'Bravo'], 'serpent');
    assert.match(await page.textContent('.cbhead'), /SERPENT · TOUR 1/);
    assert.match(await page.textContent('.ptrow.on'), /ALPHA/i);

    // Alpha : 20, 1, 18 (trois secteurs d'une volée) ; Bravo : 20, 5, 1.
    await hit(page, '20 1 18');
    assert.match(await page.textContent('.ptrow.on'), /BRAVO/i);
    await hit(page, '20 5');
    await reload(page);
    assert.equal(await page.evaluate(() => location.hash), '#/cible', 'reprise');
    assert.match(await page.textContent('.ptrow.on'), /BRAVO/i);
    assert.equal(await page.locator('.ptk.aim').count(), 1, 'secteur visé encadré');
    await hit(page, '1');

    // Alpha boucle les 17 secteurs restants (6 volées de 3, la dernière de 2) ; Bravo joue à côté. Dès qu'Alpha a fini,
    // le tour se termine : Bravo joue encore une volée, puis la partie s'arrête.
    const rest = SECTORS.slice(3);
    const chunks = [];
    for (let i = 0; i < rest.length; i += 3) chunks.push(rest.slice(i, i + 3));
    for (let k = 0; k < chunks.length; k++) {
      await hit(page, chunks[k].join(' '));
      if (k < chunks.length - 1) await hit(page, '2 2 2');
    }
    await page.waitForSelector('.ptcible .ptrow.fin, .result-head');
    await hit(page, '2 2 2');
    await page.waitForSelector('.result-head');
    assert.equal(await page.evaluate(() => location.hash), '#/cible/fin');
    assert.match(await page.textContent('.result-head'), /Alpha/i);
    assert.match(await page.textContent('.ptrank'), /20/);
    await page.click('[data-act="pt-rematch"]');
    await page.waitForSelector('.ptcible');
    assert.match(await page.textContent('.ptrow.on'), /BRAVO/i, 'REVANCHE : Bravo commence');
    await page.click('[data-act="pt-pause"]');
    await page.click('[data-act="pt-abandon"]');
    await page.click('[data-act="pt-abandon-yes"]');
    await settle(page);
    // Sans fléchette, la revanche abandonnée n'est pas gardée ; la première partie, si.
    const db = await readDb(page);
    const games = db.games.filter(x => x.config.game === 'cible');
    assert.equal(games.length, 1);
    assert.equal(games[0].config.exercise, 'serpent');
    assert.equal(db.current, null);

    // Golf : un trou par volée.
    await launch(page, ['Alpha', 'Bravo'], 'golf');
    await hit(page, '1 D2 T3');
    assert.match(await page.textContent('.ptrow:has(.nm:text-is("Alpha"))'), /6\s*coups/i, 'Alpha : 3 + 2 + 1 = 6 coups');
    await page.click('[data-act="pt-pause"]');
    await page.click('[data-act="pt-delete"]');
    await page.click('[data-act="pt-delete-yes"]');
    await settle(page);
    const mem = await page.evaluate(() => ({ pt: window.__strelaPt(), g: window.__strelaGames() }));
    assert.equal(mem.pt.games.length, 1);
    assert.equal(mem.pt.current, null);
    assert.equal(mem.g.games.length, 0);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await srv.close();
  }
});
