// Résumé d'une partie (lot C2, 0.27.3) dans la vraie appli (Playwright, sauté s'il est absent) : détail d'une partie X01 et de
// Cricket. Chiffres, flèches et habitudes calculés à la main (voir les commentaires de chaque partie), première partie sans
// habitude, partie abandonnée, soirée en cours et parties postérieures écartées de l'habitude, sélecteur de joueur, tour par tour
// replié puis ouvert intact, aucun libellé de tuile répété, ami (partie et séance) en lecture seule, chemin Stats › ami › partie.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, reload, settle, readDb, createPlayer, newGame, throwDarts, validate, ack } from '../tools/lib/app.mjs';
import { label } from '../src/engine/glossary.js';
import { ds } from './helpers.js';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';
const put = (page, store, rec) => page.evaluate(([s, r]) => new Promise((res, rej) => {
  const o = indexedDB.open('strela');
  o.onsuccess = () => { const tx = o.result.transaction(s, 'readwrite'); tx.objectStore(s).put(r); tx.oncomplete = () => { o.result.close(); res(); }; tx.onerror = () => rej(tx.error); };
}), [store, rec]);
const DAY = 86400000;
const open = async (page, hash, sel = '.rs .ktile') => { await page.evaluate(h => { location.hash = h; }, hash); await page.waitForSelector(sel); };
const tileText = (page, k) => page.innerText(`.rs .ktile[data-k="${k}"]`).then(t => t.replace(/\s+/g, ' ').trim());
const body = page => page.evaluate(() => document.body.innerText.toLowerCase());
const count = (text, sub) => text.split(sub.toLowerCase()).length - 1;

