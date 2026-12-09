// Lot C4b (0.28.0) : « un indicateur n'apparaît qu'une fois par écran » — étendu à Stats › Parties (tous blocs ouverts), au profil
// (Résumé et Badges) et à l'accueil (les deux espaces). Pour chaque écran : toutes les paires (libellé, valeur) écrites en tuile,
// en chiffre ou en médaille, sans doublon ; sur l'accueil, aucune tuile deux fois et aucun chiffre. Playwright (sauté s'il est absent),
// données fictives d'une saison de 14 soirées (maquette).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { show } from '../tools/lib/layout.mjs';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';

/** Paires « libellé | valeur » des éléments de chiffre d'un écran (le libellé est le premier <small>, la valeur le premier <b>). */
const pairs = (page, sel) => page.$$eval(sel, els => els.map(e => {
  const l = e.querySelector('small, .rl'); const v = e.querySelector('b');
  return `${l ? l.innerText.trim().toLowerCase() : ''} | ${v ? v.innerText.trim() : ''}`;
}));
const noDup = (list, what) => assert.equal(new Set(list).size, list.length, `${what} : paire répétée ${list.filter((x, i) => list.indexOf(x) !== i).join(' ; ')}`);
const openAllFolds = page => page.evaluate(() => { for (let i = 0; i < 4; i++) for (const b of document.querySelectorAll('.spx .fold.fs[aria-expanded="false"]')) b.click(); });

