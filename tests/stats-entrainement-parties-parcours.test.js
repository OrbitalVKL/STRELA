// Stats › Entraînement › Parties solo et fiche d'une partie solo (lot D2, 0.29.0) dans la vraie appli (Playwright, sauté s'il est absent) :
// X01 et Cricket, départ, aucune précision en cm, tuiles = indicators.js sur les mêmes séances, séance mise de côté exclue, ami en lecture
// seule, source « parties » atteignable, fiche d'une partie (10 tuiles, tour par tour replié, autres actions), aucun doublon.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, reload, settle, readDb, createPlayer, newGame, throwDarts, validate, ack } from '../tools/lib/app.mjs';
import { soloPool, indicatorsOf } from '../src/engine/statssolo.js';
import { ds } from './helpers.js';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';
const DAY = 86400000;
const hash = page => page.evaluate(() => location.hash);
const put = (page, store, rec) => page.evaluate(([s, r]) => new Promise((res, rej) => {
  const o = indexedDB.open('strela');
  o.onsuccess = () => { const tx = o.result.transaction(s, 'readwrite'); tx.objectStore(s).put(r); tx.oncomplete = () => { o.result.close(); res(); }; tx.onerror = () => rej(tx.error); };
}), [store, rec]);
const dec1 = v => (Math.round(v * 10) / 10).toFixed(1).replace('.', ',');
const dec2 = v => (Math.round(v * 100) / 100).toFixed(2).replace('.', ',');
const flat = s => s.replace(/\s+/g, ' ').trim();
const tileText = (page, k, sel = '.sxe') => page.$eval(`${sel} .ktile[data-k="${k}"] > b`, e => e.innerText).then(flat);
const openAll = page => page.evaluate(() => { for (let i = 0; i < 4; i++) for (const b of document.querySelectorAll('.spx [data-act="sx-fold"]')) if (b.getAttribute('aria-expanded') !== 'true' && b.getAttribute('aria-pressed') !== 'true') b.click(); });
const pairsOf = (page, sel) => page.$$eval(sel, els => els.map(e => { const l = e.querySelector('small.kl > span') || e.querySelector('small'); const v = e.querySelector('b'); return `${l ? l.innerText.trim().toLowerCase() : ''} | ${v ? v.innerText.trim() : ''}`; }));
const noDup = (list, what) => assert.equal(new Set(list).size, list.length, `${what} : paire répétée ${list.filter((x, i) => list.indexOf(x) !== i)}`);

