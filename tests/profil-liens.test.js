// Lot C4 (0.28.1), revue : « Voir ses stats » seulement pour un joueur du sélecteur de Stats ; un adversaire en ligne garde ses
// stats sous son profil (bloc replié) ; pas de lien vers un joueur supprimé ; les jeux de fléchettes du téléphone ne sont que
// ceux du profil principal ; l'Historique range le Cricket dans la soirée du tableau de bord. Playwright (sauté s'il est absent).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { show } from '../tools/lib/layout.mjs';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';
const open = async (page, hash, sel) => { await page.evaluate(h => { location.hash = h; }, hash); await page.waitForSelector(sel); };

test('profils : liens vers les stats, bloc « Ses stats », jeux de fléchettes', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 410, height: 914 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`${srv.url}?maquette#/sommaire`);
    await page.waitForFunction(() => window.__strela);
    await show(page, { scene: 'v24-profil' });
    await page.waitForSelector('.profile .presume');
    const ids = await page.evaluate(async () => {
      const { store, profilePlayer } = await import('/src/ui/store.js');
      const me = profilePlayer();
      const local = store.players.find(p => !p.friend && !p.remote && p.id !== me.id && store.games.some(g => g.config.players.includes(p.id)));
      const src = store.games.find(g => g.config.players.includes(me.id));
      // Un adversaire en ligne qui a joué contre moi, et un joueur archivé sans aucune partie.
      store.players.push({ id: 'r-dist', name: 'Distant', remote: true, avatar: { kind: 'color', color: 3 } });
      store.games.push({ ...src, id: 'g-dist', config: { ...src.config, players: [me.id, 'r-dist'] } });
      store.players.push({ id: 'p-vide', name: 'Archive', archived: true, avatar: { kind: 'color', color: 4 } });
      return { me: me.id, local: local.id, dartSets: store.dartSets.length };
    });
    const link = 'a[href^="#/stats/parties/"]';
    // Profil principal : lien, jeux de fléchettes du téléphone (s'il y en a).
    await open(page, `#/joueur/${ids.me}`, '.profile .presume');
    assert.equal(await page.locator(`.presume ${link}`).count(), 1);
    if (ids.dartSets) assert.ok(await page.locator('.pdarts').count() > 0, 'les jeux du téléphone sont ceux du profil principal');
    // Un autre joueur local : lien, mais aucun jeu de fléchettes (ceux du téléphone ne sont pas les siens).
    await open(page, `#/joueur/${ids.local}`, '.profile .presume');
    assert.equal(await page.locator(`.presume ${link}`).count(), 1);
    assert.equal(await page.locator('.pdarts').count(), 0, 'pas de jeux de fléchettes pour un autre joueur local');
    // Adversaire en ligne : pas de lien vers un sélecteur qui ne le contient pas, mais ses stats en bloc replié.
    await open(page, '#/joueur/r-dist', '.profile .presume');
    assert.equal(await page.locator(`.presume ${link}`).count(), 0, 'pas de « Voir ses stats » vers un joueur absent du sélecteur');
    assert.equal(await page.locator('.pdarts').count(), 0);
    const fold = page.locator('.presume .fold', { hasText: 'Ses stats' });
    assert.equal(await fold.count(), 1, 'ses stats restent consultables');
    await fold.click();
    assert.ok(await page.locator('.presume .kpis .kpi[data-k="played"]').first().isVisible(), 'les chiffres s\'ouvrent');
    // Joueur archivé sans partie : aucun lien.
    await open(page, '#/joueur/p-vide', '.profile .presume');
    assert.equal(await page.locator(`.presume ${link}`).count(), 0, 'archivé sans partie : pas de lien');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('tableau de bord : pas de lien vers un joueur supprimé ; Historique : le Cricket est dans la soirée', { skip, timeout: 120e3 }, async () => {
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
    const n = await page.evaluate(async () => {
      const { store } = await import('/src/ui/store.js');
      const sg = store.games.filter(g => g.soiree === 's1');
      const ids = sg[0].config.players;
      // Le premier joueur d'une partie de la soirée devient « Joueur supprimé » (~rang) dans toutes ses parties.
      const gone = ids[0], tilde = '~1';
      for (const g of store.games) g.config.players = g.config.players.map(id => (id === gone ? tilde : id));
      const last = Math.max(...sg.map(g => g.startedAt));
      // Un Cricket de la soirée, joué par deux joueurs d'elle.
      const base = store.ckGames[0] || null;
      const ck = { ...(base || { darts: [{ segment: 20, multiplier: 3 }], config: { game: 'cricket', mode: 'points', legsToWin: 1 } }), id: 'ck-s1', soiree: 's1', startedAt: last + 60000, endedAt: last + 600000 };
      ck.config = { ...ck.config, players: ids.slice(1, 3) };
      ck.darts = [{ segment: 20, multiplier: 3 }];
      store.ckGames.push(ck);
      (await import('/src/ui/nav.js')).refresh();
      return sg.length;
    });
    await page.waitForSelector('.dash2');
    assert.equal(await page.locator('.dash2 a[href="#/stats/parties/~1"], .dash2 a[href="#/stats/parties/%7E1"]').count(), 0, 'aucun lien vers un joueur supprimé');
    assert.ok(await page.locator('.dash2 a[href^="#/stats/parties/"]').count() > 0, 'les autres joueurs gardent leur lien');
    // Historique : la soirée annonce ses parties X01 et son Cricket, comme le tableau de bord.
    await page.evaluate(() => { location.hash = '#/historique'; });
    await page.waitForSelector('.history2');
    const head = await page.locator('.hgroup', { has: page.locator('a[href="#/soiree/s1"]') }).locator('.hhead .k').first().innerText();
    assert.match(head, new RegExp(`\\b${n + 1}\\s+PARTIES`), `X01 + Cricket de la soirée (n=${n}, vu : ${head})`);
    await page.evaluate(() => { location.hash = '#/soiree/s1'; });
    await page.waitForSelector('.dash2');
    await page.evaluate(async () => { (await import('/src/ui/screens/v2/soireedash.js')).presetDashFolds({ all: true }); (await import('/src/ui/nav.js')).refresh(); });
    assert.equal(await page.locator('.dash2 .hrow').count(), n + 1, 'le tableau de bord liste les mêmes parties');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
