// Lot 9.6 B : stats contextuelles à l'écran (maquette) — chaque mode a ses chiffres, un résumé en clair en tête.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { show } from '../tools/lib/layout.mjs';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';

test('stats contextuelles : X01 solo, exercice à cible, multijoueur', { skip, timeout: 90e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 410, height: 914 }, reducedMotion: 'reduce' })).newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`${srv.url}?maquette#/sommaire`);
    await page.waitForFunction(() => window.__strela);
    const text = async scene => { await show(page, { scene }); return page.innerText('#app'); };

    // X01 en solo : fiche Évolution (flèches, résumé en clair, paliers), pas de précision ni de dérive.
    let t = await text('tr-seance-x01');
    await page.click('[data-act="sx-fold"][data-arg="sd-plus"]'); // lot D2 : l'Évolution est dans un bloc replié
    t = await page.innerText('#app');
    assert.match(t, /ÉVOLUTION/);
    assert.ok(await page.locator('.evl li .evd').count(), 'chiffres comparés (la moyenne est en tuile, plus dans l\'Évolution)');
    assert.match(t, /moins de 20[\s\S]*20 à 39[\s\S]*40 à 59[\s\S]*60 et plus/);
    assert.doesNotMatch(t, /DÉRIVE|Précision · écart/);
    assert.match(t, /MOYENNE DES 9 PREMIÈRES/);
    // Stats du X01 en solo (lot D3 : Stats › Entraînement › Parties solo remplace l'ancien écran) : Évolution séance à séance, chiffres comparés,
    // et la fiche d'un chiffre (les busts) pour sa courbe.
    t = await text('stats-parties-solo-ouvert');
    assert.match(t, /évolution séance à séance/i);
    assert.ok(await page.locator('.sxe .evl li').count(), 'chiffres de l\'Évolution');
    assert.equal(await page.locator('.sxe [data-fold="ss-evo"]').count(), 1, 'bloc Évolution (son résumé en clair est sur sa ligne repliée)');
    assert.match(await page.getAttribute('.sxe .ktile[data-k="busts"]', 'href'), /\/busts\/stats$/, 'la tuile des busts ouvre sa fiche (courbe)');
    // Exercice à cible : comparé, par secteur, dérive ; pas de stats X01.
    t = await text('v96-cible-comparee');
    assert.match(t, /COMPARÉ AUX SÉANCES PRÉCÉDENTES/);
    assert.match(t, /DÉRIVE/);
    assert.match(t, /Hors cible : /);
    assert.doesNotMatch(t, /ÉVOLUTION|Busts/);
    // Multijoueur (lot C4b : Stats › Parties) : résumé de tendance, face à mes amis ; la forme du soir est la tuile « dernière séance
    // ▲ / ▼ contre l'habitude » (un chiffre une seule fois par écran : plus de ligne « Forme du soir » à part).
    t = await text('v96-profil-face');
    assert.ok(await page.locator('.evsum').count());
    assert.doesNotMatch(t, /FORME DU SOIR/);
    assert.match(t, /dernière séance/i);
    assert.match(t, /FACE À MES AMIS/);
    assert.equal(await page.locator('.vstab thead th').count(), 2, 'colonne de titres et un ami (le joueur affiché est dans les tuiles)');
    t = await text('v78-soiree-dash-tout');
    assert.match(t, /forme du soir [▲▼=]/);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await srv.close();
  }
});
