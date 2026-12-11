// Clôture automatique, 3e revue (0.27.5) : soirée de Cricket terminable, partie-coquille non comptée, RÉESSAYER gardé.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, readDb, settle, createPlayer } from '../tools/lib/app.mjs';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';

async function boot(srv) {
  const browser = await pw.chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 410, height: 914 } })).newPage();
  await openApp(page, srv.url);
  await createPlayer(page, 'Moi'); await createPlayer(page, 'Ami'); await settle(page);
  const db = await readDb(page);
  return { browser, page, ids: ['Moi', 'Ami'].map(n => db.players.find(p => p.name === n).id) };
}

test('B1 : soirée de Cricket : TERMINER garde les verres au registre de la soirée, rien n\'est perdu (0.35.0)', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page, ids: [a, b] } = await boot(srv);
  try {
    const out = await page.evaluate(async ([a, b]) => {
      const s = await import('/src/ui/store.js');
      const sid = s.startSoiree([a, b]).id;
      s.soireeAddDrink(a, Date.now(), false);
      s.startCricket({ players: [a, b], ckMode: 'points', legsToWin: 1, shuffle: false });
      const inCk = s.store.ck.soiree === sid;
      const r1 = s.endSoiree();
      return { blocked: !!(r1 && r1.blocked), soiree: !!s.store.soiree, inCk, left: s.soireeDrinkTotal(sid).units, inGame: s.store.ck && s.store.ck.drinks && s.store.ck.drinks[a] ? s.store.ck.drinks[a].length : 0 };
    }, [a, b]);
    assert.equal(out.blocked, false);
    assert.equal(out.soiree, false);
    // 0.35.0 : le verre n'a pas disparu : il reste au registre de la soirée (rien n'est déplacé dans le Cricket) ; le Cricket est de la soirée.
    assert.equal(out.left, 1);
    assert.equal(out.inGame, 0);
    assert.equal(out.inCk, true);
  } finally { await browser.close(); await srv.close(); }
});

test('I1 : partie à 0 fléchette rangée pour ses verres : ni comptée, ni envoyée, verres gardés', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page, ids: [a, b] } = await boot(srv);
  try {
    const out = await page.evaluate(async ([a, b]) => {
      const s = await import('/src/ui/store.js');
      const { playerStats } = await import('/src/engine/stats.js');
      const { ownRecords } = await import('/src/ui/gamesync.js');
      // Une vraie partie abandonnée AVEC fléchettes : toujours comptée.
      s.startGame({ players: [a, b], startScore: 301, outMode: 'double', legsToWin: 1, shuffle: false });
      s.store.current.darts.push({ segment: 20, multiplier: 3 });
      s.archiveCurrent(true);
      const before = { a: playerStats(s.store.games, a).played, b: playerStats(s.store.games, b).played, sent: ownRecords().length };
      s.startGame({ players: [a, b], startScore: 301, outMode: 'double', legsToWin: 1, shuffle: false });
      s.addDrink(a, Date.now(), false);
      s.archiveCurrent(true);
      const sh = s.store.games.find(g => !g.darts.length);
      return { before, n: s.store.games.length, shell: !!sh, drinks: sh && sh.drinks && sh.drinks[a] ? sh.drinks[a].length : 0,
        a: playerStats(s.store.games, a).played, b: playerStats(s.store.games, b).played, ab: playerStats(s.store.games, b).abandoned, sent: ownRecords().length };
    }, [a, b]);
    assert.equal(out.before.a, 1); assert.equal(out.before.b, 1, 'abandon avec fléchettes : compté comme avant');
    assert.equal(out.shell, true); assert.equal(out.drinks, 1);
    assert.equal(out.a, 1); assert.equal(out.b, 1); assert.equal(out.ab, 1);
    assert.equal(out.sent, out.before.sent, 'la coquille n\'est pas envoyée aux amis');
  } finally { await browser.close(); await srv.close(); }
});

test('I2 : après un échec d\'écriture puis une petite écriture réussie, RÉESSAYER reste proposé', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const { browser, page, ids: [a, b] } = await boot(srv);
  try {
    await page.evaluate(async ([a, b]) => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...x) { if (window.__fail && this.name === 'games') throw new DOMException('plein', 'QuotaExceededError'); return put.apply(this, x); };
      const s = await import('/src/ui/store.js');
      s.startGame({ players: [a, b], startScore: 301, outMode: 'double', legsToWin: 1, shuffle: false });
      window.__fail = true;
      s.store.current.darts.push({ segment: 19, multiplier: 3 }); s.saveCurrent();
    }, [a, b]);
    await settle(page);
    await page.evaluate(async () => { const s = await import('/src/ui/store.js'); s.saveSetting('heatScale', 'x'); });
    await settle(page);
    await page.evaluate(() => { location.hash = '#/reglages'; });
    await page.waitForSelector('[data-act="issue-retry"]', { timeout: 5000 });
  } finally { await browser.close(); await srv.close(); }
});
