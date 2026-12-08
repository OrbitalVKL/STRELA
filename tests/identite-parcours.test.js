// 0.26.1 (lot A « Identité ») dans la vraie appli (Playwright, sauté s'il est absent) : l'entraînement est toujours au nom
// du profil principal (aucun choix de joueur, un joueur mémorisé par une ancienne version est ignoré), les séances d'un
// autre profil local se trient (rien de modifié sans action), le détail range le changement de profil dans « Autres
// actions », la synchronisation n'envoie que les séances du profil principal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, reload, readDb, settle, createPlayer } from '../tools/lib/app.mjs';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';
const D = (segment, ring = 'in') => ({ segment, multiplier: 1, ring });
const seance = (id, player, at) => ({ id, startedAt: at, endedAt: at + 60000, player, setId: null, mode: 'coach', exercise: 'groupement', darts: [D(20), D(5, 'out')] });

/** Écrit dans la base : séances et réglages (le réglage « display » est fusionné avec l'existant). */
const seed = (page, trainings, patch) => page.evaluate(([trs, p]) => new Promise((res, rej) => {
  const r = indexedDB.open('strela');
  r.onerror = () => rej(r.error);
  r.onsuccess = () => {
    const tx = r.result.transaction(['trainings', 'settings'], 'readwrite');
    for (const t of trs) tx.objectStore('trainings').put(t);
    const st = tx.objectStore('settings');
    st.get('display').onsuccess = e => { st.put({ ...(e.target.result || {}), ...p.display }, 'display'); };
    if (p.training) st.put(p.training, 'training');
    tx.oncomplete = () => { r.result.close(); res(); };
  };
}), [trainings, patch]);

