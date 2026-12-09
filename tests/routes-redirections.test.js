// Lot C4b (0.28.0) : chaque ancienne adresse mène à l'écran qui la remplace. D'abord la table (fonction pure, sans navigateur),
// puis la vraie appli (Playwright, sauté s'il est absent) : l'adresse tapée arrive sur le bon écran, avec le bon joueur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { legacyRoute } from '../src/ui/redirects.js';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, createPlayer, settle, readDb } from '../tools/lib/app.mjs';

test('table des redirections : anciennes adresses → écran de remplacement', () => {
  const to = (path, space) => legacyRoute(path, space);
  // Tableau en tuiles des parties → Stats › Parties (joueur gardé, famille oubliée).
  assert.deepEqual(to('/tableau/p', 'p'), { hash: '#/stats/parties', player: null });
  assert.deepEqual(to('/tableau/p/p1', 'e'), { hash: '#/stats/parties', player: 'p1' });
  assert.deepEqual(to('/tableau/p/p1/score', 'e'), { hash: '#/stats/parties', player: 'p1' });
  assert.deepEqual(to('/tableau', 'p'), { hash: '#/stats/parties', player: null }, '#/tableau suit l\'espace Parties');
  assert.equal(to('/tableau', 'e'), null, '#/tableau suit l\'espace Entraînement : écran conservé (lot D)');
  assert.equal(to('/tableau/e/p1/volees', 'p'), null, 'tableau d\'entraînement conservé (lot D)');
  // Ancien « Stats d'un joueur » et onglet Parties du profil.
  assert.deepEqual(to('/stats/p2'), { hash: '#/stats/parties', player: 'p2' });
  assert.deepEqual(to('/stats/u:ab-12'), { hash: '#/stats/parties', player: 'u:ab-12' }, 'identifiant d\'ami (chemin déjà décodé)');
  assert.deepEqual(to('/joueur/p3/parties'), { hash: '#/stats/parties', player: 'p3' });
  // Lot D1 : Stats › Entraînement est un vrai écran, plus une redirection.
  assert.equal(to('/stats/entrainement'), null);
  assert.equal(to('/stats/entrainement/exercices'), null);
  // Adresses valides : aucune redirection.
  for (const ok of ['/', '/stats', '/stats/parties', '/stats/parties/p1', '/stats/essai', '/stats/entrainement', '/joueur/p1', '/joueur/p1/badges', '/joueur/p1/entrainement',
    '/joueur/p1/modifier', '/joueur/nouveau', '/historique', '/classement', '/face/p1/p2', '/seances', '/records/p', '/indicateur/p/p1/average/filtres', '/partie/g1']) {
    assert.equal(to(ok, 'p'), null, ok);
  }
});

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';
const hash = page => page.evaluate(() => location.hash);

test('anciennes adresses dans la vraie appli : on arrive sur Stats › Parties, sur le bon joueur', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })).newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    await createPlayer(page, 'Alpha');
    await createPlayer(page, 'Bravo');
    await settle(page);
    const db = await readDb(page);
    const bravo = db.players.find(p => p.name === 'Bravo').id;
    const alpha = db.players.find(p => p.name === 'Alpha').id;
    assert.notEqual(alpha, bravo);
    const picked = () => page.getAttribute('.sx-psel', 'aria-label'); // joueur affiché (le sélecteur de la barre de titre le nomme)
    const open = async h => { await page.evaluate(x => { location.hash = x; }, h); await page.waitForFunction(() => location.hash === '#/stats/parties' || /^#\/tableau\/e/.test(location.hash)); };
    for (const old of [`#/tableau/p/${bravo}`, `#/tableau/p/${bravo}/volees`, `#/stats/${bravo}`, `#/joueur/${bravo}/parties`, `#/stats/parties/${bravo}`]) {
      await page.evaluate(() => { location.hash = '#/stats'; });
      await page.waitForSelector('.sx-entries');
      await open(old);
      await page.waitForSelector('.spx');
      assert.equal(await hash(page), '#/stats/parties', old);
      assert.match(await picked(), /Bravo/, `${old} : le joueur est gardé`);
    }
    // Les écrans conservés restent ouverts tels quels (pas de redirection).
    for (const [h, sel] of [['#/historique', '.history2, .empty'], ['#/classement', '.ranking2, .empty'], ['#/seances', '.screen'], ['#/stats/entrainement', '.sxe[data-space="entrainement"]']]) {
      await page.evaluate(x => { location.hash = x; }, h);
      await page.waitForSelector(sel);
    }
    assert.equal(await hash(page), '#/stats/entrainement', 'Stats › Entraînement reste ouvert tel quel (lot D1)');
    // 0.28.1 : l'ancienne adresse, remplacée aussitôt, ne devient pas « l'adresse d'avant » (goBackTo ne doit pas y revenir par l'historique).
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForSelector('.home2, .home');
    await page.evaluate(x => { location.hash = x; }, `#/stats/${bravo}`);
    await page.waitForSelector('.spx');
    await page.evaluate(async x => { (await import('/src/ui/nav.js')).goBackTo(x); }, `#/stats/${bravo}`);
    await page.waitForSelector('.spx');
    assert.equal(await hash(page), '#/stats/parties', 'une ancienne adresse n\'est pas notée comme précédente');
    // Une adresse inconnue sous #/stats ne casse rien.
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
