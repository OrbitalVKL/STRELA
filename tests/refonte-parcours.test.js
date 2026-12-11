// 0.26.0 : refonte des infos (proposition A « deux espaces ») dans la vraie appli : accueil (bascule, tuiles),
// Stats › Parties et Stats › Entraînement (lot D3), fiche d'un indicateur, historique des séances, et d'une stat au déroulé ouvert sur la volée,
// des deux côtés. Le cas de Patrick : un 501 en solo avec une volée de 135, laissé sur « SÉANCE FINIE ».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, createPlayer, settle, newGame, throwDarts, validate, ack } from '../tools/lib/app.mjs';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';
const go = async (page, hash, sel) => { await page.evaluate(h => { location.hash = h; }, hash); await page.waitForSelector(sel); };
async function trKey(page, k, z = 'in') {
  await page.click(`[data-act="tr-key"][data-arg="${k}"]`);
  const n = Number(k);
  if (n >= 1 && n <= 20) await page.click(`[data-act="tr-zonepick"][data-arg="${z}"]`);
}

test('deux espaces : accueil, stats en tuiles, fiche, records, séances, déroulé ouvert sur la volée', { skip, timeout: 180e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 410, height: 914 }, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    await page.evaluate(() => { location.hash = '#/reglages'; });
    await page.click('[data-act="pad-ring"][data-arg="1"]');
    await createPlayer(page, 'Patrick');
    await createPlayer(page, 'Gilles');

    // Une partie X01 (301, sortie double) : Patrick 140 au premier tour.
    await newGame(page, ['Patrick', 'Gilles'], { startScore: 301 });
    await throwDarts(page, 'T20 T20 D10'); await validate(page); // Patrick : 140, reste 161
    await throwDarts(page, 'S1 S1 S1'); await validate(page); // Gilles
    await throwDarts(page, 'T20 T19 S20'); await validate(page); // Patrick : 137, reste 24
    await throwDarts(page, 'S1 S1 S1'); await validate(page);
    await throwDarts(page, 'D12'); // gagnée
    await page.waitForSelector('[data-act="undo-end"]');
    await ack(page);
    await page.click('[data-act="finish-home"]');

    // Accueil : bascule, six tuiles rangées pareil, sans chiffre.
    await page.waitForSelector('.home2 .space');
    assert.deepEqual(await page.$$eval('.tile3', a => a.map(x => x.getAttribute('href'))).then(h => h.length), 5); // lot C4b : plus d'Historique à l'accueil des Parties
    assert.equal(await page.locator('.tile3[href="#/historique"]').count(), 0);

    // Stats en tuiles (Parties) → Volées → Meilleure volée → fiche → la partie ouverte sur le tour de 140.
    await page.click('.tile3[href="#/stats"]'); // lot C1a : l'entrée des Stats, puis la carte PARTIES
    await page.click('.sx-entry.soiree'); // lot C4b : Stats › Parties remplace l'écran en tuiles (#/tableau/p)
    await page.waitForSelector('.spx-grid');
    await page.waitForSelector('.ktile[data-k="bestVisit"]');
    assert.match(await page.innerText('.ktile[data-k="bestVisit"] b'), /^140$/);
    await page.click('.ktile[data-k="bestVisit"]');
    await page.waitForSelector('.kfiche .klist');
    await page.click('.kfiche .kgo');
    await page.waitForSelector('.lt .c.sel');
    assert.match(page.url(), /#\/partie\/[^/]+\/v1$/);
    assert.match(await page.innerText('.lt .c.sel'), /140/);
    assert.match(await page.innerText('.vdet'), /T20/);

    // Entraînement : un 501 en solo, 135 à la 2e volée, laissé sur « SÉANCE FINIE ».
    await go(page, '#/', '.home2');
    await page.click('.space [data-act="space"][data-arg="e"]');
    await page.waitForSelector('.tile3[href="#/stats"]'); // 0.33.0 : la tuile Stats ouvre le menu
    // Lot D3 : l'accueil Entraînement ne garde que Stats, Badges, Armurerie, Conseils (plus de Séances ni de Records : tout est dans Stats › Entraînement).
    assert.equal(await page.locator('.tile3').count(), 4);
    assert.equal(await page.locator('.tile3[href="#/seances"], .tile3[href="#/records/e"], .tile3[href="#/stats/entrainement"]').count(), 0);
    for (const h of ['#/armurerie', '#/conseils']) assert.equal(await page.locator(`.tile3[href="${h}"]`).count(), 1, h);
    await go(page, '#/entrainement', '.trhub');
    await page.click('[data-act="tr-sheet"][data-arg="x01"]');
    await page.click('[data-act="tr-game"][data-arg="start|301"]');
    await page.click('[data-act="tr-game"][data-arg="out|single"]');
    await page.click('[data-act="tr-start"][data-arg="x01"]');
    await page.waitForSelector('.game.trgame');
    for (const [k, z] of [['5', 'in'], ['20', 'in'], ['1', 'in'], ['5', 't'], ['20', 't'], ['20', 't'], ['20', 't'], ['20', 't'], ['20', 'in']]) await trKey(page, k, z);
    await page.waitForSelector('.trend');
    await settle(page);

    // Stats › Entraînement › Parties solo (lot D3, ex-tableau en tuiles et Records d'entraînement) : la meilleure volée (140) ouvre sa fiche ;
    // la 2e volée (135) est dans la fiche, parmi les meilleures volées.
    await go(page, '#/', '.home2');
    await page.click('.tile3[href="#/stats"]');
    await page.click('.sx-entry.train');
    await page.waitForSelector('.sx-entry.solo');
    await page.click('.sx-entry.solo');
    await page.waitForSelector('.sxe[data-space="parties-solo"] .ktile[data-k="bestVisit"]');
    assert.match(await page.innerText('.ktile[data-k="bestVisit"] b'), /140/, 'la meilleure volée de la séance (T20 T20 S20 = 140 à la 3e volée)');
    await page.click('.ktile[data-k="bestVisit"]');
    await page.waitForSelector('.kfiche .klist');
    const v135 = page.locator('.klist a', { hasText: 'T5 T20 T20' });
    assert.match(await v135.innerText(), /135/);
    await v135.click();
    // La séance (encore ouverte) mène à l'écran de fin ; une fois rangée, le détail s'ouvre sur la volée.
    await go(page, '#/entrainement/fin', '[data-act="tr-finish"]');
    await page.click('[data-act="tr-finish"]');
    await page.waitForSelector('.trhub');
    await go(page, '#/stats/entrainement/parties', '.ktile[data-k="bestVisit"]');
    await page.click('.ktile[data-k="bestVisit"]');
    await page.click('.klist a:has-text("T5 T20 T20")');
    await page.waitForSelector('.tvol li.sel');
    assert.match(page.url(), /#\/entrainement\/seance\/[^/]+\/v2$/);
    assert.match(await page.innerText('.trvsel'), /135/);
    // Les anciennes adresses du tableau et des records d'entraînement mènent à Stats › Entraînement.
    for (const old of ['#/tableau/e', '#/tableau/e/x/volees', '#/records/e']) {
      await go(page, '#/', '.home2');
      await go(page, old, '.sx-entry.ex');
      assert.equal(await page.evaluate(() => location.hash), '#/stats/entrainement', old);
    }

    // En ligne (demande de Guillaume) : amis connectés, hors ligne, profils locaux.
    await go(page, '#/enligne', '.online');
    assert.match(await page.innerText('.online'), /AMIS[\s\S]*Aucun ami pour l'instant/i);
    assert.equal(await page.locator('.onplayers a.frmain').count(), 2, 'les deux profils du téléphone');
    // Historique des séances : la séance du jour, qui ouvre son détail.
    await go(page, '#/seances', '.hlist');
    assert.equal(await page.locator('.hlist a.srow').count(), 1);
    assert.match(await page.innerText('.hlist a.srow'), /X01 solo/);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await srv.close();
  }
});
