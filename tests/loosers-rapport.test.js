// 0.36.0 : le rapport et les Stats après relecture (Playwright, sauté s'il est absent) :
//  A : un joueur qui boit sans jouer a son nom (pas de « ? ») dans le rapport et le résumé ;
//  B : la feuille 2 avec 8 joueurs et tous les jeux garde tout son texte au-dessus du pied de page ;
//  F : Stats › « Au fil des verres » donne les mêmes chiffres que le bilan de la soirée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { show } from '../tools/lib/layout.mjs';

const pw = await loadPlaywright();

/** Espionne fillText : { page (canvas), s, y (en px de la feuille) } ; renvoie une fonction pour lire et l'arrêter. */
const SPY = `(() => {
  const proto = CanvasRenderingContext2D.prototype, orig = proto.fillText, log = [], canvases = [];
  proto.fillText = function (s, X, Y, ...r) {
    const t = this.getTransform();
    let k = canvases.indexOf(this.canvas); if (k < 0) { canvases.push(this.canvas); k = canvases.length - 1; }
    log.push({ page: k, s: String(s), y: t.b * X + t.d * Y + t.f });
    return orig.call(this, s, X, Y, ...r);
  };
  window.__spy = { log, reset() { log.length = 0; canvases.length = 0; }, stop() { proto.fillText = orig; } };
})()`;

async function open(scene) {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  const page = await browser.newPage({ viewport: { width: 410, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${srv.url}?maquette#/sommaire`);
  await page.waitForFunction(() => window.__strela);
  await show(page, { scene });
  return { srv, browser, page, errors, close: async () => { await browser.close(); await srv.close(); } };
}

test('A : le joueur qui a bu sans jouer a son nom dans le rapport et le résumé', { skip: !pw && 'Playwright absent', timeout: 120e3 }, async () => {
  const t = await open('forme-dash');
  try {
    const r = await t.page.evaluate(async SPY_ => {
      eval(SPY_);
      const { store } = await import('/src/ui/store.js');
      const mod = await import('/src/ui/screens/v2/soireedash.js');
      const base = await mod.reportPages('s1');
      const playing = new Set(base.m.rows.map(x => x.id));
      const other = store.players.find(p => !playing.has(p.id) && !p.archived);
      store.soirees = { ...store.soirees, s1: { drinks: [...store.soirees.s1.drinks, { p: other.id, t: base.m.start + 1000 }] } };
      window.__spy.log.length = 0;
      const rep = await mod.reportPages('s1');
      const sum = await mod.summaryCanvas('s1');
      const texts = window.__spy.log.map(x => x.s);
      window.__spy.stop();
      return { name: other.name, drinkIds: rep.m.drinkRows.map(x => x.id), other: other.id, texts, n: rep.pages.length, sum: !!sum };
    }, SPY);
    assert.ok(r.drinkIds.includes(r.other), 'il est bien dans les buveurs de la soirée');
    assert.ok(r.texts.some(s => s.toUpperCase() === r.name.toUpperCase()), `son nom est écrit (${r.name})`);
    assert.ok(!r.texts.includes('?') && !r.texts.some(s => s.toUpperCase() === '?'), 'jamais de ligne « ? »');
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('B : feuille 2 avec 8 joueurs, X01 avec défis, Cricket, Killer, exercice et 3 verres chacun : rien sous le pied de page', { skip: !pw && 'Playwright absent', timeout: 120e3 }, async () => {
  const t = await open('bilan-tous-jeux');
  try {
    const r = await t.page.evaluate(async SPY_ => {
      eval(SPY_);
      const mod = await import('/src/ui/screens/v2/soireedash.js');
      const rep = await mod.reportPages('s1');
      const { drawSoireeReport } = await import('/src/ui/soireereport.js');
      const { formVerdict } = await import('/src/engine/alcohol.js');
      const m = rep.m;
      const by = Object.assign({}, ...m.rows.map(x => x.by));
      const ids = Array.from({ length: 8 }, (_, i) => `z${i + 1}`);
      const lv = (n, avg) => ({ level: n, label: String(n), darts: 9, points: avg * 3, marks: 9, visits: 3, average: avg, mpr: 1.4166 });
      const forms = Object.fromEntries(ids.map((id, i) => [id, { levels: [lv(0, 40), lv(1, 44 + i), lv(2, 38), ...[3, 4, 5].map(k => ({ level: k, darts: 0, average: null }))], best: 1, sober: 40, gain: 4 + i, cricket: { best: i % 2 ? 2 : null, levels: [lv(0, 40), lv(1, 40), lv(2, 40), ...[3, 4, 5].map(k => ({ level: k, darts: 0, mpr: null }))] } }]));
      const m2 = { ...m,
        rows: ids.map((id, i) => ({ ...m.rows[0], id, name: `Joueur ${i + 1}`, by, defisOk: 1, defisKo: 1 })),
        drinkRows: ids.map(id => ({ id, units: 3, tally: { units: 3, glasses: 3, pints: 0, liters: 0.75 } })), drinks: 24, liters: 6,
        levels: forms, formVerdict: formVerdict(forms, ids, {}) };
      m2.totals = { ...m.totals, defis: 8, defisOk: 4 };
      const who = id => ({ name: id.toUpperCase(), initials: 'Z', color: '#555555', img: null });
      window.__spy.reset();
      try { drawSoireeReport(m2, who); } catch (e) { /* la feuille 4 ne connaît pas ces joueurs fictifs : seule la feuille 2 compte */ }
      const log = window.__spy.log.filter(x => x.page === 1);
      window.__spy.stop();
      return { log, K: 1240 / 794, FH: 1123, forme: log.some(x => x.s === 'LA FORME SELON LES VERRES') };
    }, SPY);
    const body = r.log.filter(x => x.s !== 'FEUILLE 2 / 4' && !x.s.includes('SOIRÉE') && Math.abs(x.y - (r.FH - 16) * r.K) > 1);
    const last = Math.max(...body.map(x => x.y));
    assert.ok(last <= (r.FH - 30) * r.K, `le dernier texte (${(last / r.K).toFixed(1)}) reste au-dessus du pied de page (${r.FH - 30})`);
    assert.ok(r.log.some(x => x.s === 'DÉFIS'), 'les défis sont écrits');
    assert.ok(r.forme, 'le bloc forme est là (au pire réduit au verdict)');
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('F : Stats › Au fil des verres donne les mêmes chiffres que le bilan de la soirée (registre compris)', { skip: !pw && 'Playwright absent', timeout: 120e3 }, async () => {
  const t = await open('forme-dash');
  try {
    const r = await t.page.evaluate(async () => {
      const { store, allGames } = await import('/src/ui/store.js');
      const mod = await import('/src/ui/screens/v2/soireedash.js');
      const sb = await import('/src/ui/screens/statsblocks.js');
      const rep = await mod.reportPages('s1');
      const out = [];
      for (const [id, f] of Object.entries(rep.m.levels)) {
        const mine = allGames().filter(g => g.soiree === 's1');
        const lv = sb.drinksLevels(mine, id);
        out.push({ id, soiree: f.levels.map(L => [L.darts, Math.round(L.points)]), stats: lv.levels.map(L => [L.darts, Math.round(L.points)]), best: [f.best, lv.best] });
      }
      return out;
    });
    assert.ok(r.length > 0);
    for (const x of r) { assert.deepEqual(x.stats, x.soiree, `mêmes niveaux pour ${x.id}`); assert.equal(x.best[0], x.best[1]); }
    assert.ok(r.some(x => x.soiree.slice(1).some(([d]) => d > 0)), 'au moins un joueur a des fléchettes après un verre');
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});