test('Parties solo : X01 et Cricket, départ, exclusions, ami, source, fiche d\'une partie', { skip, timeout: 300e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })).newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    await createPlayer(page, 'Patrick');
    await createPlayer(page, 'Gilles');
    // Une vraie partie de Patrick (source « parties » : ses 7 fléchettes).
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
    const pid = (await readDb(page)).players.find(p => p.name === 'Patrick').id;

    const n = new Date(); const noon = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1, 12, 0, 0).getTime();
    const sess = (id, at, exercise, game, darts, extra = {}) => ({ id, player: pid, startedAt: at, endedAt: at + 600000, setId: 'ds-torpedo-22', mode: 'jeu', exercise, game, darts: ds(darts), ...extra });
    const x301 = { startScore: 301, outMode: 'double', legs: 1 }, x501 = { startScore: 501, outMode: 'double', legs: 1 };
    const recs = [
      sess('a1', noon - 10 * DAY, 'x01', x301, 'T20 T20 T20 T20 S11 D25'),
      sess('a2', noon - 3 * DAY, 'x01', x301, 'T20 T20 T20 T20 T19 D2'),
      sess('a3', noon, 'x01', x301, 'T20 T20 T20 T20 S11 D25'),
      sess('a4', noon + 3600000, 'x01', x501, 'T20 T20 T20 S5 S1 S1', { stopped: true }),
      sess('ax', noon - 2 * DAY, 'x01', x301, 'T20 T20 T20 T20 S11 D25', { excluded: true }),
      sess('c1', noon - 4 * DAY, 'cricket', { legs: 1 }, 'T20 T19 S18 S20 S20 T15', { stopped: true }),
      sess('c2', noon + 7200000, 'cricket', { legs: 1 }, 'T20 T20 T19 T19 S18 S17', { stopped: true }),
    ];
    for (const r of recs) await put(page, 'trainings', r);
    const ami = { id: 'u:ami-solo', name: 'Mathilde', avatar: { kind: 'initials', color: 2 }, friend: 'aaaaaaaa-0000-4000-8000-000000000002', seen: Date.now() };
    await put(page, 'players', ami);
    const friendRec = { ...sess('f1', noon - DAY, 'x01', x301, 'T20 S20 S20 T20 T19 S19'), player: ami.id };
    await put(page, 'trainings', friendRec);
    await reload(page);

    // X01 par défaut, aucune précision en cm.
    await page.evaluate(() => { location.hash = '#/stats/entrainement'; });
    await page.click('.sx-entry.solo');
    await page.waitForSelector('.sxe[data-space="parties-solo"]');
    assert.equal(await hash(page), '#/stats/entrainement/parties');
    assert.equal(await page.getAttribute('.sxe', 'data-kind'), 'x01');
    const pool = soloPool(recs, pid, {});
    assert.deepEqual(pool.map(r => r.id), ['a1', 'a2', 'a3', 'a4'], 'ni la mise de côté, ni le Cricket, ni l\'ami');
    const ind = indicatorsOf(pool, 'x01', pid);
    assert.equal(await tileText(page, 'average'), dec1(ind.average));
    assert.equal(await tileText(page, 'first9'), dec1(ind.first9));
    assert.equal(await tileText(page, 'bestVisit'), String(ind.bestVisit.value));
    assert.equal(await tileText(page, 'busts'), String(ind.busts));
    assert.equal(await tileText(page, 'checkoutRate'), `${Math.round(ind.checkoutRate * 100)} %`);
    assert.equal(await tileText(page, 'bustCost'), `${Math.round(ind.bustPoints)} pts`);
    assert.match(await page.innerText('.ktile[data-k="average"]'), /[▲▼] [+−][\d,]+ pts|= égal/);
    assert.match(await page.innerText('.ktile[data-k="average"]'), /habitude/);
    assert.match(await page.innerText('[data-block="issues"]'), /parties? finies?.*abandon/s);
    assert.ok(!/précision|groupement|\bcm\b/i.test(await page.innerText('.sxe')), 'aucune précision en cm');
    // Dernière séance : les deux parties du dernier jour, la 501 arrêtée.
    assert.equal(await page.locator('[data-block="derniere"] .spx-r').count(), 2);
    assert.match(await page.innerText('[data-block="derniere"]'), /arrêtée/i);
    // Un chiffre une seule fois, tous les blocs ouverts ; ni précision, ni groupement.
    await openAll(page);
    const pairs = await pairsOf(page, '.sxe .kpi, .sxe .ktile');
    assert.ok(pairs.length >= 8, `${pairs.length} paires`);
    noDup(pairs, 'Parties solo');
    const details = (await page.innerText('.spx-details')).toLowerCase();
    for (const k of ['évolution séance à séance', 'triples et doubles', 'parties par départ', 'carte de chaleur', 'jeux de cible']) assert.ok(details.includes(k), `bloc ${k}`);
    assert.ok(!/précision|groupement|\bcm\b/i.test(await page.innerText('.sxe')), 'toujours aucune précision en cm');
    assert.ok(await page.locator('.spx-details .heatbox').count() >= 1, 'carte de chaleur des jeux ici');
    // Source : sans partie, rien ; avec une partie, le filtre solo / parties / les deux est là.
    assert.equal(await page.locator('.sxs-src[aria-label="Fléchettes comptées"]').count(), 2, 'le choix de la source est dans Triples et doubles et dans Carte de chaleur');
    assert.equal(await page.locator('.sxs-src[aria-label="Fléchettes comptées"]').first().locator('button').count(), 3);
    const dartsKpi = () => page.$eval('.kpi[data-k="darts"] b', e => e.innerText).then(flat);
    const soloDarts = pool.reduce((k, r) => k + r.darts.length, 0);
    assert.equal(await dartsKpi(), String(soloDarts));
    await page.locator('.sxs-src[aria-label="Fléchettes comptées"] [data-arg="deux"]').first().click(); await openAll(page);
    assert.equal(await dartsKpi(), String(soloDarts + 7), 'solo + les 7 fléchettes de Patrick en partie');
    await page.locator('.sxs-src[aria-label="Fléchettes comptées"] [data-arg="parties"]').first().click(); await openAll(page);
    assert.equal(await dartsKpi(), '7');
    await page.locator('.sxs-src[aria-label="Fléchettes comptées"] [data-arg="solo"]').first().click();

    // Départ 301 par le raccourci « parties par départ » : mêmes séances que indicators.js.
    await openAll(page);
    await page.click('.chip2[data-act="ss-start"][data-arg="301"]');
    await page.waitForSelector('.sx-dot');
    const p301 = soloPool(recs, pid, { start: 301 });
    assert.deepEqual(p301.map(r => r.id), ['a1', 'a2', 'a3']);
    assert.equal(await tileText(page, 'average'), dec1(indicatorsOf(p301, 'x01', pid).average));
    assert.match(await page.innerText('.sx-sum'), /départ 301/);
    await reload(page);
    assert.match(await page.innerText('.sx-sum'), /départ 301/, 'filtre mémorisé');
    await page.click('.sx-rst');

    // Cricket : MPR de indicators.js, plus de tuile « moyenne ».
    await page.click('.sxs-kind [data-arg="cricket"]');
    await page.waitForSelector('.sxe[data-kind="cricket"]');
    const ck = indicatorsOf(soloPool(recs, pid, { start: 'cricket' }), 'cricket', pid);
    assert.equal(await tileText(page, 'mpr'), dec2(ck.mpr));
    assert.equal(await page.locator('.ktile[data-k="average"]').count(), 0);
    assert.equal(await page.locator('[data-block="derniere"] .spx-r').count(), 1);
    await page.click('.sxs-kind [data-arg="x01"]');
    await page.waitForSelector('.sxe[data-kind="x01"]');

    // Ami : lecture seule, ses parties solo, pas de bouton JOUER EN SOLO.
    await page.evaluate(id => { location.hash = `#/stats/entrainement/${id}`; }, ami.id);
    await page.waitForSelector('.sxe[data-player]');
    await page.click('.sx-entry.solo');
    await page.waitForSelector('.sxe[data-space="parties-solo"]');
    assert.equal(await page.getAttribute('.sxe', 'data-player'), ami.id);
    assert.match(await page.innerText('.spx-ro'), /lecture seule/);
    assert.equal(await tileText(page, 'average'), dec1(indicatorsOf(soloPool([friendRec], ami.id, {}), 'x01', ami.id).average));
    assert.equal(await page.locator('a[href="#/entrainement"]').count(), 0);

    // Fiche d'une partie solo (maquette 05c) : depuis la dernière séance du profil.
    await page.evaluate(() => { location.hash = '#/stats/entrainement/parties'; });
    await page.waitForSelector('[data-block="derniere"] .spx-r');
    await page.evaluate(id => { location.hash = '#/stats/entrainement'; setTimeout(() => { location.hash = '#/entrainement/seance/' + id; }, 0); }, 'a3');
    await page.waitForSelector('.rs-grid .ktile');
    assert.equal(await page.locator('.rs-grid .ktile').count(), 10, '10 tuiles');
    assert.match(await page.innerText('[data-block="seance-nav"]'), /PARTIE 1 SUR 3/);
    const one = indicatorsOf([recs[2]], 'x01', pid);
    assert.equal(await tileText(page, 'average', '.rs-grid'), dec1(one.average));
    assert.match(await page.getAttribute('.rs-grid .ktile[data-k="average"]', 'href'), new RegExp(`^#/indicateur/e/${pid}/average`));
    assert.ok(await page.locator('.rs-heat svg').count(), 'carte de chaleur de la séance');
    assert.equal(await page.isVisible('.tvol'), false, 'tour par tour replié');
    await page.click('[data-act="sx-fold"][data-arg="sd-tour"]');
    assert.equal(await page.isVisible('.tvol'), true);
    assert.equal(await page.locator('.tvol li[data-act="tr-vsel"]').count() >= 2, true, 'chaque volée est cliquable');
    // Lien vers une volée : le tour par tour s'ouvre sur elle.
    await page.evaluate(() => { location.hash = '#/entrainement/seance/a3/v2'; });
    await page.waitForSelector('.tvpanel');
    // Autres actions : note, mise de côté, suppression avec confirmation.
    await page.click('[data-act="sx-fold"][data-arg="sd-actions"]');
    await page.waitForSelector('[data-act="tr-act-fold"]');
    await page.click('[data-act="tr-act-fold"]');
    await page.click('[data-act="tr-del"]');
    assert.ok(await page.locator('[data-act="tr-del-yes"]').count(), 'confirmation de suppression');
    await page.click('[data-act="tr-del-no"]');
    // Pas de doublon, tout ouvert ; la partie 2 (arrêtée) porte la navigation arrière.
    await openAll(page);
    noDup(await pairsOf(page, '.rs-grid .ktile, .screen .kpi'), 'Fiche d\'une partie solo');
    await page.evaluate(() => { location.hash = '#/entrainement/seance/a4'; });
    await page.waitForSelector('.rs-grid .ktile');
    assert.match(await page.innerText('[data-block="seance-nav"]'), /PARTIE 2 SUR 3/);
    assert.match(await page.innerText('.rs-out'), /arrêtée/i);
    await settle(page);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
