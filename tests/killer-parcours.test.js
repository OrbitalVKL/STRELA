// 0.34.0 : une partie de Killer dans la vraie appli (Playwright, sauté s'il est absent) — lancée depuis « Nouvelle
// partie » (2 joueurs au moins), tirage des numéros (relances), jeu, rechargement en plein jeu = reprise, ANNULER,
// élimination, fin de partie, rangée dans l'historique et la base ; jamais mêlée aux parties X01 / Cricket.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, reload, readDb, settle, createPlayer } from '../tools/lib/app.mjs';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';

/** Tirage des numéros : notation « 5 B R 12 » → touches du pavé (le Killer n'a plus de pavé qu'au tirage). */
const hit = async (page, notation) => {
  for (const t of notation.trim().split(/\s+/)) await page.click(`[data-act="pt-hit"][data-arg="${t === 'R' ? 0 : t}"]`);
};
/** Écran à la craie (0.38.0) : un appui sur la ligne `rank` (son numéro). */
const tap = async (page, rank, times = 1) => { for (let i = 0; i < times; i++) await page.click(`[data-krow="${rank}"] .pn`); };
/** Attend que la partie en cours compte `n` fléchettes (l'appui en attente est enregistré 1 s après le dernier appui). */
const waitDarts = (page, n) => page.waitForFunction(k => { const p = window.__strelaPt().current; return p && p.darts === k; }, n, { timeout: 8000 });
const text = (page, sel) => page.textContent(sel).then(t => t.replace(/\s+/g, ' ').trim());
/** Attend que le texte de `sel` colle à `re` (avec animations, l'écran se met à jour à la fin de l'animation). */
const waitText = (page, sel, re) => page.waitForFunction(([q, src, fl]) => new RegExp(src, fl).test((document.querySelector(q) || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim()), [sel, re.source, re.flags], { timeout: 10000 });
/** Ferme l'alerte d'élimination (plein écran, se ferme à l'appui). */
const closeAlert = async page => { await page.waitForSelector('.kalert'); await page.click('.kalert'); await page.waitForSelector('.kalert', { state: 'detached' }); };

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

    // Écran à la craie : une ligne par joueur, le lanceur en tête, pas de pavé ni de ligne d'info.
    assert.equal(await page.locator('.kline').count(), 3);
    assert.equal(await page.locator('.ptk, .ptinfo, [data-act="pt-mult"]').count(), 0, 'plus de pavé dans le Killer');
    assert.match(await text(page, '.kline.cur'), /ALPHA/i);
    assert.match(await text(page, '.kline.cur'), /DONNE/, 'pas killer : le lanceur DONNE');
    assert.equal(await text(page, '.kfoot'), 'ANNULER SUIVANT');
    // Double = deux appuis rapprochés sur la ligne : l'appui est en attente (barre de temps, +2, ×2 au bandeau), pas encore enregistré.
    await tap(page, 0, 2);
    assert.equal(await text(page, '.kdt.aim'), '×2');
    assert.equal(await text(page, '[data-krow="0"] .kpend'), '+2');
    assert.equal(await page.locator('[data-krow="0"] .ktbar').count(), 1);
    assert.equal(await page.locator('[data-krow="0"] .kmkp').count(), 2, 'deux cœurs marqués');
    assert.equal((await page.evaluate(() => window.__strelaPt().current.darts)), 6, 'rien enregistré tant que le délai n\'est pas écoulé');
    await waitDarts(page, 7);
    assert.match(await text(page, '[data-krow="0"] .cnt'), /^2 ?VIES/);
    assert.match(await text(page, '.kdt.done'), /D5 ?\+2/);
    // Appui annulé avant la fin du délai : rien n'est enregistré.
    await tap(page, 0);
    await page.click('[data-act="pt-kundo"]');
    assert.equal(await page.locator('.ktbar').count(), 0);
    await page.waitForTimeout(1200);
    assert.equal((await page.evaluate(() => window.__strelaPt().current.darts)), 7);
    // SUIVANT : les fléchettes restantes sont ratées, la main passe ; ANNULER retire tout le SUIVANT d'un coup.
    await page.click('[data-act="pt-knext"]');
    await waitDarts(page, 9);
    assert.match(await text(page, '.kline.cur'), /BRAVO/i);
    await page.click('[data-act="pt-kundo"]');
    await waitDarts(page, 7);
    assert.match(await text(page, '.kline.cur'), /ALPHA/i, 'on revient à Alpha, sa 1re fléchette gardée');
    assert.equal(await page.locator('.kdt.done').count(), 1);
    // Alpha : 5 (3 vies, killer), puis rechargement en plein jeu : reprise telle quelle.
    await tap(page, 0);
    await waitDarts(page, 8);
    assert.equal(await page.locator('.kline.kill').count(), 1, 'Alpha est killer');
    await reload(page);
    await page.waitForSelector('.ptplay');
    assert.match(await text(page, '.kline.cur'), /ALPHA/i);
    assert.match(await text(page, '.kline.cur'), /TIRE/, 'killer : le lanceur TIRE');
    assert.equal(await page.locator('.kdt.done').count(), 2, 'volée de 2 fléchettes reprise');
    // 3e fléchette : Alpha (killer) touche le 12 de Bravo (0 vie) : éliminé, alerte plein écran, la main passe à Charlie.
    await tap(page, 1);
    await closeAlert(page);
    await waitDarts(page, 9);
    assert.equal(await page.locator('.kline.out').count(), 1);
    assert.equal(await page.locator('.kline.out button').count(), 0, 'ligne de l\'éliminé non touchable');
    assert.match(await text(page, '.kline.out'), /ÉLIMINÉ/);
    assert.match(await text(page, '.kline.cur'), /CHARLIE/i);
    // Charlie (pas killer) touche le 5 d'Alpha : il lui DONNE une vie, sans rien perdre ; un appui sur une autre ligne enregistre le précédent.
    await tap(page, 0);
    await tap(page, 2);
    await waitDarts(page, 10);
    assert.match(await text(page, '[data-krow="0"] .cnt'), /^4 ?VIES/);
    // Texte de l'effet d'un don (règles 2) : le propriétaire gagne, le lanceur ne perd rien.
    assert.equal(await page.evaluate(async () => { const p = await import('/src/ui/screens/party.js'); const st = await import('/src/ui/store.js'); return p.killerEffectText(st.store.pt, st.ptState()); }), 'S5 · ALPHA +1 VIE');
    // Appui en attente (sur son propre numéro) + SUIVANT : enregistré, puis la main passe sans rater la volée d'Alpha.
    await page.waitForTimeout(100);
    await tap(page, 2);
    await page.click('[data-act="pt-knext"]');
    await waitDarts(page, 12);
    assert.match(await text(page, '[data-krow="2"] .cnt'), /^2 ?VIES/);
    assert.match(await text(page, '.kline.cur'), /ALPHA/i);
    assert.equal(await page.locator('.kdt.done').count(), 0, 'volée d\'Alpha vide : SUIVANT n\'a pas sauté son tour');
    // Alpha (killer, 4 vies) : triple sur le 20 de Charlie (2 vies) → éliminé, Alpha gagne.
    await tap(page, 2, 3);
    await closeAlert(page);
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

/** Trois joueurs, numéros 5 / 12 / 20 déjà tirés ; `play` : fléchettes de la phase de jeu [segment, multiplicateur]. */
const startThree = async (page, play, { rules = true } = {}) => {
  await page.evaluate(async ({ play, rules }) => {
    const s = await import('/src/ui/store.js');
    const ids = window.__strelaPlayers().map(p => p.id);
    s.startKiller({ players: ids, shuffle: false });
    const g = s.store.pt;
    if (!rules) delete g.config.rules;
    g.darts = [[5, 1], [12, 1], [20, 1], ...play].map(([segment, multiplier]) => ({ segment, multiplier }));
    s.savePt();
    location.hash = '#/killer';
  }, { play, rules });
  await page.waitForSelector('.ptplay');
};

test('Killer : partie d\'avant la 0.38.0 (sans règles 2) reprise et jouable dans le nouvel écran', { skip, timeout: 60e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    for (const [n, c] of [['Alpha', 0], ['Bravo', 3], ['Charlie', 6]]) await createPlayer(page, n, { color: c });
    // Alpha a 1 vie (S5) ; règles 1 : un non-killer qui touche le numéro d'un autre perd ses vies et les lui donne.
    await startThree(page, [[5, 1]], { rules: false });
    await reload(page);
    await page.waitForSelector('.ptplay');
    assert.equal(await page.locator('.kline').count(), 3);
    assert.match(await text(page, '.kline.cur'), /DONNE/, 'même libellé que les règles 2');
    await tap(page, 1);
    await waitDarts(page, 5);
    assert.match(await text(page, '[data-krow="0"] .cnt'), /^0 ?VIE/, 'règles 1 : Alpha perd sa vie');
    assert.match(await text(page, '[data-krow="1"] .cnt'), /^1 ?VIE/);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await srv.close();
  }
});

