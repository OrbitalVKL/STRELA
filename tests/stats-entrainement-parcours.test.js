// Stats › Entraînement (lot D1) dans la vraie appli (Playwright, sauté s'il est absent) : entrée à deux cartes, joueur, filtres (mémorisés),
// tuiles = calculs de engine/training.js sur les mêmes séances, séance mise de côté et partie solo exclues, ami en lecture seule,
// fiche d'un chiffre, un chiffre une seule fois par écran.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, reload, settle, readDb, createPlayer } from '../tools/lib/app.mjs';
import { aimOf, exerciseSessions, dayGroups } from '../src/engine/statsentrainement.js';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';
const DAY = 86400000;
const hash = page => page.evaluate(() => location.hash);
const put = (page, store, rec) => page.evaluate(([s, r]) => new Promise((res, rej) => {
  const o = indexedDB.open('strela');
  o.onsuccess = () => { const tx = o.result.transaction(s, 'readwrite'); tx.objectStore(s).put(r); tx.oncomplete = () => { o.result.close(); res(); }; tx.onerror = () => rej(tx.error); };
}), [store, rec]);
const hit = { segment: 20, multiplier: 1 }, miss = { segment: 5, multiplier: 1 }, off = { segment: 0, multiplier: 1 };
const grp = (id, at, n, extra = {}) => ({ id, startedAt: at, endedAt: at + 600000, setId: 'ds-torpedo-22', mode: 'coach', exercise: 'groupement', darts: Array.from({ length: 9 }, (_, i) => (i < n ? hit : i === 8 ? off : miss)), ...extra });
const openAll = page => page.evaluate(() => { for (let i = 0; i < 4; i++) for (const b of document.querySelectorAll('.spx [data-act="sx-fold"]')) if (b.getAttribute('aria-expanded') !== 'true' && b.getAttribute('aria-pressed') !== 'true') b.click(); });
const pairsOf = page => page.$$eval('.sxe .kpi, .sxe .ktile', els => els.map(e => { const l = e.querySelector('small.kl > span') || e.querySelector('small'); const v = e.querySelector('b'); return `${l ? l.innerText.trim().toLowerCase() : ''} | ${v ? v.innerText.trim() : ''}`; }));
const flat = s => s.replace(/\s+/g, ' ').trim();

