// Lot C4a (0.28.0) : la soirée parle comme les Stats. Moteur : les valeurs des rangées sont celles de playerStats /
// x01Indicators / cricketIndicators sur les mêmes parties, le Cricket est compté (classement, parties listées, rapport).
// Écran (Playwright, sauté s'il est absent) : chaque libellé de chiffre est celui du glossaire, aucun chiffre n'apparaît
// deux fois (même indicateur, même joueur), le Cricket de la soirée est listé et compté, six chiffres au plus par joueur au
// premier niveau, aucune carte ne dépasse l'écran.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { g1, g2, g3, ck1, ck2 } from './stats-reference.fixtures.js';
import { playerStats } from '../src/engine/stats.js';
import { x01Indicators, x01Sources, cricketIndicators, cricketSources } from '../src/engine/indicators.js';
import { cricketPlayerStats } from '../src/engine/cricket.js';
import { rankPlayers } from '../src/engine/ranking.js';
import { soireeModel, soireeCricketGames } from '../src/engine/soiree.js';
import { GLOSSARY, label, shortLabel } from '../src/engine/glossary.js';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { show } from '../tools/lib/layout.mjs';

const pw = await loadPlaywright();

test('valeurs de la soirée = playerStats / x01Indicators sur les mêmes parties', () => {
  const games = [g1, g2, g3];
  const m = soireeModel(games, id => id, [ck1, ck2]);
  for (const r of m.rows) {
    const s = playerStats(games, r.id);
    const ind = x01Indicators(x01Sources('p', { games }, r.id), r.id);
    assert.equal(r.average, s.average, `${r.id} moyenne`);
    assert.equal(r.first9, s.first9);
    assert.equal(r.busts, s.busts);
    assert.equal(r.tons, s.ton + s.ton40 + s.max);
    assert.equal(r.doubleHitRate, s.doubleHitRate);
    assert.equal(r.checkoutRate, s.checkoutRate);
    assert.equal(r.tripleRate, s.tripleRate);
    assert.equal(r.best, s.bestVisit);
    assert.equal(r.worst, s.worstVisit);
    assert.equal(r.bestFinish, s.bestFinish);
    assert.equal(r.bulls, ind.bulls);
    assert.equal(r.misses, s.segments.miss);
    assert.equal(r.shortestLeg, ind.shortestLeg ? ind.shortestLeg.value : null);
    const c = cricketPlayerStats([ck1, ck2], r.id);
    const ci = cricketIndicators(cricketSources('p', { ckGames: [ck1, ck2] }, r.id), r.id);
    assert.equal(r.ck.mpr, ci.mpr); assert.equal(r.ck.marks, ci.marks); assert.equal(r.ck.played, c.played);
  }
});

test('le Cricket de la soirée est compté : classement, parties listées, chronologie', () => {
  const games = [g1, g2];
  const m = soireeModel(games, id => id, [ck1]);
  assert.equal(m.games, 3, 'trois parties : deux X01 et un Cricket');
  assert.equal(m.ckGames, 1);
  assert.deepEqual(m.ranking.map(r => [r.id, r.won]), rankPlayers(games, [ck1]).map(r => [r.id, r.won]));
  assert.deepEqual(m.rows.map(r => r.id), m.ranking.map(r => r.id), 'rangées dans l\'ordre du classement');
  assert.deepEqual(m.rows.map(r => r.won), m.ranking.map(r => r.won), 'victoires = X01 + Cricket');
  const ck = m.list.find(x => x.id === 'ck1');
  assert.equal(ck.kind, 'cricket'); assert.equal(ck.winner, 'A');
  assert.equal(m.timeline.find(t => t.id === 'ck1').kind, 'cricket');
  assert.deepEqual(m.timeline.map(t => t.n), [1, 2, 3], 'numéros dans l\'ordre du soir');
  assert.equal(m.rows.find(r => r.id === 'A').ck.played, 1);
  // sans Cricket : rien ne change
  assert.equal(soireeModel(games, id => id).games, 2);
});

