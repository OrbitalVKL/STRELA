// Lot B (revue) : sur le détail d'une séance X01 solo, un libellé du glossaire ne revient jamais deux fois avec une valeur
// différente (ni, ici, deux fois tout court : la tuile prend le pas sur la ligne de l'Évolution). Vraie appli (Playwright,
// sauté s'il est absent). La tuile « Réussite au double de fin » égale le chiffre du moteur (par chance de finir).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, reload, readDb, settle, createPlayer } from '../tools/lib/app.mjs';
import { ds } from './helpers.js';
import { GLOSSARY } from '../src/engine/glossary.js';
import { x01SoloMetrics } from '../src/engine/evolution.js';
import { previousSessions } from '../src/engine/habit.js';
import { cricketPlayerStats } from '../src/engine/cricket.js';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';

const seance = (id, player, at, start, notation) => ({ id, startedAt: at, endedAt: at + 600000, player, setId: null, mode: 'jeu', exercise: 'x01',
  game: { startScore: start, outMode: 'double', legs: 1 }, darts: ds(notation) });
const NOTATION = 'T20 T20 T20  T19 T14 0  0 0 0  D11'; // 301 double : 3 chances de finir, une seule réussie

test('habitude : un X01 solo ne se compare qu\'à un départ égal', () => {
  const rec = seance('c', 'p', 3000, 301, NOTATION);
  const list = [seance('a', 'p', 1000, 501, 'T20 T20 T20'), seance('b', 'p', 2000, 301, 'T20 T20 T20'), { ...seance('o', 'p', 500, 0, 'T20'), game: undefined }];
  assert.deepEqual(previousSessions(list, rec).map(r => r.id), ['b']);
  // sans départ lisible sur la séance : ancien comportement (toutes les séances du même exercice)
  assert.deepEqual(previousSessions(list, { ...rec, game: undefined }).map(r => r.id), ['o', 'a', 'b']);
});

test('détail d\'une séance X01 solo : aucun libellé du glossaire en double, la tuile de finition égale le moteur', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })).newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    await createPlayer(page, 'Moi');
    await settle(page);
    const moi = (await readDb(page)).players.find(p => p.name === 'Moi').id;
    const t0 = Date.now() - 86400000;
    const recs = [seance('x-prev', moi, t0, 301, 'T20 T20 T20  T19 T14 D11'), seance('x-cur', moi, t0 + 3600000, 301, NOTATION)];
    await page.evaluate(([trs, id]) => new Promise((res, rej) => {
      const r = indexedDB.open('strela');
      r.onerror = () => rej(r.error);
      r.onsuccess = () => {
        const tx = r.result.transaction(['trainings', 'settings'], 'readwrite');
        for (const t of trs) tx.objectStore('trainings').put(t);
        const st = tx.objectStore('settings');
        st.get('display').onsuccess = e => { st.put({ ...(e.target.result || {}), profile: id }, 'display'); };
        tx.oncomplete = () => { r.result.close(); res(); };
      };
    }), [recs, moi]);
    await reload(page);
    await page.evaluate(() => { location.hash = '#/entrainement/seance/x-cur'; });
    await page.waitForSelector('.rs-grid .ktile[data-k="checkoutRate"]');

    // Toutes les lignes affichées : tuiles (petit libellé + valeur) et lignes de l'Évolution.
    const rows = await page.evaluate(() => {
      const out = [];
      for (const k of document.querySelectorAll('.kpis .kpi, .rs-grid .ktile')) out.push({ from: 'tuile', label: (k.querySelector('small.kl > span') || k.querySelector('small')).textContent.trim(), value: k.querySelector('b').textContent.replace(/\s+/g, ' ').trim() });
      for (const li of document.querySelectorAll('.evl li')) {
        const s = li.querySelector('span').cloneNode(true);
        s.querySelectorAll('button').forEach(b => b.remove());
        out.push({ from: 'evolution', label: s.textContent.trim(), value: li.querySelector('b').textContent.replace(/\s+/g, ' ').trim() });
      }
      return out;
    });
    const names = new Set(Object.values(GLOSSARY).map(t => t.label));
    const seen = new Map();
    for (const r of rows) {
      if (!names.has(r.label)) continue;
      if (seen.has(r.label)) assert.fail(`« ${r.label} » revient deux fois : ${seen.get(r.label)} puis ${r.value} (${r.from})`);
      seen.set(r.label, r.value);
    }
    for (const l of ['Moyenne / 3 fl.', 'Meilleure volée', 'Busts', 'Réussite au double de fin']) assert.ok(seen.has(l), `la tuile « ${l} » est là`);

    // La tuile de finition est le chiffre du moteur : 1 finition sur 3 chances = 33 %.
    const m = x01SoloMetrics(recs[1]);
    assert.equal(Math.round(m.finRate * 100), 33);
    assert.match(seen.get('Réussite au double de fin'), new RegExp(`^${Math.round(m.finRate * 100)} %`));
    assert.match(seen.get('Réussite au double de fin'), /1\/3$/);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('Cricket : une partie gagnée et une abandonnée donnent « 1 / 1 » (gagnées sur terminées) et 1 abandon', () => {
  const config = { game: 'cricket', mode: 'points', legsToWin: 1, players: ['A', 'B'] };
  const gagnee = { config, darts: ds('T20 T19 T18  S20 0 0  T17 T16 T15  0 0 0  S25 D25'), abandoned: false };
  const abandonnee = { config, darts: ds('T20 T19 T18  S20 0 0'), abandoned: true };
  const c = cricketPlayerStats([gagnee, abandonnee], 'A');
  assert.equal(`${c.won} / ${c.finished}`, '1 / 1');
  assert.equal(c.abandoned, 1);
  assert.equal(c.played, 2);
});
