// Revue du lot D (0.29.0) dans la vraie appli (Playwright, sauté s'il est absent) : exports atteignables depuis Parties solo et depuis
// l'écran vide d'Exercices, source SOLO | PARTIES | LES DEUX, « Séances » identique à l'écran et au fichier, fiche d'une tuile sur les filtres de
// l'écran d'origine, choix X01 | CRICKET propre à Parties solo, repli du jeu de fléchettes, un libellé une valeur, #/seances sur le joueur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, reload, settle, readDb, createPlayer, newGame, throwDarts, validate, ack } from '../tools/lib/app.mjs';
import { exerciseSessions, dayGroups } from '../src/engine/statsentrainement.js';
import { soloMetricKeys } from '../src/engine/statssolo.js';
import { ds } from './helpers.js';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';
const DAY = 86400000;
const hash = page => page.evaluate(() => location.hash);
const put = (page, store, rec) => page.evaluate(([s, r]) => new Promise((res, rej) => {
  const o = indexedDB.open('strela');
  o.onsuccess = () => { const tx = o.result.transaction(s, 'readwrite'); tx.objectStore(s).put(r); tx.oncomplete = () => { o.result.close(); res(); }; tx.onerror = () => rej(tx.error); };
}), [store, rec]);
const putKey = (page, store, key, value) => page.evaluate(([s, k, v]) => new Promise((res, rej) => {
  const o = indexedDB.open('strela');
  o.onsuccess = () => { const tx = o.result.transaction(s, 'readwrite'); tx.objectStore(s).put(v, k); tx.oncomplete = () => { o.result.close(); res(); }; tx.onerror = () => rej(tx.error); };
}), [store, key, value]);
const flat = s => s.replace(/\s+/g, ' ').trim();
const tileText = (page, k) => page.$eval(`.sxe .ktile[data-k="${k}"] > b`, e => e.innerText).then(flat);
const openAll = page => page.evaluate(() => { for (let i = 0; i < 4; i++) for (const b of document.querySelectorAll('.spx [data-act="sx-fold"]')) if (b.getAttribute('aria-expanded') !== 'true' && b.getAttribute('aria-pressed') !== 'true') b.click(); });
const labelsOf = page => page.$$eval('.sxe .ktile > small, .sxe .kpi > small, .sxe .evl > li > span:first-child', els => els.map(e => { const c = e.cloneNode(true); c.querySelectorAll('.sens').forEach(x => x.remove()); return c.textContent.replace(/\s+/g, ' ').trim().toLowerCase(); }));
const grp = (pid, id, at, n, extra = {}) => ({ id, player: pid, startedAt: at, endedAt: at + 600000, setId: 'ds-torpedo-22', mode: 'coach', exercise: 'groupement',
  darts: Array.from({ length: 9 }, (_, i) => (i < n ? { segment: 20, multiplier: 1 } : i === 8 ? { segment: 0, multiplier: 1 } : { segment: 5, multiplier: 1 })), ...extra });
const solo = (pid, id, at, exercise, game, darts, extra = {}) => ({ id, player: pid, startedAt: at, endedAt: at + 600000, setId: 'ds-torpedo-22', mode: 'jeu', exercise, game, darts: ds(darts), ...extra });
const x101 = { startScore: 101, outMode: 'double', legs: 1 };

