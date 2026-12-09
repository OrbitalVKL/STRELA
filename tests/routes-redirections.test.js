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
  // Lot D3 : l'entraînement, même principe → Stats › Entraînement.
  const TR = '#/stats/entrainement';
  assert.deepEqual(to('/tableau', 'e'), { hash: TR, player: null }, '#/tableau suit l\'espace Entraînement');
  assert.deepEqual(to('/tableau/e', 'p'), { hash: TR, player: null });
  assert.deepEqual(to('/tableau/e/p1', 'p'), { hash: TR, player: 'p1' });
  assert.deepEqual(to('/tableau/e/p1/volees', 'p'), { hash: TR, player: 'p1' }, 'famille oubliée');
  assert.deepEqual(to('/tableau/e/u:ab-12/exercices', 'p'), { hash: TR, player: 'u:ab-12' });
  assert.deepEqual(to('/entrainement/stats'), { hash: TR, player: null });
  assert.deepEqual(to('/joueur/p4/entrainement'), { hash: TR, player: 'p4' });
  assert.deepEqual(to('/records/e', 'p'), { hash: TR, player: null });
  assert.deepEqual(to('/records/e/p5', 'p'), { hash: TR, player: 'p5' });
  assert.deepEqual(to('/records', 'e'), { hash: TR, player: null }, '#/records suit l\'espace Entraînement');
  assert.equal(to('/records', 'p'), null, '#/records dans l\'espace Parties : l\'écran choisit lui-même');
  // Pas de boucle : chaque adresse de remplacement est une adresse valide (jamais redirigée à son tour), dans les deux espaces.
  for (const old of ['/tableau', '/tableau/e/p1/volees', '/tableau/p/p1', '/stats/p2', '/joueur/p3/parties', '/joueur/p4/entrainement', '/entrainement/stats', '/records/e/p5', '/records']) {
    for (const sp of ['p', 'e']) {
      const r = to(old, sp);
      if (r) assert.equal(to(r.hash.slice(1), sp), null, `${old} (${sp}) → ${r.hash} : redirigée à son tour`);
    }
  }
  // Ancien « Stats d'un joueur » et onglet Parties du profil.
  assert.deepEqual(to('/stats/p2'), { hash: '#/stats/parties', player: 'p2' });
  assert.deepEqual(to('/stats/u:ab-12'), { hash: '#/stats/parties', player: 'u:ab-12' }, 'identifiant d\'ami (chemin déjà décodé)');
  assert.deepEqual(to('/joueur/p3/parties'), { hash: '#/stats/parties', player: 'p3' });
  // 0.31.0 : l'écran Face-à-face est remplacé par Stats › Comparer ; l'adresse de remplacement n'est pas redirigée à son tour.
  assert.deepEqual(to('/face/p1/p2'), { hash: '#/stats/comparer/p1/p2', player: null });
  assert.deepEqual(to('/face/u:ab-12/p3'), { hash: '#/stats/comparer/u:ab-12/p3', player: null });
  assert.equal(to('/face/p1'), null, 'sans adversaire : pas de remplacement');
  assert.equal(to('/stats/comparer'), null);
  assert.equal(to('/stats/comparer/p1/p2'), null);
  // Lot D1 : Stats › Entraînement est un vrai écran, plus une redirection.
  assert.equal(to('/stats/entrainement'), null);
  assert.equal(to('/stats/entrainement/exercices'), null);
  // Adresses valides : aucune redirection.
  for (const ok of ['/', '/stats', '/stats/parties', '/stats/parties/p1', '/stats/essai', '/stats/entrainement', '/stats/entrainement/parties', '/joueur/p1', '/joueur/p1/badges',
    '/joueur/p1/modifier', '/joueur/nouveau', '/historique', '/classement', '/stats/comparer', '/stats/comparer/p1/p2', '/seances', '/seances/p1', '/records/p', '/indicateur/p/p1/average/filtres', '/indicateur/e/p1/ex-groupement/stats', '/indicateur/e/p1/ex-groupement/exercices', '/indicateur/e/p1/average/solo',
    '/partie/g1', '/entrainement', '/entrainement/seance/t1', '/entrainement/tri', '/armurerie', '/conseils']) {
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
    const open = async h => { await page.evaluate(x => { location.hash = x; }, h); await page.waitForFunction(() => location.hash === '#/stats/parties'); };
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
    // Lot D3 : les anciennes adresses de l'entraînement arrivent sur Stats › Entraînement (profil principal ou ami, sinon le profil).
    const me = db.players.find(p => p.name === 'Alpha').id;
    await page.evaluate(async id => { (await import('/src/ui/store.js')).saveSetting('profile', id); }, me);
    for (const old of ['#/tableau/e', `#/tableau/e/${me}/volees`, `#/tableau/e/${me}/exercices`, '#/entrainement/stats', `#/joueur/${me}/entrainement`, `#/records/e/${me}`, '#/records/e']) {
      await page.evaluate(() => { location.hash = '#/'; });
      await page.waitForSelector('.home2, .home');
      await page.evaluate(x => { location.hash = x; }, old);
      await page.waitForSelector('.sx-entries, .sxe, .empty');
      await settle(page);
      assert.equal(await hash(page), '#/stats/entrainement', old);
      assert.equal(await page.locator('[data-entry="train"]').count(), 1, `${old} : l'entrée de Stats › Entraînement est affichée`);
    }
    // Pas empilée dans « d'où l'on vient » : le retour ramène à l'entrée des Stats (0.30.1), pas à l'ancienne adresse (qui renverrait ici en boucle).
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForSelector('.home2, .home');
    await page.evaluate(() => { location.hash = '#/entrainement/stats'; });
    await page.waitForSelector('[data-entry="train"]');
    await page.evaluate(async () => { const n = await import('/src/ui/nav.js'); location.hash = n.statsBack(); });
    await page.waitForSelector('.sx-entries');
    assert.equal(await hash(page), '#/stats', 'le retour de Stats › Entraînement ramène à l\'entrée des Stats');
    // Records des parties : l'écran reste (seul #/records/e est renvoyé).
    await page.evaluate(() => { location.hash = '#/records/p'; });
    await page.waitForSelector('.dash');
    assert.match(await hash(page), /^#\/records\/p\//);
    // Une adresse inconnue sous #/stats ne casse rien.
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
