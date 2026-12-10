// 0.34.0 : une partie de Killer dans la vraie appli (Playwright, sauté s'il est absent) — lancée depuis « Nouvelle
// partie » (2 joueurs au moins), tirage des numéros (relances), jeu, rechargement en plein jeu = reprise, ANNULER,
// élimination, fin de partie, rangée dans l'historique et la base ; jamais mêlée aux parties X01 / Cricket.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, reload, readDb, settle, createPlayer } from '../tools/lib/app.mjs';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';

/** Notation « 5 T20 D3 B 0 » → touches du pavé du Killer / de la cible (multiplicateur armé, puis la touche). */
const hit = async (page, notation) => {
  for (const t of notation.trim().split(/\s+/)) {
    const m = /^([DT]?)(\d+|B|R)$/.exec(t);
    if (m[1]) await page.click(`[data-act="pt-mult"][data-arg="${m[1] === 'T' ? 3 : 2}"]`);
    await page.click(`[data-act="pt-hit"][data-arg="${m[2] === 'R' ? 0 : m[2]}"]`);
  }
};

test('Killer de bout en bout : tirage, jeu, reprise, élimination, fin, historique', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    for (const [n, c] of [['Alpha', 0], ['Bravo', 3], ['Charlie', 6]]) await createPlayer(page, n, { color: c });
    await page.evaluate(() => { location.hash = '#/nouvelle'; });
    await page.waitForSelector('[data-act="launch"]');
    while (await page.locator('.order [data-act="remove"]').count()) await page.click('.order [data-act="remove"] >> nth=0');
    assert.equal(await page.locator('.seg.two [data-act="game"]').count(), 4, 'quatre jeux');
    await page.click('[data-act="game"][data-arg="killer"]');
    assert.match(await page.textContent('.rules, ol.rules'), /Chacun tire son numéro/);
    await page.click('.pool button[data-act="add"]:has(.nm:text-is("Alpha"))');
    assert.equal(await page.locator('[data-act="launch"]').isDisabled(), true, 'un seul joueur : LANCER désactivé');
    assert.match(await page.textContent('[data-act="launch"]'), /2 JOUEURS AU MOINS/);
    for (const n of ['Bravo', 'Charlie']) await page.click(`.pool button[data-act="add"]:has(.nm:text-is("${n}"))`);
    await page.click('[data-act="shuffle"][data-arg="non"]');
    assert.match(await page.textContent('[data-act="launch"]'), /KILLER · 3 JOUEURS/);
    await page.click('[data-act="launch"]');
    await page.waitForSelector('.ptdraw');

    // Tirage : Alpha 5 ; Bravo tente 5 (pris), le bull, hors cible, puis 12 ; Charlie 20.
    await hit(page, '5');
    await hit(page, '5');
    assert.match(await page.textContent('.ptmsg'), /5 EST DÉJÀ À ALPHA : RELANCE/);
    await hit(page, 'B');
    assert.match(await page.textContent('.ptmsg'), /BULL : RELANCE/);
    await hit(page, 'R');
    assert.match(await page.textContent('.ptmsg'), /HORS CIBLE : RELANCE/);
    await hit(page, '12');
    await reload(page);
    assert.equal(await page.evaluate(() => location.hash), '#/killer', 'reprise au tirage');
    await page.waitForSelector('.ptdraw');
    await hit(page, '20');
    await page.waitForSelector('.ptplay');

    // Jeu : Alpha 5 5 5 (3 vies, killer) ; ANNULER puis on rejoue la dernière.
    await hit(page, '5 5');
    await page.click('[data-act="pt-undo"]');
    await hit(page, '5');
    await reload(page);
    await page.waitForSelector('.ptplay');
    assert.equal(await page.locator('.ptrow').count(), 3);
    assert.match(await page.textContent('.ptrow.on'), /ALPHA/i, 'volée de 2 fléchettes reprise telle quelle');
    await hit(page, '5');
    assert.match(await page.textContent('.ptrow.on'), /BRAVO/i, 'la main passe toute seule après 3 fléchettes');
    assert.match(await page.textContent('.ptrow >> nth=0'), /KILLER/);
    // Bravo (pas killer) vise le 5 d'Alpha en triple : il perd 3 vies, s'élimine ; sa volée s'arrête.
    await hit(page, 'T5');
    assert.match(await page.textContent('.ptinfo'), /TU T'ÉLIMINES|ÉLIMIN/);
    assert.equal(await page.locator('.ptrow.out').count(), 1);
    assert.match(await page.textContent('.ptrow.on'), /CHARLIE/i);
    assert.equal(await page.locator('[data-act="pt-hit"][disabled]').count(), 1, 'numéro de l\'éliminé grisé');
    // Charlie : 20 20 20 (killer) ; Alpha (killer) : triple 20 puis double 20 → Charlie éliminé, Alpha gagne.
    await hit(page, '20 20 20');
    await hit(page, 'T20 D20');
    await page.waitForSelector('.result-head');
    assert.equal(await page.evaluate(() => location.hash), '#/killer/fin');
    assert.match(await page.textContent('.result-head'), /Alpha/i);
    assert.equal(await page.locator('.ptrank li').count(), 3);
    await page.click('[data-act="pt-home"]');
    await settle(page);

    const db = await readDb(page);
    const g = db.games.find(x => x.config.game === 'killer');
    assert.ok(g && !g.abandoned && db.current === null, 'partie rangée, terminée');
    assert.equal(g.config.players.length, 3);
    const mem = await page.evaluate(() => ({ pt: window.__strelaPt(), g: window.__strelaGames() }));
    assert.equal(mem.pt.games.length, 1);
    assert.equal(mem.g.games.length, 0, 'jamais dans les parties X01 / Cricket');

    await page.evaluate(() => { location.hash = '#/historique'; });
    await page.click('[data-act="h2-all"][data-arg="1"]');
    await page.waitForSelector('a.hrow[href^="#/partie-jeu/"]');
    assert.match(await page.textContent('a.hrow[href^="#/partie-jeu/"]'), /KILLER/);
    await page.click('a.hrow[href^="#/partie-jeu/"]');
    await page.waitForSelector('.ptrank');
    assert.equal(await page.locator('.ptrank li').count(), 3);
    assert.match(await page.textContent('.result-head'), /VAINQUEUR/);
    // Suppression depuis le détail.
    await page.click('[data-act="ptd-del"]');
    await page.click('[data-act="ptd-del-yes"]');
    await settle(page);
    assert.equal((await readDb(page)).games.filter(x => x.config.game === 'killer').length, 0);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await srv.close();
  }
});