test('parties de Cricket d\'une soirée : rattachées par le temps, sans les autres soirées ni les amis', () => {
  const on = { config: { players: ['A', 'B'] }, darts: [{ segment: 20, multiplier: 1 }] };
  const x = [{ id: 'x1', startedAt: 1000, endedAt: 2000, ...on }, { id: 'x2', startedAt: 5000, endedAt: 6000, ...on }];
  const ck = t => ({ id: `c${t}`, startedAt: t, ...on });
  const day = 3600e3;
  const list = [ck(500), ck(1500), ck(7000), { ...ck(7500), owner: 'ami' }, ck(7000 + 7 * day), ck(7000 + 20 * day)];
  // c500 : avant la première partie, à moins de six heures (0.28.1) ; c7000 + 7 h et plus : plus de la soirée.
  assert.deepEqual(soireeCricketGames(x, list).map(g => g.id), ['c500', 'c1500', 'c7000'], 'après six heures sans activité : plus de la soirée');
  // une autre soirée qui commence plus tard borne la première
  assert.deepEqual(soireeCricketGames(x, list, [7200]).map(g => g.id), ['c500', 'c1500', 'c7000']);
  assert.deepEqual(soireeCricketGames(x, list, [], 900).map(g => g.id), ['c1500', 'c7000'], 'rien avant la fin de la soirée précédente');
});

test('écran : libellés du glossaire, un chiffre une seule fois, Cricket listé, six chiffres au premier niveau', { skip: !pw && 'Playwright absent', timeout: 120e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 410, height: 914 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`${srv.url}?maquette#/sommaire`);
    await page.waitForFunction(() => window.__strela);
    await show(page, { scene: 'v78-soiree-dash' });
    await page.waitForSelector('.dash2');
    // Premier niveau : au plus six chiffres par joueur, tous visibles ; les autres derrière « Tous les chiffres ».
    const first = await page.$$eval('.pcards > li', lis => lis.map(li => ({ shown: [...li.querySelectorAll(':scope > .pks .pk')].length,
      hidden: [...li.querySelectorAll('.fold-body .pk')].filter(e => e.offsetParent === null).length })));
    assert.ok(first.length >= 3);
    for (const f of first) { assert.ok(f.shown <= 6, `au plus six chiffres (${f.shown})`); assert.ok(f.hidden > 0, 'le reste est replié'); }
    // Un Cricket joué pendant la soirée.
    await page.evaluate(async ({ ck1 }) => {
      const { store } = await import('/src/ui/store.js');
      const ids = store.games.find(g => g.soiree === 's1').config.players;
      const last = Math.max(...store.games.filter(g => g.soiree === 's1').map(g => g.startedAt));
      store.ckGames.push({ ...ck1, id: 'ck-soiree', soiree: 's1', startedAt: last + 60000, endedAt: last + 600000, config: { ...ck1.config, players: ids.slice(0, 2) } });
      const dash = await import('/src/ui/screens/v2/soireedash.js');
      const sf = await import('/src/ui/statsui.js');
      dash.presetDashFolds({ all: true });
      for (const id of ids) sf.openFold(`dash-p-${id}`);
      (await import('/src/ui/nav.js')).refresh();
    }, { ck1 });
    await page.waitForSelector('.dash2 [data-ind="mpr"]');
    const seen = await page.$$eval('.dash2 [data-ind]', els => els.filter(e => e.offsetParent !== null).map(e => ({ ind: e.dataset.ind, who: e.dataset.who,
      text: (e.querySelector('small') || e).textContent.replace(/\s+/g, ' ').trim(), cls: e.className })));
    // Une seule fois : même indicateur, même joueur.
    const keys = new Set();
    for (const s of seen) { const k = `${s.ind}|${s.who}`; assert.ok(!keys.has(k), `« ${s.ind} » de ${s.who} apparaît deux fois`); keys.add(k); }
    // Libellés : ceux du glossaire.
    let checked = 0;
    for (const s of seen) {
      if (!GLOSSARY[s.ind] || !s.cls.includes('pk')) continue; // les cases de chiffres seulement
      assert.ok([label(s.ind), shortLabel(s.ind)].includes(s.text), `libellé de ${s.ind} : « ${s.text} »`);
      checked += 1;
    }
    assert.ok(checked > 20, 'des libellés ont été comparés');
    // Cricket : bloc, case MPR du glossaire, partie listée.
    assert.ok(await page.locator('.dash2 [data-ind="mpr"]').count() >= 2, 'MPR des joueurs du Cricket');
    // Par son lien : la maquette peut avoir un autre Cricket du même soir selon l'heure (données datées depuis maintenant).
    assert.equal(await page.locator('.dash2 a.hrow[href="#/cricket/partie/ck-soiree"]').count(), 1, 'la partie de Cricket est listée');
    // Aucune carte ne dépasse l'écran.
    const over = await page.evaluate(() => [...document.querySelectorAll('.dash2 .pcards li, .dash2 .sx-fold')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).length);
    assert.equal(over, 0);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