test('Killer avec animations : arme, gain, perte sur soi, appuis mis en file pendant l\'animation', { skip, timeout: 90e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    for (const [n, c] of [['Alpha', 0], ['Bravo', 3], ['Charlie', 6]]) await createPlayer(page, n, { color: c });
    // Alpha D5 S5 (3 vies, killer) 0 ; Bravo T12 0 0 ; Charlie D20 S20 0 : tous killers, Alpha lance.
    await startThree(page, [[5, 2], [5, 1], [0, 1], [12, 3], [0, 1], [0, 1], [20, 2], [20, 1], [0, 1]]);
    assert.equal(await page.locator('.kline.kill').count(), 3);
    await tap(page, 2, 2); // double sur le 20 de Charlie : −2 (fusil à pompe, double canon ou Winchester)
    await waitDarts(page, 13);
    await waitText(page, '[data-krow="2"] .cnt', /^1 ?VIE/);
    await tap(page, 1, 3); // triple sur le 12 de Bravo : −3 (Gatling, mitraillette ou bazooka)
    await waitDarts(page, 14);
    await waitText(page, '[data-krow="1"] .cnt', /^0 ?VIE/);
    // 3e fléchette sur son propre numéro (killer : il perd 1 vie), puis un appui sur la ligne de Bravo pendant l'animation : mis en file.
    await tap(page, 0);
    await tap(page, 1);
    await waitDarts(page, 16); // la fléchette d'Alpha, puis celle de Bravo (gain sur son numéro, enregistrée à la fin de son délai)
    await waitText(page, '[data-krow="0"] .cnt', /^2 ?VIES/);
    await waitText(page, '[data-krow="1"] .cnt', /^1 ?VIE/);
    await waitText(page, '.kline.cur', /BRAVO/i);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await srv.close();
  }
});