test('Résumé d\'une partie : tuiles, habitude, abandon, première partie, Cricket, ami en lecture seule', { skip, timeout: 240e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })).newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    await createPlayer(page, 'Patrick');
    await createPlayer(page, 'Gilles');
    await createPlayer(page, 'Zoé');
    await createPlayer(page, 'L\'Ours');
    await newGame(page, ['Patrick', 'Gilles'], { startScore: 301 });
    await throwDarts(page, 'T20 T20 D10'); await validate(page);
    await throwDarts(page, 'S1 S1 S1'); await validate(page);
    await throwDarts(page, 'T20 T19 S20'); await validate(page);
    await throwDarts(page, 'S1 S1 S1'); await validate(page);
    await throwDarts(page, 'D12');
    await page.waitForSelector('[data-act="undo-end"]');
    await ack(page);
    await page.click('[data-act="finish-home"]');
    await settle(page);

    const db = await readDb(page);
    const tpl = db.games.find(g => g.config.game !== 'cricket');
    const [pid, gid] = tpl.config.players;
    const zoe = db.players.find(p => p.name === 'Zoé').id;
    const ours = db.players.find(p => p.name === 'L\'Ours').id;
    const now = Date.now();
    const x01 = (id, at, text, over = {}, cfg = {}) => {
      const darts = ds(text);
      return { ...tpl, id, startedAt: at, endedAt: at + 600e3, darts, validated: darts.length, abandoned: false, soiree: undefined, config: { ...tpl.config, startScore: 301, outMode: 'double', legsToWin: 1, players: [pid, gid], ...cfg }, ...over };
    };
    // G : la partie regardée, dans la soirée « soi-x » (Patrick gagne : 301 en 6 fléchettes).
    //   Patrick T20 T20 T20 (180) puis T20 S11 D25 (121) ; Gilles S1 S1 S1. Moyenne 301 / 6 x 3 = 150,5 ; meilleure volée 180 ;
    //   fléchettes dans un double : D25 (50) = 1 sur 6 ; dans un triple : 4 sur 6 (T20 x4) ; pour finir : 6.
    const G = x01('g-g', now - 3600e3, 'T20 T20 T20 S1 S1 S1 T20 S11 D25', { soiree: 'soi-x' });
    // H1 (avant-hier, abandonnée) : Patrick T20 T20 T20 puis S20 x3 (moyenne 120, meilleure 180, triples 3/6, doubles 0, rien pour finir).
    const H1 = x01('g-h1', now - 2 * DAY, 'T20 T20 T20 S1 S1 S1 S20 S20 S20 S1 S1 S1', { abandoned: true });
    // H2 (hier, gagnée par Patrick en 9 fléchettes) : T19 T19 S19 (133), S20 x3 (60), T20 S16 D16 (108) ; moyenne 301 / 9 x 3 = 100,33 ;
    //   meilleure 133 ; triples 3/9 ; doubles 1/9 ; pour finir 9.
    const H2 = x01('g-h2', now - DAY, 'T19 T19 S19 S1 S1 S1 S20 S20 S20 S1 S1 S1 T20 S16 D16');
    // H3 : même soirée que G, plus tôt (écartée de l'habitude) ; H4 : le lendemain (postérieure, écartée aussi).
    const H3 = x01('g-h3', now - 2 * 3600e3, 'S1 S1 S1 S1 S1 S1', { soiree: 'soi-x', abandoned: true });
    const H4 = x01('g-h4', now + DAY, 'S1 S1 S1 S1 S1 S1', { abandoned: true });
    // Z : première partie de Zoé (Gilles gagne en 9 fléchettes).
    const Z = x01('g-z', now - 5 * 3600e3, 'S1 S1 S1 T19 T19 S19 S1 S1 S1 S20 S20 S20 S1 S1 S1 T20 S16 D16', {}, { players: [zoe, gid] });
    for (const g of [G, H1, H2, H3, H4, Z]) await put(page, 'games', g);
    await reload(page);
    await settle(page);

    // ---- G : tuiles, flèches, habitude (H1 et H2 seulement)
    await open(page, '#/partie/g-g');
    assert.match(await page.innerText('header.top h1'), /PARTIE · 301/i);
    assert.equal(await page.getAttribute('.rs-p[aria-pressed="true"]', 'data-arg'), `g-g|${pid}`, 'profil principal par défaut');
    assert.match(await page.innerText('.rs-head'), /PATRICK/i);
    assert.match(await page.innerText('.rs-out'), /Victoire contre\s+Gilles · 2 volées/);
    assert.equal(await page.locator('.rs .ktile').count(), 6);
    assert.match(await tileText(page, 'average'), /MOYENNE \/ 3 FL\. ↑ 150,5 ▲ \+40,3 pts habitude 110,2/i);
    // habitude moyenne = (120 + 100,33) / 2 = 110,17 ; écart 40,33
    assert.match(await tileText(page, 'bestVisit'), /MEILLEURE VOLÉE ↑ 180 ▲ \+23,5 pts habitude 156,5/i); // (180 + 133) / 2
    assert.match(await tileText(page, 'doubleHitRate'), /17 % ▲ \+11,1 % habitude 6 %/i);        // (0 + 1/9) / 2 = 5,6 %
    assert.match(await tileText(page, 'tripleRate'), /67 % ▲ \+25 % habitude 42 %/i);            // 4 sur 6 ; habitude (50 % + 33,3 %) / 2 = 41,7 %
    assert.match(await tileText(page, 'dartsToFinish'), / 6 ▼ −3 fl\. habitude 9$/i);                       // H2 seule : 9 ; moins = mieux ; entier sans décimale
    assert.equal(await page.locator('.rs .ktile[data-k="dartsToFinish"] .ksrc').count(), 0, 'pas de fiche pour cette tuile');
    assert.match(await page.getAttribute('.rs .ktile[data-k="average"]', 'href'), new RegExp(`^#/indicateur/p/${pid}/average$`));
    assert.match(await page.innerText('.rs-prog'), /Belle progression\. En progrès sur la moyenne, ta plus forte volée, les doubles et les triples|En progrès sur/);
    assert.ok(await page.locator('.rs-heat svg').count(), 'carte de chaleur de la partie');
    assert.doesNotMatch(await page.innerText('.rs-leg'), /sur cette partie/, 'les 6 fléchettes sont dans la tuile « pour finir » : pas répétées');
    assert.equal(await page.locator('.rs-nm .rs-star').count(), 1, 'étoile de victoire');
    assert.equal(await page.locator('.rs-nm .nm .rs-star').count(), 0, 'étoile hors de l\'ellipse du nom');
    // tuile → fiche indicateur
    await page.click('.rs .ktile[data-k="average"]');
    await page.waitForSelector('.kfiche');
    await page.evaluate(() => history.back());
    await page.waitForSelector('.rs .ktile');

    // ---- repli par défaut, (i), un libellé une seule fois, tour par tour intact une fois ouvert
    assert.equal(await page.locator('.rs [data-fold^="rs-tour"] .fold-body').isHidden(), true, 'tour par tour replié');
    assert.equal(await page.locator('.rs [data-fold^="rs-joueurs"] .fold-body').isHidden(), true);
    assert.equal(await page.locator('.rs [data-fold^="rs-verres"] .fold-body').isHidden(), true);
    assert.equal(await page.locator('.rs .lt').first().isVisible(), false);
    assert.equal(await page.locator('.rs [data-fold="rs-i-habitude"] .fold-body').isHidden(), true, '(i) replié');
    const labels = ['average', 'bestVisit', 'doubleHitRate', 'tripleRate', 'dartsToFinish', 'checkoutRate'].map(label);
    let text = await body(page);
    for (const l of labels) assert.equal(count(text, l), 1, `« ${l} » une seule fois (replié)`);
    await page.click('.rs [data-fold="rs-i-habitude"] [data-act="sx-fold"]');
    await page.click('.rs [data-fold^="rs-tour"] [data-act="sx-fold"]');
    await page.click('.rs [data-fold^="rs-joueurs"] [data-act="sx-fold"]');
    await page.click('.rs [data-fold^="rs-verres"] [data-act="sx-fold"]');
    assert.match(await page.innerText('[data-fold="rs-i-habitude"] .infobox'), /parties précédentes/);
    text = await body(page);
    for (const l of labels) assert.equal(count(text, l), 1, `« ${l} » une seule fois (tout ouvert)`);
    // Les valeurs aussi : 150,5 (moyenne), 180 (meilleure volée) et « 2 volées » une seule fois ; « Tour par tour » une seule fois.
    assert.equal(count(text, '150,5'), 1, 'moyenne : tuile seulement, « voir au-dessus » dans Les joueurs');
    assert.equal(count(text, '2 volées'), 1, '« n volées » une fois');
    assert.equal(count(text, 'tour par tour'), 1, 'un seul titre « Tour par tour »');
    assert.match(await page.innerText('[data-fold^="rs-joueurs"] .score-table'), /voir au-dessus/);
    const cells = await page.$$eval('.lt td.c:not(.none)', tds => tds.map(td => td.getAttribute('aria-label')));
    assert.equal(cells.length, 3, '2 volées de Patrick, 1 de Gilles');
    assert.match(cells[0], /T20, T20, T20 : 180/);
    await page.click('.lt td.c:not(.none) >> nth=0');
    assert.match(await page.innerText('.vdet'), /T20/);
    assert.match(await page.innerText('[data-fold^="rs-joueurs"] .score-table'), /Patrick[\s\S]*Gilles/i);
    assert.ok(await page.locator('[data-act="del-game"]').count(), 'suppression toujours là');

    // ---- sélecteur de joueur : Gilles (S1 S1 S1 : moyenne 3, jamais de double ni de triple)
    await page.click(`.rs-p[data-arg="g-g|${gid}"]`);
    assert.match(await page.innerText('.rs-head'), /GILLES/i);
    assert.match(await page.innerText('.rs-out'), /Défaite · gagnée par\s+Patrick/);
    assert.match(await tileText(page, 'average'), /MOYENNE \/ 3 FL\. ↑ 3,0 /i);
    assert.equal(await page.locator('.rs-p').first().evaluate(b => b.offsetHeight >= 44), true);

    // ---- H1 abandonnée : pas de phrase de progression, rien pour finir
    await open(page, '#/partie/g-h1');
    assert.match(await page.innerText('.rs-out'), /Partie abandonnée/);
    assert.equal(await page.locator('.rs-prog').count(), 0);
    assert.match(await tileText(page, 'dartsToFinish'), /—/);
    assert.match(await tileText(page, 'average'), /MOYENNE \/ 3 FL\. ↑ 120,0 /);
    // H4 (abandonnée, après les autres) : une habitude existe mais aucune flèche « mieux / moins bien »
    await open(page, '#/partie/g-h4');
    assert.match(await tileText(page, 'average'), /habitude \d/);
    assert.doesNotMatch(await tileText(page, 'average'), /▲|▼|habitude égale|= égal/, 'abandonnée : pas de pastille');

    // ---- première partie de Zoé : pas encore d'habitude
    await open(page, '#/partie/g-z');
    await page.click(`.rs-p[data-arg="g-z|${zoe}"]`);
    assert.match(await page.innerText('.rs-head'), /ZOÉ/i);
    for (const k of ['average', 'bestVisit', 'doubleHitRate', 'tripleRate']) {
      const t = await tileText(page, k);
      assert.match(t, /pas encore d'habitude/, k);
      assert.doesNotMatch(t, /▲|▼/, `${k} : pas de flèche sans habitude`);
    }
    assert.match(await page.innerText('.rs-prog'), /pas encore d'habitude pour comparer/);

    // ---- Cricket : C0 (hier, inachevée) et C1 (gagnée par Patrick)
    //   C1 : Patrick T20 T19 T18 / T17 T16 T15 / S25 D25 = 21 marques en 8 fléchettes (MPR 7,88), meilleure volée 9 ;
    //   C0 : Patrick T20 T19 T18, puis S17 S16 S15 = 12 marques en 6 fléchettes (MPR 6,00), meilleure volée 9.
    const ck = (id, at, text, over = {}) => ({ id, startedAt: at, endedAt: at + 600e3, validated: ds(text).length, abandoned: false, config: { game: 'cricket', players: [pid, gid], mode: 'sans', legsToWin: 1 }, darts: ds(text), ...over });
    await put(page, 'games', ck('c-1', now - 1800e3, 'T20 T19 T18 0 0 0 T17 T16 T15 0 0 0 S25 D25'));
    await put(page, 'games', ck('c-0', now - DAY, 'T20 T19 T18 0 0 0 S17 S16 S15 0 0 0', { abandoned: true }));
    await reload(page);
    await settle(page);
    await open(page, '#/cricket/partie/c-1');
    assert.match(await page.innerText('header.top h1'), /CRICKET/i);
    assert.match(await page.innerText('.rs-out'), /Victoire contre\s+Gilles/);
    assert.equal(await page.locator('.rs .ktile').count(), 5);
    assert.match(await tileText(page, 'mpr'), /MPR ↑ 7,88 ▲ \+1,88 mpr habitude 6,00/);
    assert.match(await tileText(page, 'marks'), /21 ▲ \+9 marques habitude 12$/);
    assert.match(await tileText(page, 'ckBestVisit'), /9 = égal habitude 9,0/i);
    assert.match(await tileText(page, 'dartsToFinish'), /8 .*pas encore d'habitude/i);
    assert.match(await page.innerText('.rs-date'), /^\d{2}\/\d{2} \d{2}:\d{2}/, 'date du Cricket : jj/mm HH:MM');
    assert.match(await tileText(page, 'ckWon'), /Gagnée/);
    assert.equal(await page.locator('.rs [data-fold^="rs-ck-vol"] .fold-body').isHidden(), true, 'volées repliées');
    await page.click('.rs [data-fold^="rs-ck-vol"] [data-act="sx-fold"]');
    assert.ok(await page.locator('.ckvis li').count() >= 5);
    text = await body(page);
    // « Marques » est un mot courant (légendes du tableau) : seuls les libellés propres à une tuile sont comptés.
    // (0.35.1 : l'unité « mpr » s'écrit aussi dans la pastille d'écart du MPR : le mot compte deux fois, tuile et unité.)
    for (const l of ['mpr', 'ckBestVisit', 'dartsToFinish'].map(label)) assert.equal(count(text, l), l.toLowerCase() === 'mpr' ? 2 : 1, `Cricket : « ${l} » une fois`);
    await page.click('.rs [data-fold^="rs-ck-rang"] [data-act="sx-fold"]');
    text = await body(page);
    assert.equal(count(text, '7,88'), 1, 'MPR : tuile seulement (Classement ouvert : « voir au-dessus »)');
    assert.match(await page.innerText('.rs [data-fold^="rs-ck-rang"] .score-table'), /voir au-dessus/);
    await open(page, '#/cricket/partie/c-0');
    assert.match(await page.innerText('.rs-out'), /Partie abandonnée/);
    assert.equal(await page.locator('.rs-prog').count(), 0);

    // ---- nom du gagnant : une seule fois échappé (« L'Ours »), Cricket
    await put(page, 'games', ck('c-ours', now - 7200e3, 'T20 T19 T18 0 0 0 T17 T16 T15 0 0 0 S25 D25', { config: { game: 'cricket', players: [ours, pid], mode: 'sans', legsToWin: 1 } }));
    // ---- Cricket en 2 manches : mêmes 21 marques par manche, aucune comparaison avec les parties en une manche
    const two = 'T20 T19 T18 0 0 0 T17 T16 T15 0 0 0 S25 D25 0 0 0 T20 T19 T18 0 0 0 T17 T16 T15 0 0 0 S25 D25';
    await put(page, 'games', ck('c-2m', now - 900e3, two, { config: { game: 'cricket', players: [pid, gid], mode: 'sans', legsToWin: 2 } }));
    // ---- solo : « n volées » une fois ; joueur distant : tuiles sans lien
    const dist = { ...db.players.find(p => p.id === gid), id: 'p-dist', name: 'Distant', remote: true };
    await put(page, 'players', dist);
    await put(page, 'games', x01('g-solo', now - 9 * 3600e3, 'T20 T20 T20 S1 S1 S1', {}, { players: [pid] }));
    await put(page, 'games', x01('g-dist', now - 10 * 3600e3, 'T20 T20 T20 S1 S1 S1 T20 S11 D25', {}, { players: [pid, 'p-dist'] }));
    await reload(page);
    await settle(page);
    await open(page, '#/cricket/partie/c-ours');
    assert.match(await page.innerText('.rs-out'), /Défaite · gagnée par\s+L'Ours/);
    assert.equal(await page.locator('[data-fold^="rs-ck-rang"] .fsm').innerText(), 'L\'Ours gagne', 'nom du gagnant échappé une seule fois');
    await open(page, '#/cricket/partie/c-2m');
    assert.match(await tileText(page, 'marks'), /21 .*pas encore d'habitude/i, 'par manche : 21, pas 42');
    assert.doesNotMatch(await tileText(page, 'marks'), /▲|▼/, '1 et 2 manches ne se comparent pas');
    assert.match(await tileText(page, 'dartsToFinish'), /8 .*pas encore d'habitude/i);
    await open(page, '#/partie/g-solo');
    assert.equal(await page.locator('.rs-p').count(), 0, 'solo : pas de sélecteur');
    text = await body(page);
    assert.equal(count(text, '2 volées'), 1, 'solo : « 2 volées » une fois (replié)');
    await page.click('.rs [data-fold^="rs-tour"] [data-act="sx-fold"]');
    text = await body(page);
    assert.equal(count(text, '2 volées'), 1, 'solo : « 2 volées » une fois (ouvert)');
    assert.equal(count(text, 'tour par tour'), 1);
    await open(page, '#/partie/g-dist');
    await page.click('.rs-p[data-arg="g-dist|p-dist"]');
    await page.waitForSelector('.rs-head');
    assert.match(await page.innerText('.rs-head'), /DISTANT/i);
    assert.equal(await page.$eval('.rs .ktile[data-k="average"]', e => e.tagName), 'DIV', 'joueur distant : tuile sans lien');
    await open(page, '#/partie/g-g');
    assert.equal(await page.$eval('.rs .ktile[data-k="average"]', e => e.tagName), 'A', 'joueur connu : tuile avec fiche');

    // ---- ami : sa partie (lecture seule), sa séance d'entraînement (lecture seule), chemin depuis Stats
    const FR = 'aaaaaaaa-0000-4000-8000-000000000001';
    const ami = { ...db.players.find(p => p.id === gid), id: `u:${FR}`, name: 'Mathilde', friend: FR, seen: Date.now() };
    await put(page, 'players', ami);
    await put(page, 'games', { ...x01('g-ami', now + 2 * DAY, 'T20 T20 T20 S1 S1 S1 T20 S11 D25', {}, { players: [ami.id, gid] }), owner: FR });
    await put(page, 'trainings', { id: 't-ami', startedAt: now - 3600e3, endedAt: now - 3000e3, player: ami.id, setId: null, mode: 'libre', exercise: 'libre', blocks: [{ s: 20, z: 'any', n: 3 }], darts: ds('S20 S20 T20'), owner: FR });
    await reload(page);
    await settle(page);
    await open(page, '#/stats', '.sx-entry.soiree');
    await page.click('.sx-entry.soiree');
    await page.waitForSelector('[data-block="derniere"]');
    await page.click('.sx-psel');
    await page.click(`[data-act="sp-pick"][data-arg="${ami.id}"]`);
    await page.waitForSelector('.spx-ro');
    await page.click('[data-block="derniere"] .spx-r >> nth=0');
    await page.waitForSelector('.rs .ktile');
    assert.match(page.url(), /#\/partie\/g-ami$/);
    assert.match(await page.innerText('.rs-head'), /MATHILDE/i, 'joueur choisi dans Stats : le résumé s\'ouvre sur lui');
    assert.equal(await page.locator('[data-act="del-game"]').count(), 0, 'partie reçue : pas de suppression');
    await page.click('.rs [data-fold^="rs-verres"] [data-act="sx-fold"]');
    assert.equal(await page.locator('[data-act="gdrink-plus"], [data-act="gdrink-minus"]').count(), 0, 'partie reçue : pas de verres à corriger');
    await open(page, '#/entrainement/seance/t-ami', '.trend');
    assert.equal(await page.locator('.trend [data-act^="tr-"], .trend textarea').count(), 0, 'séance d\'ami : aucune action d\'écriture');
    assert.match(await page.innerText('.trend'), /vient du téléphone de Mathilde : lui seul peut la corriger/);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