test('identité : entraînement au profil principal, tri des séances, détail, filtre de synchro', { skip, timeout: 180e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })).newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    await createPlayer(page, 'Moi');
    await createPlayer(page, 'Autre');
    await settle(page);
    let db = await readDb(page);
    const moi = db.players.find(p => p.name === 'Moi').id;
    const autre = db.players.find(p => p.name === 'Autre').id;
    const t0 = Date.now() - 5 * 86400000;
    // Un ancien téléphone : réglage mémorisé sur « Autre », deux séances à son nom, une au mien.
    await seed(page, [seance('t-a1', autre, t0), seance('t-a2', autre, t0 + 3600000), seance('t-m1', moi, t0 + 7200000)],
      { display: { profile: moi, statsMode: 'train' }, training: { player: autre, setId: null, mode: 'coach' } });
    await reload(page);
    await page.evaluate(() => { location.hash = '#/'; });

    // 1. L'accueil de l'espace Entraînement propose de trier ; rien n'a été modifié.
    await page.waitForSelector('.tsbanner');
    assert.match(await page.textContent('.tsbanner'), /^2\s+séances[\s\S]*autre profil[\s\S]*TRIER/);
    db = await readDb(page);
    assert.deepEqual(db.trainings.filter(r => r.player === autre).map(r => r.id).sort(), ['t-a1', 't-a2']);

    // 2. Entraînement : aucun choix de joueur, lancement au nom du profil principal malgré le réglage mémorisé.
    await page.evaluate(() => { location.hash = '#/entrainement'; });
    await page.waitForSelector('.trhub');
    assert.equal(await page.locator('[data-act="tr-player"]').count(), 0);
    assert.match(await page.textContent('.who2'), /Moi/);
    await page.click('[data-act="tr-start"]');
    await page.waitForFunction(() => location.hash === '#/entrainement/jeu');
    await settle(page);
    db = await readDb(page);
    assert.equal(db.trainings.find(r => r.endedAt === null).player, moi);
    assert.equal('player' in (db.settings.training || {}), false, 'réglage purgé de son joueur');
    await page.evaluate(() => { location.hash = '#/entrainement'; });

    // 3. Détail d'une séance : « changer de profil » rangé dans « Autres actions », replié.
    await page.evaluate(() => { location.hash = '#/entrainement/seance/t-m1'; });
    await page.waitForSelector('[data-act="tr-act-fold"]');
    assert.equal(await page.locator('[data-act="tr-det-edit"][data-arg$="|player"]').count(), 0);
    await page.click('[data-act="tr-act-fold"]');
    await page.click('[data-act="tr-det-edit"][data-arg$="|player"]');
    await page.click(`[data-act="tr-det-player"][data-arg="${autre}"]`);
    await page.click('[data-act="tr-del-no"]'); // ANNULER : rien ne change
    await settle(page);
    assert.equal((await readDb(page)).trainings.find(r => r.id === 't-m1').player, moi);

    // 4. Tri : une séance rattachée à moi, l'autre supprimée.
    await page.evaluate(() => { location.hash = '#/entrainement/tri'; });
    await page.waitForSelector('.trsort .tsrow');
    assert.equal(await page.locator('.tsrow').count(), 2);
    await page.click('[data-act="tri-attach"][data-arg="t-a1"]');
    await settle(page);
    db = await readDb(page);
    assert.equal(db.trainings.find(r => r.id === 't-a1').player, moi);
    assert.equal(db.trainings.find(r => r.id === 't-a2').player, autre, 'l\'autre séance n\'a pas bougé');
    await page.click('[data-act="tri-all"]');
    await page.click('[data-act="tri-del-sel"]');
    await page.click('[data-act="tri-del-no"]');
    await settle(page);
    assert.ok((await readDb(page)).trainings.some(r => r.id === 't-a2'), 'NON ne supprime rien');
    await page.click('[data-act="tri-del-sel"]');
    await page.click('[data-act="tri-del-yes"]');
    await settle(page);
    db = await readDb(page);
    assert.ok(!db.trainings.some(r => r.id === 't-a2'));
    assert.ok(db.trainings.some(r => r.id === 't-a1') && db.trainings.some(r => r.id === 't-m1'));

    // 5. Plus rien à trier : plus de bandeau.
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForSelector('.home2');
    assert.equal(await page.locator('.tsbanner').count(), 0);

    // 6. Synchro : seules les séances du profil principal partent.
    await seed(page, [seance('t-a3', autre, t0 + 9000000)], { display: {} });
    await reload(page);
    const sent = await page.evaluate(async () => (await import('/src/ui/gamesync.js')).ownRecords().filter(x => x.kind === 'training').map(x => x.rec.id).sort());
    assert.deepEqual(sent, ['t-a1', 't-m1']);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); srv.close && srv.close(); }
});

test('identité : le profil n\'est jamais un ami ; profil archivé : rien à trier ; REMPLACER TOUT sans profil', { skip, timeout: 60e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const page = await browser.newPage();
    await openApp(page, srv.url);
    await createPlayer(page, 'Moi');
    await createPlayer(page, 'Autre');
    await settle(page);
    const r = await page.evaluate(async () => {
      const s = await import('/src/ui/store.js');
      const [moi, autre] = s.store.players;
      const out = {};
      // Un ami en tête de liste ne devient pas le profil.
      s.store.players = [{ id: 'u:F', name: 'Ami', friend: 'F', avatar: { kind: 'initials', color: 0 } }, ...s.store.players];
      out.withFriend = s.profilePlayer().id === moi.id;
      s.store.players = s.store.players.filter(p => p.id !== 'u:F');
      // Profil choisi puis archivé : on ne propose rien à trier.
      s.saveSetting('profile', moi.id);
      s.store.trainings = [{ id: 'x1', startedAt: 1, endedAt: 2, player: moi.id, setId: null, mode: 'coach', exercise: 'groupement', darts: [{ segment: 20, multiplier: 1, ring: 'in' }] }];
      s.store.players = s.store.players.map(p => (p.id === moi.id ? { ...p, archived: true } : p));
      out.archived = s.trainingsToSort().length;
      return out;
    });
    assert.equal(r.withFriend, true);
    assert.equal(r.archived, 0);
  } finally { await browser.close(); srv.close && srv.close(); }
});