test('Stats › Entraînement : entrée, exercices, filtres, exclusions, ami, fiche', { skip, timeout: 240e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })).newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    await createPlayer(page, 'Patrick');
    const pid = (await readDb(page)).players[0].id;
    const n = new Date(); const noon = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1, 12, 0, 0).getTime();
    const recs = [
      grp('ta', noon - 9 * DAY, 3), grp('tb', noon - 6 * DAY, 4, { setId: 'ds-droit-22' }), grp('tc', noon - 3 * DAY, 5),
      grp('td', noon, 8), grp('te', noon + 3600000, 6, { setId: 'ds-droit-22' }),
      grp('tx', noon - 2 * DAY, 9, { excluded: true }),
      { id: 'ts', startedAt: noon - DAY, endedAt: noon - DAY + 900000, setId: 'ds-torpedo-22', mode: 'jeu', exercise: 'x01', game: { startScore: 301, outMode: 'double', legs: 1 }, darts: [hit, hit, hit, hit, hit, hit] },
    ].map(r => ({ ...r, player: pid }));
    for (const r of recs) await put(page, 'trainings', r);
    const ami = { id: 'u:ami-essai', name: 'Mathilde', avatar: { kind: 'initials', color: 2 }, friend: 'aaaaaaaa-0000-4000-8000-000000000001', seen: Date.now() };
    await put(page, 'players', ami);
    await put(page, 'trainings', grp('tf', noon - 2 * DAY, 2, { player: ami.id }));
    await reload(page);

    // Entrée : deux cartes, joueur choisi, ligne d'état.
    await page.evaluate(() => { location.hash = '#/stats'; });
    await page.click('.sx-entry.train');
    await page.waitForSelector('.sxe[data-space="entrainement"]');
    assert.equal(await hash(page), '#/stats/entrainement');
    assert.match(await page.innerText('header.top h1'), /ENTRAÎNEMENT/i);
    assert.match(await page.getAttribute('.sx-psel', 'aria-label'), /Patrick/);
    assert.match(await page.innerText('.sx-sum'), /Période : tout · tous les exercices · tous les jeux/);
    assert.equal(await page.locator('.sx-entry').count(), 2);
    const kinds = await page.$$eval('.sx-entry', a => a.map(e => e.getAttribute('href')));
    assert.deepEqual(kinds, ['#/stats/entrainement/exercices', '#/stats/entrainement/parties']);

    // Exercices : tuiles = calculs de l'engine sur les mêmes séances (la mise de côté et la partie solo n'y sont pas).
    await page.click('.sx-entry.ex');
    await page.waitForSelector('.sxe[data-space="exercices"] [data-block="derniere"]');
    assert.equal(await hash(page), '#/stats/entrainement/exercices');
    const list = exerciseSessions(recs, pid, {});
    assert.deepEqual(list.map(r => r.id), ['ta', 'tb', 'tc', 'td', 'te']);
    const aim = aimOf(list);
    const tileText = k => page.$eval(`.ktile[data-k="${k}"] > b`, e => e.innerText).then(flat);
    assert.equal(await tileText('rate'), `${Math.round(aim.rate * 100)} %`);
    assert.equal(await tileText('sessions'), String(dayGroups(list).length));
    const precCm = (Math.round(aim.prec / 10 * 10) / 10).toFixed(1).replace('.', ',');
    assert.equal(await tileText('prec'), `${precCm} cm`);
    // Dernière séance : les deux exercices du dernier jour ; une ligne chacun.
    assert.equal(await page.locator('[data-block="derniere"] .sxe-r').count(), 2);
    assert.match(await page.innerText('.ktile[data-k="rate"]'), /[▲▼] [+−][\d,]+ %|= égal/);
    assert.match(await page.innerText('.ktile[data-k="rate"]'), /habitude/);

    // Un chiffre une seule fois : tous les blocs ouverts, aucune paire en double.
    await openAll(page);
    const pairs = await pairsOf(page);
    assert.ok(pairs.length >= 8, `${pairs.length} paires`);
    assert.equal(new Set(pairs).size, pairs.length, `paire répétée : ${pairs.filter((x, i) => pairs.indexOf(x) !== i)}`);
    for (const k of ['tendances par exercice', 'dernier et meilleur', 'par jeu de fléchettes', 'niveau et séances tenues', 'courbe d\'un chiffre']) {
      assert.ok((await page.innerText('.spx-details')).toLowerCase().includes(k), `bloc ${k}`);
    }

    // Filtre : le jeu de fléchettes (mémorisé après rechargement), RÉINITIALISER.
    await page.click('.sx-fbtn');
    await page.click('.sx-sheet [data-act="sf-set"][data-arg="ds-droit-22"]');
    await page.click('[data-act="sf-apply"]');
    await page.waitForSelector('.sx-dot');
    assert.match(await page.innerText('.sx-sum'), /Période : tout · tous les exercices · .*droit/i);
    const droit = exerciseSessions(recs, pid, { set: 'ds-droit-22' });
    assert.deepEqual(droit.map(r => r.id), ['tb', 'te']);
    assert.equal(await tileText('sessions'), String(dayGroups(droit).length));
    await reload(page);
    assert.match(await page.innerText('.sx-sum'), /droit/i, 'filtre mémorisé');
    await page.click('.sx-rst');
    assert.match(await page.innerText('.sx-sum'), /tous les jeux/);
    assert.equal(await tileText('sessions'), String(dayGroups(list).length));

    // Fiche d'un chiffre : ouverte depuis la tuile, retour à l'écran.
    await page.click('.ktile[data-k="prec"]');
    await page.waitForSelector('.kfiche');
    assert.equal(await hash(page), `#/indicateur/e/${pid}/prec/exercices`);
    await page.click('header.top .back, header.top [data-back], header.top a');
    await page.waitForSelector('.sxe[data-space="exercices"]');

    // Période sans séance : état vide avec réinitialisation.
    await page.evaluate(() => { location.hash = '#/stats/entrainement/parties'; });
    await page.waitForSelector('.sxe[data-space="parties-solo"]');
    assert.ok(await page.locator('a[href^="#/seances/"]').count() >= 1, 'Parties solo : renvoi vers les séances');
    // La carte de chaleur est celle des jeux : elle n'est plus sur Exercices (règle 0.14.0).
    await page.evaluate(() => { location.hash = '#/stats/entrainement/exercices'; });
    await page.waitForSelector('.sxe[data-space="exercices"]');
    await openAll(page);
    assert.equal(await page.locator('.spx-details .heatbox').count(), 0, 'pas de carte de chaleur sur Exercices');

    // Ami : lecture seule, ses séances, pas de bouton S'ENTRAÎNER ; lien direct vers un joueur.
    await page.evaluate(id => { location.hash = `#/stats/entrainement/${id}`; }, ami.id);
    await page.waitForSelector('.sxe[data-player]');
    assert.equal(await hash(page), '#/stats/entrainement');
    assert.equal(await page.getAttribute('.sxe', 'data-player'), ami.id);
    assert.match(await page.innerText('.spx-ro'), /lecture seule/);
    await page.click('.sx-entry.ex');
    await page.waitForSelector('[data-block="derniere"]');
    assert.equal(await page.locator('[data-block="derniere"] .sxe-r').count(), 1);
    assert.equal(await tileText('sessions'), '1');
    assert.equal(await page.locator('a[href="#/entrainement"]').count(), 0);
    await settle(page);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
