// Clôture automatique et bandeau « SÉANCE EN COURS » (lot C3, 0.27.4) dans la vraie appli (Playwright, sauté s'il est absent) :
// soirée et séance d'entraînement sans activité depuis 7 h → closes à l'ouverture, fin = dernière activité, message, ROUVRIR ;
// à 5 h → inchangées ; ancien enregistrement sans les champs → rien de clos à l'aveugle ; retour au premier plan ;
// bandeau (accueil, Stats), TERMINER avec confirmation ; rechargements.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, reload, readDb, settle, createPlayer } from '../tools/lib/app.mjs';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';
const H = 3600000;
const T = (segment, multiplier = 1) => ({ segment, multiplier });
const D = (segment, ring = 'in') => ({ segment, multiplier: 1, ring });

/** Remplace parties, séances et soirée de la base (joueurs gardés), puis y met ce qu'on donne. */
const seed = (page, { games = [], trainings = [], soiree = null, notices = null }) => page.evaluate(([g, t, s, n]) => new Promise((res, rej) => {
  const r = indexedDB.open('strela');
  r.onerror = () => rej(r.error);
  r.onsuccess = () => {
    const tx = r.result.transaction(['games', 'trainings', 'settings'], 'readwrite');
    tx.objectStore('games').clear();
    tx.objectStore('trainings').clear();
    const st = tx.objectStore('settings');
    st.delete('soiree'); st.delete('autoclose');
    for (const x of g) tx.objectStore('games').put(x);
    for (const x of t) tx.objectStore('trainings').put(x);
    if (s) st.put(s, 'soiree');
    if (n) st.put(n, 'autoclose');
    tx.oncomplete = () => { r.result.close(); res(); };
  };
}), [games, trainings, soiree, notices]);