async function boot(browser, srv, { exercises = true } = {}) {
  const page = await (await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', acceptDownloads: true })).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await openApp(page, srv.url);
  await createPlayer(page, 'Patrick');
  await createPlayer(page, 'Gilles');
  // Une vraie partie de soirée de Patrick (source PARTIES).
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
  const recs = [
    ...(exercises ? [grp(pid, 'ta', noon - 9 * DAY, 3), grp(pid, 'tc', noon - 3 * DAY, 5), grp(pid, 'td', noon, 8), grp(pid, 'te', noon + 3600000, 6)] : []),
    // trois jours de X01 en 101 avec un bust chacun (T20 S1 S1 laisse 39, T20 = bust), un Cricket.
    solo(pid, 's1', noon - 8 * DAY, 'x01', x101, 'T20 S1 S1 T20 S1 S1 S19 D11'),
    solo(pid, 's2', noon - 2 * DAY, 'x01', x101, 'T20 S1 S1 T20 S1 S1 S19 D11'),
    solo(pid, 's3', noon, 'x01', x101, 'T20 S1 S1 T20 S1 S1 S19 D11'),
    solo(pid, 'c1', noon - DAY, 'cricket', { legs: 1 }, 'T20 T19 S18 S20 S20 T15', { stopped: true }),
  ];
  for (const r of recs) await put(page, 'trainings', r);
  const ami = { id: 'u:ami-revue', name: 'Mathilde', avatar: { kind: 'initials', color: 2 }, friend: 'aaaaaaaa-0000-4000-8000-000000000003', seen: Date.now() };
  await put(page, 'players', ami);
  await put(page, 'trainings', grp(ami.id, 'fa', noon - DAY, 4));
  await reload(page);
  return { page, errors, pid, recs, noon, ami };
}
const download = async (page, act) => { const [d] = await Promise.all([page.waitForEvent('download'), page.click(act)]); return readFileSync(await d.path(), 'utf8'); };

test('Exports : atteignables partout, source SOLO | PARTIES | LES DEUX, « Séances » comme à l\'écran', { skip, timeout: 300e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const { page, errors, pid, recs } = await boot(browser, srv);
    // Exercices : la tuile « Séances » et le fichier disent la même chose (journées d'exercices, pas enregistrements).
    await page.evaluate(() => { location.hash = '#/stats/entrainement/exercices'; });
    await page.waitForSelector('.sxe[data-space="exercices"] [data-block="derniere"]');
    const days = dayGroups(exerciseSessions(recs, pid, {})).length;
    assert.equal(await tileText(page, 'sessions'), String(days));
    await page.click('[data-fold="se-export"] [data-act="sx-fold"]');
    assert.equal(await page.locator('[data-fold="se-export"] [data-act="tx-src"]').count(), 3, 'SOLO, PARTIES, LES DEUX');
    await page.click('[data-act="tx-export"][data-arg="ai"]');
    const solo0 = await download(page, '[data-act="tx-ai"][data-arg="share"]');
    assert.match(solo0, new RegExp(`- Séances \\(journées d'entraînement\\) : ${days} ; exercices et parties solo enregistrés : ${4 + 3 + 1} ;`));
    assert.ok(!/## Soirée : parties X01/.test(solo0), 'source SOLO : pas de partie de soirée');
    // PARTIES : la section parties de soirée, non vide, et plus de résumé d'entraînement.
    await page.click('[data-act="tx-src"][data-arg="parties"]');
    await page.click('[data-act="tx-export"][data-arg="ai"]').catch(() => {});
    if (!(await page.isVisible('[data-act="tx-ai"][data-arg="share"]'))) await page.click('[data-act="tx-export"][data-arg="ai"]');
    const parties = await download(page, '[data-act="tx-ai"][data-arg="share"]');
    assert.match(parties, /## Soirée : parties X01\n\n- Parties : 1 ;/);
    assert.ok(!/## Entraînement : résumé/.test(parties));
    assert.match(parties, /- Données : soirée \(parties\) seulement/);
    // LES DEUX : les deux sections.
    await page.click('[data-act="tx-src"][data-arg="deux"]');
    if (!(await page.isVisible('[data-act="tx-ai"][data-arg="share"]'))) await page.click('[data-act="tx-export"][data-arg="ai"]');
    const deux = await download(page, '[data-act="tx-ai"][data-arg="share"]');
    assert.match(deux, /## Soirée : parties X01\n\n- Parties : 1 ;/);
    assert.match(deux, /## Entraînement : résumé/);
    assert.match(deux, /- Données : entraînement et soirée/);
    // La feuille à partager suit la même source (PDF produit sans erreur).
    await page.click('[data-act="tx-export"][data-arg="sheet"]');
    const [pdf] = await Promise.all([page.waitForEvent('download'), page.click('[data-act="tx-sheet"][data-arg="pdf"]')]);
    assert.equal(readFileSync(await pdf.path()).subarray(0, 5).toString(), '%PDF-');

    // Parties solo : le bloc « Exporter » y est aussi (clé propre), avec les mêmes sources.
    await page.evaluate(() => { location.hash = '#/stats/entrainement/parties'; });
    await page.waitForSelector('.sxe[data-space="parties-solo"] [data-fold="ss-export"]');
    await page.click('[data-fold="ss-export"] [data-act="sx-fold"]');
    assert.equal(await page.locator('[data-fold="ss-export"] [data-act="tx-src"]').count(), 3);
    await page.click('[data-fold="ss-export"] [data-act="tx-export"][data-arg="ai"]');
    await page.click('[data-fold="ss-export"] [data-act="tx-src"][data-arg="parties"]');
    if (!(await page.isVisible('[data-act="tx-ai"][data-arg="share"]'))) await page.click('[data-act="tx-export"][data-arg="ai"]');
    assert.match(await download(page, '[data-act="tx-ai"][data-arg="share"]'), /## Soirée : parties X01\n\n- Parties : 1 ;/);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('Exports : profil sans exercice (parties solo seulement) et période sans exercice', { skip, timeout: 240e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const { page, errors } = await boot(browser, srv, { exercises: false });
    await page.evaluate(() => { location.hash = '#/stats/entrainement/exercices'; });
    await page.waitForSelector('.sxe[data-space="exercices"] .empty');
    assert.match(await page.innerText('.empty'), /AUCUN EXERCICE/);
    assert.equal(await page.locator('[data-fold="se-export"]').count(), 1, 'Exporter est atteignable depuis l\'écran vide d\'Exercices');
    await page.click('[data-fold="se-export"] [data-act="sx-fold"]');
    await page.click('[data-act="tx-export"][data-arg="ai"]');
    assert.match(await download(page, '[data-act="tx-ai"][data-arg="share"]'), /## Entraînement : résumé/);
    assert.equal(await page.locator('.empty [data-act="sf-reset"], .empty a[href="#/entrainement"]').count() >= 1, true);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('Fiche d\'une tuile : les filtres de l\'écran d\'origine, retour au bon écran', { skip, timeout: 300e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const { page, errors, pid } = await boot(browser, srv);
    const heroOf = () => page.$eval('.kfiche .khero > b', e => e.innerText).then(flat);
    // Parties solo, période 30 jours : chaque tuile ouvre une fiche de même valeur ; Retour = Parties solo (pas Exercices).
    await page.evaluate(() => { location.hash = '#/stats/entrainement/parties'; });
    await page.waitForSelector('.sxe[data-space="parties-solo"] .ktile');
    await page.click('.sx-fbtn'); await page.click('[data-act="sf-period"][data-arg="30j"]'); await page.click('[data-act="sf-apply"]');
    const keys = await page.$$eval('.sxe .ktile[href]', a => a.map(e => e.getAttribute('data-k')));
    assert.ok(keys.length >= 4, `${keys}`);
    for (const k of keys) {
      const tile = await tileText(page, k);
      const href = await page.getAttribute(`.sxe .ktile[data-k="${k}"]`, 'href');
      assert.match(href, /\/solo$/, `la tuile ${k} ouvre une fiche « solo »`);
      await page.click(`.sxe .ktile[data-k="${k}"]`);
      await page.waitForSelector('.kfiche');
      assert.match(await page.innerText('.kfiche .pad > .note'), /Période : 30 jours/, 'les filtres de l\'écran sont rappelés');
      const hero = await heroOf();
      assert.equal(hero.replace(/\s+/g, ''), tile.replace(/\s+/g, ''), `fiche ${k} = tuile`);
      await page.click('header.top .back, header.top [data-back], header.top a');
      await page.waitForSelector('.sxe[data-space="parties-solo"]');
      assert.equal(await hash(page), '#/stats/entrainement/parties', 'retour à Parties solo');
    }
    // Un filtre qui retire des parties change la fiche comme la tuile (départ 101 : les trois parties ; période 7 jours : la dernière).
    await page.click('.sx-fbtn'); await page.click('[data-act="sf-period"][data-arg="7j"]'); await page.click('[data-act="sf-apply"]');
    const t7 = await tileText(page, 'average');
    await page.click('.sxe .ktile[data-k="average"]');
    await page.waitForSelector('.kfiche');
    assert.equal((await heroOf()).replace(/\s+/g, ''), t7.replace(/\s+/g, ''), 'période 7 jours : fiche = tuile');
    await page.click('header.top .back, header.top [data-back], header.top a');
    await page.click('.sx-rst');

    // Exercices : filtre d'exercice « groupement », fiche = tuile, retour à Exercices.
    await page.evaluate(() => { location.hash = '#/stats/entrainement/exercices'; });
    await page.waitForSelector('.sxe[data-space="exercices"] .ktile[data-k="prec"]');
    await page.click('.sx-fbtn'); await page.click('.sx-sheet [data-act="sf-exercise"][data-arg="groupement"]'); await page.click('[data-act="sf-period"][data-arg="30j"]'); await page.click('[data-act="sf-apply"]');
    for (const k of ['prec', 'rate', 'spread']) {
      const tile = await tileText(page, k);
      assert.match(await page.getAttribute(`.sxe .ktile[data-k="${k}"]`, 'href'), /\/exercices$/);
      await page.click(`.sxe .ktile[data-k="${k}"]`);
      await page.waitForSelector('.kfiche');
      assert.equal((await heroOf()).replace(/\s+/g, ''), tile.replace(/\s+/g, ''), `fiche ${k} = tuile`);
      await page.click('header.top .back, header.top [data-back], header.top a');
      await page.waitForSelector('.sxe[data-space="exercices"]');
      assert.equal(await hash(page), '#/stats/entrainement/exercices');
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('Parties solo : X01 | CRICKET propre à l\'écran, jeu mémorisé inconnu, libellés uniques, courbes, séances du joueur', { skip, timeout: 300e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const { page, errors, pid, ami } = await boot(browser, srv);
    const savedFilters = async () => ((await readDb(page)).settings.display || {}).statsFilters || {};
    await page.evaluate(() => { location.hash = '#/stats/entrainement/parties'; });
    await page.waitForSelector('.sxe[data-space="parties-solo"]');
    // CRICKET n'est pas un filtre : ni pastille, ni RÉINITIALISER, et le départ partagé de Stats › Parties ne bouge pas.
    await page.click('.sxs-kind [data-arg="cricket"]');
    await page.waitForSelector('.sxe[data-kind="cricket"]');
    assert.equal(await page.locator('.sx-dot').count(), 0, 'pas de pastille de filtre actif');
    assert.equal(await page.isDisabled('.sx-rst'), true, 'RÉINITIALISER grisé');
    assert.equal((await savedFilters()).start || 'tous', 'tous', 'le départ partagé n\'a pas changé');
    await page.click('.sx-fbtn');
    assert.equal(await page.locator('.sx-sheet [data-act="sf-start"]').count(), 0, 'pas de départ au Cricket');
    await page.click('[data-act="sf-close"]');
    // Un départ « cricket » choisi dans Stats › Parties ne bascule pas Parties solo sur le Cricket.
    await page.click('.sxs-kind [data-arg="x01"]');
    await page.evaluate(() => { location.hash = '#/stats/parties'; });
    await page.waitForSelector('.sx-fbtn');
    await page.click('.sx-fbtn'); await page.click('.sx-sheet [data-act="sf-start"][data-arg="cricket"]'); await page.click('[data-act="sf-apply"]');
    await page.evaluate(() => { location.hash = '#/stats/entrainement/parties'; });
    await page.waitForSelector('.sxe[data-space="parties-solo"]');
    assert.equal(await page.getAttribute('.sxe', 'data-kind'), 'x01');
    assert.equal(await page.locator('.sx-dot').count(), 0);
    assert.equal(await page.isDisabled('.sx-rst'), true);
    assert.equal((await savedFilters()).start, 'cricket', 'le départ de Stats › Parties est resté Cricket');
    await page.evaluate(() => { location.hash = '#/stats/parties'; });
    await page.waitForSelector('.sx-fbtn');
    await page.click('.sx-rst');
    assert.equal((await savedFilters()).start, 'tous');

    // Libellés : « Coût des busts » (tuile) et « Moyenne perdue à cause des busts » (Évolution) coexistent, chacun une fois ; « Hors cible » une fois.
    await page.evaluate(() => { location.hash = '#/stats/entrainement/parties'; });
    await page.waitForSelector('.sxe[data-space="parties-solo"] .ktile');
    await openAll(page);
    const labels = await labelsOf(page);
    assert.equal(labels.filter(l => l.startsWith('coût des busts')).length, 1);
    assert.equal(labels.filter(l => l.startsWith('moyenne perdue à cause des busts')).length, 1);
    assert.equal(labels.filter(l => l === 'hors cible' || l.startsWith('hors cible')).length, 1, 'Hors cible une seule fois');
    assert.equal(new Set(labels).size, labels.length, `libellé répété : ${labels.filter((x, i) => labels.indexOf(x) !== i)}`);
    // Habitude du coût des busts : avec son unité.
    assert.match(await page.innerText('.ktile[data-k="bustCost"] .kd'), /habitude .*pts/);
    // Courbes : chaque chiffre de l'Évolution du X01 reste atteignable.
    const chips = await page.$$eval('[data-fold="ss-courbe"] [data-act="ss-metric"]', els => els.map(e => e.getAttribute('data-arg')));
    assert.deepEqual(chips, soloMetricKeys('x01'));
    await page.click('[data-fold="ss-courbe"] [data-act="ss-metric"][data-arg="bustAvgLoss"]');
    await openAll(page);
    assert.match(await page.innerText('[data-fold="ss-courbe"] .chartbox, [data-fold="ss-courbe"] .note'), /./);
    assert.match(await page.innerText('[data-fold="ss-courbe"]'), /Moyenne perdue à cause des busts/i);
    // Aide de l'Évolution : plus de renvoi à « Progression ».
    assert.ok(!/Progression/.test(await page.innerText('.spx-details')));
    // Un seul jeu de fléchettes : pas de bloc « Par jeu de fléchettes » qui répète les tuiles.
    assert.equal(await page.locator('[data-fold="ss-sets"]').count(), 0);

    // Cricket en solo : résumé « Partie finie », jamais « victoire ».
    await page.evaluate(() => { location.hash = '#/entrainement/seance/c1'; });
    await page.waitForSelector('.rs-grid .ktile');
    assert.equal(await page.locator('.rs-grid .ktile[data-k="ckDone"]').count(), 1);
    assert.equal(await page.locator('.rs-grid .ktile[data-k="ckWon"]').count(), 0);
    assert.ok(!/victoire/i.test(await page.innerText('.rs-grid')), 'aucune victoire en solo');
    assert.match(await page.innerText('.rs-grid .ktile[data-k="ckDone"]'), /Partie finie/i);

    // « Toutes les séances » : la liste s'ouvre sur le joueur affiché, pas sur tous.
    await page.evaluate(id => { location.hash = `#/stats/entrainement/${id}`; }, ami.id);
    await page.waitForSelector('.sx-entry.ex');
    await page.evaluate(() => { location.hash = '#/stats/entrainement/exercices'; });
    await page.waitForSelector('.sxe[data-space="exercices"]');
    await openAll(page);
    await page.click('[data-fold="se-toutes"] a[href^="#/seances/"]');
    await page.waitForSelector('.history2 .hfilters');
    assert.equal(await hash(page), `#/seances/${encodeURIComponent(ami.id)}`);
    assert.equal(await page.getAttribute(`.pchip[data-arg="${ami.id}"]`, 'aria-pressed'), 'true', 'Mathilde est le joueur filtré');
    assert.equal(await page.locator('.hrow').count() >= 1, true);
    await page.click('.pchip.all');
    assert.equal(await hash(page), '#/seances');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('Exercices : « Séances » une seule fois, pas de double courbe de précision ni de jeu unique répété ; jeu inconnu : TOUS sans toucher au réglage', { skip, timeout: 300e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const { page, errors } = await boot(browser, srv);
    await page.evaluate(() => { location.hash = '#/stats/entrainement/exercices'; });
    await page.waitForSelector('.sxe[data-space="exercices"] [data-block="derniere"]');
    await openAll(page);
    const heads = await page.$$eval('.sxe .ktile > small, .sxe .kpi > small, .sxe th', els => els.map(e => { const c = e.cloneNode(true); c.querySelectorAll('.sens').forEach(x => x.remove()); return c.textContent.replace(/\s+/g, ' ').trim().toLowerCase(); }));
    assert.equal(heads.filter(h => h === 'séances').length, 1, '« Séances » une seule fois');
    assert.equal(await page.locator('[data-fold="se-sets"]').count(), 0, 'un seul jeu : pas de bloc par jeu');
    const chips = await page.$$eval('[data-fold="se-courbe"] [data-act="se-metric"]', els => els.map(e => e.getAttribute('data-arg')));
    assert.ok(!chips.includes('prec'), 'la courbe de précision n\'est dessinée qu\'une fois');
    assert.ok(chips.includes('spread') && chips.includes('rate') && chips.includes('off'));
    // Jeu de fléchettes mémorisé que Patrick n'a pas : retombe sur TOUS, réglage intact.
    const display = (await readDb(page)).settings.display || {};
    await putKey(page, 'settings', 'display', { ...display, statsFilters: { period: 'tout', start: 'tous', source: 'toutes', exercise: 'tous', set: 'ds-fantome' } });
    await reload(page);
    await page.evaluate(() => { location.hash = '#/stats/entrainement/exercices'; });
    await page.waitForSelector('.sxe[data-space="exercices"] [data-block="derniere"]');
    assert.match(await page.innerText('.sx-sum'), /tous les jeux/);
    assert.equal(await page.locator('.ktile[data-k="sessions"]').count(), 1);
    assert.notEqual(await tileText(page, 'sessions'), '0');
    assert.equal(((await readDb(page)).settings.display.statsFilters || {}).set, 'ds-fantome', 'le réglage mémorisé n\'est pas modifié');
    await page.click('.sx-fbtn');
    assert.equal(await page.getAttribute('.sx-sheet [data-act="sf-set"][data-arg="tous"]', 'aria-pressed'), 'true');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