test('un indicateur une seule fois par écran : Stats › Parties, profil, accueil', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 410, height: 914 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`${srv.url}?maquette#/sommaire`);
    await page.waitForFunction(() => window.__strela);

    // Stats › Parties : tous les blocs repliés ouverts, tuiles + chiffres des blocs + records.
    await show(page, { scene: 'stats-parties' });
    await page.waitForSelector('.spx[data-player]');
    await openAllFolds(page);
    const sp = await pairs(page, '.spx .kpi, .spx .ktile, .spx-recs li');
    assert.ok(sp.length > 25, `${sp.length} paires`);
    noDup(sp, 'Stats › Parties');
    // Le bloc Records ne reprend pas ce que les tuiles et les blocs Score / Finition donnent.
    assert.doesNotMatch((await page.$$eval('.spx-recs li', a => a.map(e => e.innerText).join(' '))), /Meilleure volée|Plus grosse finition|Manche la plus courte/);
    // « Toutes les parties » : un seul accès à l'historique complet.
    assert.equal(await page.locator('.spx a[href="#/historique"]').count(), 1);

    // Avec un ami présent (0.28.1) : le tableau « Face à mes amis » ne reprend ni la colonne du joueur affiché (ses chiffres sont
    // dans les tuiles), ni un taux de victoire différent de celui des tuiles ; la courbe ne donne pas une moyenne de moyennes.
    await page.evaluate(async () => { const s = await import('/src/ui/store.js'); s.store.players.find(p => p.id === 'p2').friend = true; window.__strela.render(); });
    await page.waitForSelector('.spx[data-player]');
    await openAllFolds(page);
    const shown = await page.$eval('.spx', e => e.dataset.player);
    const shownName = await page.evaluate(async id => (await import('/src/ui/store.js')).playerById(id).name, shown);
    const heads = await page.$$eval('.spx .vstab thead th', a => a.map(e => e.innerText.trim()).filter(Boolean));
    assert.ok(heads.length >= 1, 'un ami dans le tableau');
    assert.ok(!heads.includes(shownName), 'le joueur affiché n\'a pas de colonne : ses chiffres sont dans les tuiles');
    const friendId = 'p2';
    const expected = await page.evaluate(async id => {
      const { store } = await import('/src/ui/store.js'); const { rankPlayers } = await import('/src/engine/ranking.js');
      const r = rankPlayers(store.games, store.ckGames).find(x => x.id === id); return r && r.winRate !== null ? `${Math.round(r.winRate * 100)} %` : null;
    }, friendId);
    const vsWin = await page.$eval('.spx .vstab tr[data-k="winRate"] td', e => e.innerText.replace(/\s+/g, ' ').trim().split(' ').slice(0, 2).join(' '));
    assert.equal(vsWin, expected, 'taux de victoire de l\'ami : X01 et Cricket ensemble, comme les tuiles');
    assert.equal(await page.locator('.spx .chlegend .lg-mean').count(), 0, 'plus de « moyenne » de la courbe (≠ tuile)');
    noDup(await pairs(page, '.spx .kpi, .spx .ktile, .spx-recs li'), 'Stats › Parties avec un ami, tous blocs ouverts');

    // Stats › Entraînement › Exercices (lot D1) : tuiles et chiffres de tous les blocs ouverts, aucune paire en double.
    await show(page, { scene: 'stats-exercices' });
    await page.waitForSelector('.sxe[data-space="exercices"] [data-block="derniere"]');
    await page.evaluate(() => { for (let i = 0; i < 4; i++) for (const b of document.querySelectorAll('.sxe [data-act="sx-fold"]')) if (b.getAttribute('aria-expanded') !== 'true' && b.getAttribute('aria-pressed') !== 'true') b.click(); });
    const se = await pairs(page, '.sxe .kpi, .sxe .ktile');
    assert.ok(se.length >= 8, `${se.length} paires`);
    noDup(se, 'Stats › Entraînement › Exercices');
    // Lot D3 : les exports (bloc « Exporter ») et les records (colonne « Meilleure » avec sa date) sont ici, plus à part.
    assert.equal(await page.locator('.sxe [data-fold="se-export"] [data-act="tx-export"]').count(), 2, 'FEUILLE À PARTAGER et EXPORT POUR UNE IA');
    assert.ok(await page.locator('.sxe [data-fold="se-best"] a[href^="#/entrainement/seance/"]').count() >= 1, 'chaque meilleure valeur ouvre sa séance');

    // Parties solo (lot D2), X01 puis Cricket : tous blocs ouverts, aucune paire en double ni précision en cm.
    for (const scene of ['stats-parties-solo-ouvert', 'stats-parties-solo-cricket']) {
      await show(page, { scene });
      await page.waitForSelector('.sxe[data-space="parties-solo"]');
      await page.evaluate(() => { for (let i = 0; i < 4; i++) for (const b of document.querySelectorAll('.sxe [data-act="sx-fold"]')) if (b.getAttribute('aria-expanded') !== 'true' && b.getAttribute('aria-pressed') !== 'true') b.click(); });
      const sol = await pairs(page, '.sxe .kpi, .sxe .ktile, .sxe .spx-recs li');
      assert.ok(sol.length >= 4, `${scene} : ${sol.length} paires`);
      noDup(sol, `Parties solo (${scene})`);
      // Lot D3 : Records (ex-Records d'entraînement) : ce que les tuiles ne donnent pas, chacun avec sa date.
      assert.equal(await page.locator('.sxe [data-fold="ss-records"]').count(), 1, `${scene} : bloc Records`);
      const recText = await page.$$eval('.sxe .spx-recs li', a => a.map(e => e.innerText).join(' '));
      assert.doesNotMatch(recText, /Meilleure volée/, `${scene} : la meilleure volée est une tuile`);
      assert.ok(await page.locator('.sxe .spx-recs li small').count() >= 1, `${scene} : chaque record a sa date`);
      assert.ok(!/précision|groupement/i.test(await page.innerText('.sxe')), `${scene} : pas de précision`);
    }

    // Profil : Résumé (niveau, badges), puis la vitrine des badges (médailles, familles) : aucune paire en double.
    await show(page, { scene: 'v24-profil' });
    await page.waitForSelector('.profile .presume');
    const resume = await pairs(page, '.pmini > div');
    noDup(resume, 'profil › Résumé');
    assert.ok(resume.length >= 1);
    assert.equal(await page.locator('.ptabs a').count(), 2, 'onglets Résumé et Badges seulement (plus d\'onglet Entraînement, lot D3)');
    assert.equal(await page.locator('.presume .vrecs, .presume .vlist, .presume .h2h').count(), 0, 'les chiffres de parties ne sont plus au profil');
    assert.equal(await page.locator('.presume a[href^="#/stats/parties/"]').count(), 1, 'un seul raccourci vers Stats › Parties');
    await show(page, { scene: 'v24-profil-badges' });
    await page.waitForSelector('.medals');
    noDup([...(await pairs(page, '.medals > div')), ...(await pairs(page, '.pbadges .pfam li'))], 'profil › Badges');

    // Accueil, deux espaces : chaque tuile une fois, aucun chiffre de stats (« le minimum d'infos »).
    for (const scene of ['v26-accueil', 'v26-accueil-entr']) {
      await show(page, { scene });
      await page.waitForSelector('.home2 .tiles3');
      const hrefs = await page.$$eval('.tile3', a => a.map(x => x.getAttribute('href')));
      assert.equal(new Set(hrefs).size, hrefs.length, `${scene} : tuile répétée`);
      const labels = await page.$$eval('.tile3 b', a => a.map(x => x.innerText.trim().toLowerCase()));
      assert.equal(new Set(labels).size, labels.length, `${scene} : libellé répété`);
      assert.equal(await page.locator('.home2 .kpi, .home2 .ktile').count(), 0, `${scene} : pas de chiffre de stats`);
      if (scene === 'v26-accueil-entr') {
        // Lot D3 : S'ENTRAÎNER, Stats › Entraînement, Badges, Armurerie, Conseils ; plus de Séances ni de Records à l'accueil.
        assert.equal(await page.locator('.home2 .tile3').count(), 4, 'quatre tuiles');
        assert.ok(hrefs.includes('#/stats/entrainement') && hrefs.includes('#/armurerie') && hrefs.includes('#/conseils'), hrefs.join(' '));
        assert.ok(!hrefs.includes('#/seances') && !hrefs.some(h => /^#\/records/.test(h)) && !hrefs.some(h => /^#\/tableau/.test(h)), 'plus de stats en doublon');
      }
      if (scene === 'v26-accueil') assert.ok(!hrefs.includes('#/historique') && !hrefs.includes('#/seances'), 'Historique et Séances ne sont plus à l\'accueil des Parties');
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