const dmOf = (page, ms) => page.evaluate(m => { const d = new Date(m); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`; }, ms);

/** Une soirée dont la dernière activité date de `ago` ms : un verre, une partie close, une partie en cours à moitié jouée. */
function scenario(moi, ami, now, ago) {
  const last = now - ago;
  const cfg = { players: [moi, ami], startScore: 301, outMode: 'double', legsToWin: 1 };
  return {
    last,
    soiree: { id: 's-old', startedAt: now - ago - 2 * H, players: [moi, ami], drinks: { [moi]: [{ t: last - 30 * 60000 }] }, activeAt: last },
    games: [
      { id: 'g-closed', startedAt: now - ago - 90 * 60000, endedAt: now - ago - 45 * 60000, config: cfg, darts: [T(20, 3), T(20, 3), T(20, 3)], validated: 3, abandoned: true, soiree: 's-old' },
      { id: 'g-open', startedAt: now - ago - 20 * 60000, endedAt: null, config: cfg, darts: [T(20, 3), T(19, 3)], validated: 2, abandoned: false, soiree: 's-old', activeAt: last },
    ],
    training: { id: 't-open', startedAt: now - ago - 40 * 60000, endedAt: null, activeAt: last - 10 * 60000, player: moi, setId: null, mode: 'coach', exercise: 'groupement', darts: [D(20), D(5, 'out')] },
  };
}

test('clôture automatique à 6 h : fin = dernière activité, message, ROUVRIR ; 5 h : rien ; bandeau et TERMINER', { skip, timeout: 240e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })).newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    await createPlayer(page, 'Moi');
    await createPlayer(page, 'Ami');
    await settle(page);
    let db = await readDb(page);
    const moi = db.players.find(p => p.name === 'Moi').id;
    const ami = db.players.find(p => p.name === 'Ami').id;

    // 1. Dernière activité il y a 7 h : tout est clos à l'ouverture.
    const now = Date.now();
    const a = scenario(moi, ami, now, 7 * H);
    await seed(page, { games: a.games, trainings: [a.training], soiree: a.soiree });
    await reload(page);
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForSelector('.sess-note');
    assert.equal(await page.locator('.sess').count(), 0, 'plus de bandeau : rien n\'est en cours');
    assert.match(await page.textContent('.sess-note[data-notice="soiree"]'), new RegExp(`Soirée du ${await dmOf(page, a.last)} terminée automatiquement[\\s\\S]*ROUVRIR`));
    assert.match(await page.textContent('.sess-note[data-notice="training"]'), /Séance d'entraînement du \d\d\/\d\d terminée automatiquement[\s\S]*ROUVRIR/);
    await settle(page);
    db = await readDb(page);
    assert.equal(db.settings.soiree, undefined, 'soirée close');
    const trainedAt = a.training.activeAt;
    const tr = db.trainings.find(r => r.id === 't-open');
    assert.equal(tr.endedAt, trainedAt, 'fin de la séance = dernière activité, pas le constat');
    assert.equal(tr.autoClosed, true);
    assert.equal(tr.stopped, true);
    const notices = db.settings.autoclose;
    assert.equal(notices.find(n => n.kind === 'soiree').closedAt, a.last, 'fin de la soirée = dernière activité');
    assert.equal(notices.find(n => n.kind === 'training').closedAt, trainedAt);
    // 0.35.0 : le verre pris hors partie reste au registre de la soirée (rien n'est déplacé dans une partie) ; la partie à moitié jouée reste reprenable.
    assert.equal(db.games.find(g => g.id === 'g-closed').drinks, undefined);
    assert.equal(db.settings.soirees['s-old'].drinks.filter(e => e.p === moi).length, 1);
    assert.ok(db.current && db.current.id === 'g-open' && db.current.soiree === 's-old' && db.current.darts.length === 2, 'partie en cours gardée');
    assert.match(await page.textContent('body'), /REPRENDRE/);

    // Le message est aussi dans Stats, il survit à un rechargement sans rien reclore ni dupliquer.
    await page.evaluate(() => { location.hash = '#/stats'; });
    await page.waitForSelector('.sess-note');
    assert.equal(await page.locator('.sess-note').count(), 2);
    await reload(page);
    await page.waitForSelector('.sess-note');
    assert.equal(await page.locator('.sess-note').count(), 2);
    db = await readDb(page);
    assert.equal(db.settings.autoclose.length, 2);
    assert.equal(db.trainings.find(r => r.id === 't-open').endedAt, trainedAt);

    // 2. ROUVRIR la soirée : elle revient avec ses verres, rien de perdu ; le bandeau l'annonce.
    await page.evaluate(() => { location.hash = '#/'; });
    await page.click('.sess-note[data-notice="soiree"] .reopen');
    await page.waitForSelector('.sess[data-sess="soiree"]');
    assert.equal(await page.locator('.sess-note[data-notice="soiree"]').count(), 0);
    await settle(page);
    db = await readDb(page);
    assert.equal(db.settings.soiree.id, 's-old');
    assert.equal(db.settings.soirees['s-old'].drinks.filter(e => e.p === moi).length, 1, 'le verre est toujours au registre de la soirée');
    assert.equal(db.games.find(g => g.id === 'g-closed').drinks, undefined, 'plus de verre déplacé dans la partie');
    assert.ok(db.current && db.current.id === 'g-open');
    assert.equal(db.settings.autoclose.length, 1);
    // ROUVRIR la séance.
    await page.click('.sess-note[data-notice="training"] .reopen');
    await page.waitForSelector('.sess[data-sess="training"]');
    await settle(page);
    db = await readDb(page);
    const reopened = db.trainings.find(r => r.id === 't-open');
    assert.equal(reopened.endedAt, null);
    assert.equal(reopened.autoClosed, undefined);
    assert.equal(reopened.stopped, undefined);
    assert.equal(reopened.darts.length, 2);
    assert.equal(db.settings.autoclose, undefined, 'plus d\'avis');
    // Rouvertes, elles ne se reclôturent pas au prochain lancement (l'activité date de la réouverture).
    await reload(page);
    await page.waitForSelector('.sess[data-sess="soiree"]');
    assert.equal(await page.locator('.sess').count(), 2);
    assert.equal(await page.locator('.sess-note').count(), 0);

    // 3. Bandeau : durée, parties, TERMINER de 44 px au moins, confirmation sur une ligne, Stats.
    const ban = page.locator('.sess[data-sess="soiree"]');
    assert.match(await ban.textContent(), /SÉANCE\sEN\sCOURS\s*9\sh\s\d\d\s·\s2\sparties\s*Soirée\s·\sdepuis\s\d\d:\d\d\s*OUVRIR\s*TERMINER/);
    const box = await ban.locator('[data-act="sess-end"]').boundingBox();
    assert.ok(box.height >= 44 && box.width >= 44, `TERMINER ${box.width}x${box.height}`);
    for (const hash of ['#/stats', '#/stats/parties']) {
      await page.evaluate(h => { location.hash = h; }, hash);
      await page.waitForSelector('.sess[data-sess="soiree"]');
      assert.equal(await page.locator('.sess').count(), 2, `bandeaux dans ${hash}`);
    }
    await page.evaluate(() => { location.hash = '#/'; });
    await page.click('.sess[data-sess="soiree"] [data-act="sess-end"]');
    await page.waitForSelector('.sess-ask');
    assert.match(await page.textContent('.sess-ask'), /Terminer la soirée \?\s*NON\s*OUI/);
    await page.click('[data-act="sess-end-no"]');
    assert.equal(await page.locator('.sess-ask').count(), 0);
    assert.equal((await readDb(page)).settings.soiree.id, 's-old', 'NON ne termine rien');
    await page.click('.sess[data-sess="soiree"] [data-act="sess-end"]');
    await page.click('[data-act="sess-end-yes"]');
    await page.waitForFunction(() => !document.querySelector('.sess[data-sess="soiree"]'));
    await settle(page);
    assert.equal((await readDb(page)).settings.soiree, undefined);
    const before = Date.now();
    await page.click('.sess[data-sess="training"] [data-act="sess-end"]');
    await page.click('[data-act="sess-end-yes"]');
    await page.waitForFunction(() => !document.querySelector('.sess'));
    await settle(page);
    db = await readDb(page);
    const ended = db.trainings.find(r => r.id === 't-open');
    assert.ok(ended.endedAt >= before - 5000 && ended.endedAt <= Date.now(), 'TERMINER à la main : fin = maintenant');
    assert.equal(ended.autoClosed, undefined, 'fin manuelle : pas notée automatique');

    // 4. À 5 h d'inactivité : rien n'est clos, les bandeaux sont là, dans l'accueil et les Stats.
    const b = scenario(moi, ami, Date.now(), 5 * H);
    await seed(page, { games: b.games, trainings: [b.training], soiree: b.soiree });
    await reload(page);
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForSelector('.sess');
    assert.equal(await page.locator('.sess').count(), 2);
    assert.equal(await page.locator('.sess-note').count(), 0);
    await settle(page);
    db = await readDb(page);
    assert.equal(db.settings.soiree.id, 's-old');
    assert.equal(db.trainings.find(r => r.id === 't-open').endedAt, null);
    assert.equal(db.settings.autoclose, undefined);

    // 5. Retour au premier plan : le constat se refait (jamais de minuterie), sur l'horloge d'alors.
    await page.evaluate(plus => {
      const real = Date.now;
      Date.now = () => real() + plus; // 5 h + 3 h : plus de 6 h
      document.dispatchEvent(new Event('visibilitychange'));
    }, 3 * H);
    await page.waitForSelector('.sess-note');
    assert.equal(await page.locator('.sess').count(), 0);
    await settle(page);
    db = await readDb(page);
    assert.equal(db.settings.autoclose.find(n => n.kind === 'soiree').closedAt, b.last, 'fin = dernière activité, pas l\'heure du retour');
    assert.equal(db.settings.soiree, undefined);

    // 6. Ancien enregistrement ouvert sans `activeAt` (d'avant la 0.27.4) : jamais clos à l'aveugle, noté à l'ouverture.
    const old = { id: 't-old', startedAt: Date.now() - 30 * H, endedAt: null, player: moi, setId: null, mode: 'coach', exercise: 'groupement', darts: [D(20)] };
    const oldClosed = { id: 't-old2', startedAt: Date.now() - 50 * H, endedAt: Date.now() - 49 * H, player: moi, setId: null, mode: 'coach', exercise: 'groupement', darts: [D(20), D(1)] };
    await seed(page, { trainings: [old, oldClosed] });
    await reload(page);
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForSelector('.sess[data-sess="training"]');
    await settle(page);
    db = await readDb(page);
    const o = db.trainings.find(r => r.id === 't-old');
    assert.equal(o.endedAt, null);
    assert.ok(Number.isFinite(o.activeAt) && Date.now() - o.activeAt < 60000, 'dernière activité notée à la première ouverture');
    assert.deepEqual(db.trainings.find(r => r.id === 't-old2').endedAt, oldClosed.endedAt);

    // 7. Séance vide laissée ouverte : supprimée à la clôture (comme TERMINER), sans message.
    const empty = { id: 't-empty', startedAt: Date.now() - 8 * H, endedAt: null, activeAt: Date.now() - 7 * H, player: moi, setId: null, mode: 'coach', exercise: 'groupement', darts: [] };
    await seed(page, { trainings: [empty] });
    await reload(page);
    await settle(page);
    db = await readDb(page);
    assert.equal(db.trainings.length, 0);
    assert.equal(db.settings.autoclose, undefined);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
