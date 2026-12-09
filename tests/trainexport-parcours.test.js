// Lot D3 (0.29.0) : les exports de l'entraînement (FEUILLE À PARTAGER, EXPORT POUR UNE IA) sont dans le bloc replié « Exporter » de
// Stats › Entraînement › Exercices (maquette : saison fictive) ; contenu inchangé, mêmes filtres que l'écran. Playwright (sauté s'il est absent).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { show } from '../tools/lib/layout.mjs';
import { COACH_PROMPT } from '../src/engine/aiexport.js';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';

test('Stats › Entraînement › Exercices : bloc « Exporter » (feuille à partager, export pour une IA)', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 410, height: 914 }, reducedMotion: 'reduce', acceptDownloads: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`${srv.url}?maquette#/sommaire`);
    await page.waitForFunction(() => window.__strela);
    await show(page, { scene: 'stats-exercices' });
    await page.waitForSelector('.sxe[data-space="exercices"] [data-fold="se-export"]');
    assert.equal(await page.locator('[data-fold="se-export"] [data-act="tx-export"]').count(), 2, 'deux boutons');
    await page.click('[data-fold="se-export"] [data-act="sx-fold"]');
    // EXPORT POUR UNE IA : un fichier texte, la consigne en tête, les chiffres du joueur sur la période de l'écran.
    await page.click('[data-act="tx-export"][data-arg="ai"]');
    const [ai] = await Promise.all([page.waitForEvent('download'), page.click('[data-act="tx-ai"][data-arg="share"]')]);
    assert.match(ai.suggestedFilename(), /^strela-analyse-\d{8}-\d{4}\.md$/);
    const text = readFileSync(await ai.path(), 'utf8');
    assert.ok(text.includes(COACH_PROMPT.split('\n')[0]), 'la consigne pour l\'IA');
    assert.match(text, /- Période : toute la période/);
    assert.match(text, /## Entraînement : résumé/);
    assert.match(text, /- Séances \(journées d'entraînement\) : \d+ ; exercices et parties solo enregistrés : \d+ ; fléchettes : \d+/);
    // FEUILLE À PARTAGER : une feuille A4 en PDF.
    await page.click('[data-act="tx-export"][data-arg="sheet"]');
    const [pdf] = await Promise.all([page.waitForEvent('download'), page.click('[data-act="tx-sheet"][data-arg="pdf"]')]);
    assert.match(pdf.suggestedFilename(), /^strela-entrainement-\d{8}-\d{4}\.pdf$/);
    assert.equal(readFileSync(await pdf.path()).subarray(0, 5).toString(), '%PDF-');
    // Les filtres de l'écran valent pour l'export : sur 30 jours, la période du fichier le dit.
    await show(page, { scene: 'stats-exercices-filtre' });
    await page.click('[data-act="sf-apply"]'); // la scène ouvre la feuille FILTRES (30 jours, groupement)
    await page.waitForSelector('[data-fold="se-export"]');
    await page.click('[data-fold="se-export"] [data-act="sx-fold"]');
    await page.click('[data-act="tx-export"][data-arg="ai"]');
    const [ai2] = await Promise.all([page.waitForEvent('download'), page.click('[data-act="tx-ai"][data-arg="share"]')]);
    assert.match(readFileSync(await ai2.path(), 'utf8'), /- Période : 30 jours/);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
