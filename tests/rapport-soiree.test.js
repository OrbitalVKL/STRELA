// Rapport d'une soirée en 4 feuilles (lot 7.8, version 0.8.0 ; 0.11.1 : feuille D ; Playwright, sauté s'il est absent) : les feuilles A4 sont
// dessinées avec les vrais avatars (pictogrammes chargés), l'aperçu les montre à l'écran, le PDF a 4 pages, et une
// « soirée » regroupée sur plusieurs jours se dessine aussi (axe par partie au lieu de l'heure).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { show } from '../tools/lib/layout.mjs';

const pw = await loadPlaywright();

test('rapport de soirée : 4 feuilles A4 (D : chiffres, défis, badges), aperçu, PDF de 4 pages, soirée sur plusieurs jours', { skip: !pw && 'Playwright absent', timeout: 120e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 410, height: 900 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`${srv.url}?maquette#/sommaire`);
    await page.waitForFunction(() => window.__strela);
    await show(page, { scene: 'v78-soiree-dash' });
    const info = await page.evaluate(async () => {
      const mod = await import('/src/ui/screens/v2/soireedash.js');
      const r = await mod.reportPages('s1');
      return { n: r.pages.length, sizes: r.pages.map(c => [c.width, c.height]), rows: r.m.rows.length, defis: r.m.defiList.length };
    });
    assert.equal(info.n, 4);
    assert.deepEqual(info.sizes, [[1240, 1754], [1240, 1754], [1240, 1754], [1240, 1754]]);
    assert.ok(info.defis > 0, 'la soirée fictive a des défis (feuille D)');
    // 0.8.1 : un joueur touché sur le tableau de bord ouvre ses stats (0.24.0 : son profil), dont le retour revient au
    // tableau de bord (même après être passé à un autre onglet) ; les explications sont derrière (i).
    await page.waitForSelector('.dash2');
    // 0.28.0 : blocs repliés avec une ligne de résumé ; « Joueurs » est ouvert d'office, le reste fermé (contenu masqué).
    assert.equal(await page.locator('.dash2 [data-fold="dash-hl"] .fold-body').isHidden(), true, 'faits marquants repliés');
    assert.ok((await page.locator('.dash2 [data-fold="dash-hl"] .fsm').textContent()).trim().length > 5, 'ligne de résumé');
    assert.equal(await page.locator('.dash2 [data-fold="dash-players"] > .fold-body').isVisible(), true, 'joueurs ouverts');
    await page.click('.podium a >> nth=0');
    await page.waitForSelector('.spx'); // lot C1b : Stats › Parties sur ce joueur
    assert.equal(await page.getAttribute('header.top a.back', 'href'), '#/soiree/s1');
    await page.click('.sx-fbtn'); await page.click('.sx-sheet .sx-x'); // un rendu de plus : le retour reste le tableau de bord
    assert.equal(await page.getAttribute('header.top a.back', 'href'), '#/soiree/s1', 'toujours le tableau de bord');
    await page.click('header.top a.back');
    await page.waitForSelector('.dash2');
    // Aperçu à l'écran (0.11.1 : la section « Rapport à imprimer » est repliée d'office)
    assert.equal(await page.locator('[data-act="dash-preview"]').isHidden(), true, 'section repliée');
    await page.click('[data-act="sx-fold"][data-arg="dash-report"]');
    await page.click('[data-act="dash-preview"]');
    await page.waitForSelector('.dpages img:nth-child(4)', { timeout: 20e3 });
    assert.equal(await page.locator('.dpages img').count(), 4);
    // PDF : 4 pages
    const pdf = await page.evaluate(async () => {
      const { pdfFromJpegs } = await import('/src/ui/sheet.js');
      const mod = await import('/src/ui/screens/v2/soireedash.js');
      const r = await mod.reportPages('s1');
      const bytes = pdfFromJpegs(r.pages.map(c => { const u = c.toDataURL('image/jpeg', 0.8); const b = atob(u.split(',')[1]); const a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return { jpeg: a, w: c.width, h: c.height }; }));
      return new TextDecoder('latin1').decode(bytes.slice(0, 2000));
    });
    assert.match(pdf, /\/Count 4 /);
    // Toutes les parties de la saison regroupées en une « soirée » de plusieurs semaines : rien ne casse.
    const multi = await page.evaluate(async () => {
      const { store } = await import('/src/ui/store.js');
      for (const g of store.games) if (g.soiree) g.soiree = 'tout';
      const mod = await import('/src/ui/screens/v2/soireedash.js');
      const r = await mod.reportPages('tout');
      return { n: r.pages.length, games: r.m.games };
    });
    assert.equal(multi.n, 4);
    assert.ok(multi.games > 20);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await srv.close();
  }
});
