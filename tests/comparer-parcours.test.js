// Stats › Comparer (0.31.0) dans la vraie appli (Playwright, sauté s'il est absent) : carte COMPARER de l'entrée, joueurs
// par défaut, feuille de choix, ⇄, ENSEMBLE SEULEMENT, blocs repliables, chiffres égaux à ceux de comparePlayers, ancienne adresse
// #/face/<a>/<b>, joueur inconnu, réglage gardé après rechargement.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, reload, settle, createPlayer, newGame, throwDarts, validate, ack, readDb } from '../tools/lib/app.mjs';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';
const hash = page => page.evaluate(() => location.hash);
const ids = page => page.$eval('.cmps', e => [e.dataset.a, e.dataset.b]);

/** Une partie de 301 gagnée par le premier joueur en 5 volées. */
async function play(page, names) {
  await newGame(page, names, { startScore: 301 });
  await throwDarts(page, 'T20 T20 D10'); await validate(page);
  await throwDarts(page, 'S1 S1 S1'); await validate(page);
  await throwDarts(page, 'T20 T19 S20'); await validate(page);
  await throwDarts(page, 'S1 S1 S1'); await validate(page);
  await throwDarts(page, 'D12');
  await page.waitForSelector('[data-act="undo-end"]');
  await ack(page);
  await page.click('[data-act="finish-home"]');
  await settle(page);
}

test('Comparer : entrée, joueurs, feuille, inverser, ensemble, blocs, chiffres, ancienne adresse, réglage gardé', { skip, timeout: 240e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })).newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    for (const n of ['Alpha', 'Bravo', 'Charlie']) await createPlayer(page, n);
    await play(page, ['Alpha', 'Bravo']);
    await play(page, ['Alpha', 'Charlie']);
    const db = await readDb(page);
    const id = n => db.players.find(p => p.name === n).id;
    const [A, B, C] = [id('Alpha'), id('Bravo'), id('Charlie')];

    // Entrée : troisième carte COMPARER, sans comparaison enregistrée.
    await page.evaluate(() => { location.hash = '#/stats'; });
    await page.waitForSelector('.sx-entry.compare');
    assert.deepEqual(await page.$$eval('.sx-entry', a => a.map(e => e.dataset.entry)), ['soiree', 'train', 'compare'], '0.33.0 : Parties, Entraînement, puis Comparer en dessous');
    assert.match(await page.innerText('.sx-entry.compare'), /COMPARER[\s\S]*Pas encore de comparaison/i);
    await page.click('.sx-entry.compare');
    await page.waitForSelector('.cmps .cmp-verdict');
    assert.equal(await hash(page), '#/stats/comparer');
    const [a0, b0] = await ids(page);
    assert.equal(a0, A, 'a = le profil principal');
    assert.ok([B, C].includes(b0), 'b = un joueur avec qui il a joué');

    // Feuille de choix : « n parties · m ensemble », le joueur de l'autre case n'est pas proposé ; b devient Charlie.
    await page.click('.cmp-case[data-side="b"]');
    await page.waitForSelector('.sx-sheet .cmp-prow');
    assert.match(await page.innerText('.sx-sheet .sx-hd'), /COMPARER ALPHA AVEC/);
    assert.equal(await page.locator(`.sx-sheet .cmp-prow[data-arg="${A}"]`).count(), 0);
    assert.match(await page.innerText(`.sx-sheet .cmp-prow[data-arg="${C}"]`), /1\spartie\s·\s1\sensemble/);
    await page.click(`.sx-sheet .cmp-prow[data-arg="${C}"]`);
    await page.waitForFunction(c => document.querySelector('.cmps').dataset.b === c, C);
    assert.equal(await page.locator('.sx-sheet').count(), 0, 'feuille refermée');
    assert.match(await page.innerText('.cmp-case[data-side="a"]'), /2\sparties/);

    // ⇄ inverse, deux fois : retour au départ.
    await page.click('.cmp-swap');
    await page.waitForFunction(c => document.querySelector('.cmps').dataset.a === c, C);
    assert.deepEqual(await ids(page), [C, A]);
    await page.click('.cmp-swap');
    await page.waitForFunction(a => document.querySelector('.cmps').dataset.a === a, A);

    // Chiffres : la moyenne affichée est celle de comparePlayers (même entrée que l'écran).
    await page.click('[data-act="sx-fold"][data-arg="cmp-score"]'); // Score est ouvert d'office : on le referme…
    assert.equal(await page.getAttribute('[data-act="sx-fold"][data-arg="cmp-score"]', 'aria-expanded'), 'false');
    await page.click('[data-act="sx-fold"][data-arg="cmp-score"]'); // … puis on le rouvre
    assert.equal(await page.getAttribute('[data-act="sx-fold"][data-arg="cmp-score"]', 'aria-expanded'), 'true');
    const shown = async () => page.$$eval('.cmp-row[data-k="average"] .cmp-v', els => els.map(e => e.textContent.replace(/[▸◂\s]/g, '')));
    const expected = together => page.evaluate(async ([a, b, t]) => {
      const { store } = await import('/src/ui/store.js'); const { comparePlayers } = await import('/src/engine/compare.js');
      const r = comparePlayers({ games: store.games, ckGames: store.ckGames, a, b, together: t, start: 'tous' });
      const row = r.families[0].rows[0];
      return [row.a, row.b].map(v => v.toFixed(1).replace('.', ','));
    }, [A, C, together]);
    assert.deepEqual(await shown(), await expected(false));
    // Un autre bloc se replie / s'ouvre sans toucher au reste.
    assert.equal(await page.isVisible('[data-fold="cmp-finish"] .fold-body'), false);
    await page.click('[data-act="sx-fold"][data-arg="cmp-finish"]');
    assert.equal(await page.isVisible('[data-fold="cmp-finish"] .fold-body'), true);
    assert.equal(await page.isVisible('[data-fold="cmp-score"] .fold-body'), true);
    // 0.33.0 : les deux noms en tête de chaque famille, avec un carré à la couleur de chaque joueur.
    assert.deepEqual(await page.$$eval('[data-fold="cmp-finish"] .cmp-fhead .cmp-fnm', a => a.map(e => e.textContent)), ['Alpha', 'Charlie']);
    assert.equal(await page.locator('[data-fold="cmp-finish"] .cmp-fhead .cmp-sq').count(), 2);
    assert.match(await page.getAttribute('[data-fold="cmp-finish"] .cmp-fhead .cmp-sq', 'style'), /--c:hsl\(/);
    // Carte de chaleur et armurerie : blocs repliés après les familles, deux cibles et un tableau, deux jeux et neuf lignes.
    assert.equal(await page.locator('.cmp-fams > .sx-fold').evaluateAll(a => a.slice(-2).map(e => e.dataset.fold)).then(x => x.join()), 'cmp-chaleur,cmp-armurerie');
    assert.equal(await page.isVisible('[data-fold="cmp-chaleur"] .fold-body'), false);
    await page.click('[data-act="sx-fold"][data-arg="cmp-chaleur"]');
    assert.equal(await page.locator('[data-fold="cmp-chaleur"] figure.cmp-hb').count(), 2);
    assert.equal(await page.locator('[data-fold="cmp-chaleur"] .cmp-ht .cmp-hr[data-sector="25"]').count(), 1, 'le bull est toujours dans le tableau');
    await page.click('[data-act="sx-fold"][data-arg="cmp-armurerie"]');
    assert.equal(await page.locator('[data-fold="cmp-armurerie"] .cmp-set').count(), 2);
    assert.equal(await page.locator('[data-fold="cmp-armurerie"] .cmp-ar').count(), 9);
    assert.match(await page.innerText('[data-fold="cmp-armurerie"]'), /Pas de gagnant ici/);
    await page.click('[data-fold="cmp-armurerie"] .cmp-setbtn[data-arg="a"]');
    await page.waitForSelector('.sx-sheet [data-act="cmp-setchoose"]');
    await page.click('.sx-sheet [data-act="cmp-setchoose"]:last-of-type');
    await page.waitForFunction(() => !document.querySelector('.sx-sheet'));
    assert.equal(typeof await page.evaluate(async () => (await import('/src/ui/store.js')).store.settings.compare.setA), 'string', 'le jeu choisi est gardé dans le réglage compare');

    // Le retour d'Android ferme la feuille de choix de jeu et reste sur Comparer.
    await page.click('[data-fold="cmp-armurerie"] .cmp-setbtn[data-arg="a"]');
    await page.waitForSelector('.sx-sheet [data-act="cmp-setchoose"]');
    assert.equal(await page.evaluate(() => window.strelaBack()), true);
    await page.waitForFunction(() => !document.querySelector('.sx-sheet'));
    assert.equal(await hash(page), '#/stats/comparer');
    // Un joueur local qui n'est pas le profil principal et sans séance n'a pas de jeu (pas ceux du téléphone).
    assert.deepEqual(await page.evaluate(async ([x, y]) => {
      const st = await import('/src/ui/store.js'), cm = await import('/src/ui/screens/compare.js');
      st.store.settings.profile = x;
      return { me: cm.setsOf(x).length > 0 && st.store.dartSets.length > 0, other: cm.setsOf(y).length };
    }, [A, C]), { me: true, other: 0 });

    // ENSEMBLE SEULEMENT : les parties comptées changent (2 → 1) et les chiffres suivent.
    await page.click('[data-act="cmp-together"][data-arg="1"]');
    await page.waitForFunction(() => /1\spartie\b/.test(document.querySelector('.cmp-case[data-side="a"]').innerText));
    assert.equal(await page.getAttribute('[data-act="cmp-together"][data-arg="1"]', 'aria-pressed'), 'true');
    assert.deepEqual(await shown(), await expected(true));
    assert.ok(await page.locator('.cmp-duelbox').count(), 'duel direct : ils ont joué ensemble');
    await page.click('[data-act="sx-fold"][data-arg="cmp-parties"]');
    assert.equal(await page.locator('[data-fold="cmp-parties"] a.frow').count(), 1, 'la partie ensemble, dans le bloc replié');

    // Réglage gardé après rechargement (joueurs et bascule).
    await reload(page);
    await page.waitForSelector('.cmps .cmp-verdict');
    assert.deepEqual(await ids(page), [A, C]);
    assert.equal(await page.getAttribute('[data-act="cmp-together"][data-arg="1"]', 'aria-pressed'), 'true');

    // L'entrée montre la dernière comparaison ; le retour mène aux Stats.
    await page.click('header.top a.back');
    await page.waitForSelector('.sx-entry.compare');
    assert.equal(await hash(page), '#/stats');
    assert.match(await page.innerText('.sx-entry.compare .last'), /DERNIÈRE COMPARAISON[\s\S]*Alpha ⇄ Charlie/i);

    // Ancienne adresse : #/face/<a>/<b> ouvre la comparaison de ces deux joueurs ; joueur inconnu : la comparaison mémorisée.
    await page.evaluate(([x, y]) => { location.hash = `#/face/${x}/${y}`; }, [B, A]);
    await page.waitForSelector('.cmps .cmp-verdict');
    assert.equal(await hash(page), '#/stats/comparer');
    assert.deepEqual(await ids(page), [B, A]);
    await page.evaluate(() => { location.hash = '#/stats/comparer/zzz/yyy'; });
    await page.waitForSelector('.cmps .cmp-verdict');
    assert.equal(await hash(page), '#/stats/comparer');
    assert.deepEqual(await ids(page), [B, A], 'joueur inconnu : rien n\'est changé');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await srv.close();
  }
});

test('Comparer (relecture) : (i) d\'une famille, nom échappé, filtre Cricket, un seul joueur', { skip, timeout: 240e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const ctx = () => browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    // Un seul joueur : écran « IL FAUT DEUX JOUEURS ».
    const solo = await (await ctx()).newPage();
    await openApp(solo, srv.url);
    await createPlayer(solo, 'Seul');
    await solo.evaluate(() => { location.hash = '#/stats/comparer'; });
    await solo.waitForSelector('.cmps .empty');
    assert.match(await solo.innerText('.cmps .empty'), /IL FAUT DEUX JOUEURS/);

    const page = await (await ctx()).newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    const evil = '<b>x</b>';
    for (const n of [evil, 'Delta']) await createPlayer(page, n);
    await play(page, [evil, 'Delta']);
    await page.evaluate(() => { location.hash = '#/stats/comparer'; });
    await page.waitForSelector('.cmps .cmp-verdict');

    // Nom échappé : du texte, jamais une balise.
    assert.equal(await page.locator('.cmps .cmp-nm b, .cmps .cmp-verdict b.x').count(), 0);
    assert.ok((await page.locator('.cmp-case .cmp-nm').allTextContents()).includes(evil));

    // 1. (i) d'une famille : ouvre l'explication, le corps de la famille reste visible.
    assert.equal(await page.isVisible('[data-fold="cmp-score"] .fold-body'), true, 'Score ouvert d\'office');
    await page.click('[data-fold="cmp-score"] .ibtn');
    assert.equal(await page.isVisible('[data-fold="cmp-score"] .spx-ibody'), true);
    assert.equal(await page.isVisible('[data-fold="cmp-score"] .cmp-row'), true, 'le corps de Score reste visible');

    // Filtre Cricket : aucune partie de Cricket, écran vide avec RÉINITIALISER (un filtre est actif).
    await page.click('.sx-fbtn');
    await page.click('.sx-sheet [data-act="sf-start"][data-arg="cricket"]');
    await page.click('[data-act="sf-apply"]');
    await page.waitForSelector('[data-empty="filtres"]');
    assert.match(await page.innerText('[data-empty="filtres"]'), /RIEN À COMPARER/);
    assert.equal(await page.locator('[data-empty="filtres"] [data-act="sf-reset"]').count(), 1);
    assert.equal(await page.locator('.cmp-duelbox').count(), 0, 'pas de duel au filtre Cricket');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await srv.close();
  }
});

test('Comparer : bascule ENTRAÎNEMENT, chiffres de compareTraining, réglage gardé', { skip, timeout: 240e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })).newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    for (const n of ['Alpha', 'Bravo']) await createPlayer(page, n);
    const db = await readDb(page);
    const id = n => db.players.find(p => p.name === n).id;
    const [A, B] = [id('Alpha'), id('Bravo')];
    // Séances d'entraînement posées directement dans le store (Alpha et Bravo), puis écran ouvert.
    await page.evaluate(async ([a, b]) => {
      const { store } = await import('/src/ui/store.js');
      const now = Date.now(), day = 86400000;
      const dart = (seg) => ({ segment: seg, multiplier: 1 });
      const grp = (id, p, n, d) => ({ id, startedAt: now - d * day, endedAt: now - d * day + 600000, player: p, setId: 's', mode: 'coach', exercise: 'groupement',
        darts: Array.from({ length: 9 }, (_, i) => dart(i < n ? 20 : 5)) });
      store.trainings = [grp('ta1', a, 8, 3), grp('ta2', a, 7, 1), grp('tb1', b, 4, 2), grp('tb2', b, 3, 1)];
      store.settings.compare = { a, b, together: false, space: 'p' };
    }, [A, B]);
    await page.evaluate(() => { location.hash = '#/stats/comparer'; });
    await page.waitForSelector('.cmps .cmp-space');
    assert.equal(await page.getAttribute('.cmps', 'data-space'), 'p');
    await page.click('[data-act="cmp-space"][data-arg="e"]');
    await page.waitForFunction(() => document.querySelector('.cmps').dataset.space === 'e');
    assert.match(await page.innerText('.cmp-case[data-side="a"]'), /2\sséances/);
    assert.equal(await page.locator('[data-act="cmp-together"]').count(), 0, 'pas de bascule ensemble en Entraînement');
    assert.equal(await page.locator('.cmp-duelbox').count(), 0);
    await page.waitForSelector('[data-fold="cmp-ex-groupement"] .cmp-row[data-k="hitRate"]');
    const shown = await page.$$eval('[data-fold="cmp-ex-groupement"] .cmp-row[data-k="hitRate"] .cmp-v', els => els.map(e => e.textContent.replace(/[▸◂\s]/g, '')));
    const expected = await page.evaluate(async ([a, b]) => {
      const { store } = await import('/src/ui/store.js'); const { compareTraining } = await import('/src/engine/compare.js');
      const r = compareTraining({ trainings: store.trainings, a, b, filters: store.settings.statsFilters });
      const row = r.families.find(f => f.key === 'ex-groupement').rows.find(x => x.key === 'hitRate');
      return [row.a, row.b].map(v => `${Math.round(v * 100)}%`);
    }, [A, B]);
    assert.deepEqual(shown, expected);
    // Réglage gardé après rechargement.
    await reload(page);
    await page.waitForSelector('.cmps');
    assert.equal(await page.getAttribute('.cmps', 'data-space'), 'e', 'espace gardé après rechargement (les séances posées à la main, elles, ne le sont pas : écran vide propre)');
    assert.match(await page.innerText('.cmps [data-empty="seances"]'), /AUCUNE SÉANCE/);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await srv.close();
  }
});

test('Comparer (relecture) : Entraînement, joueur b par défaut, départ 301, écran sans ami, bascule cachée', { skip, timeout: 240e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })).newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    for (const n of ['Alpha', 'Bravo', 'Charlie']) await createPlayer(page, n);
    const db = await readDb(page);
    const id = n => db.players.find(p => p.name === n).id;
    const [A, B, C] = [id('Alpha'), id('Bravo'), id('Charlie')];
    await page.evaluate(async ([a, b, c]) => {
      const { store } = await import('/src/ui/store.js');
      const now = Date.now(), day = 86400000;
      const d = (segment, multiplier) => ({ segment, multiplier });
      const finish = [d(20, 3), d(20, 3), d(20, 3), d(20, 3), d(17, 3), d(5, 2)]; // 301 en 6 fléchettes
      const solo = (id, p, ago) => ({ id, startedAt: now - ago * day, endedAt: now - ago * day + 900000, player: p, setId: 's', mode: 'jeu', exercise: 'x01',
        game: { startScore: 301, outMode: 'double', legs: 1 }, darts: finish });
      // Alpha 1 séance, Bravo 1, Charlie 3 : Charlie est le joueur b par défaut en Entraînement.
      store.trainings = [solo('sa', a, 1), solo('sb', b, 2), solo('sc1', c, 1), solo('sc2', c, 2), solo('sc3', c, 3)];
      store.settings.profile = a;
      store.settings.compare = { a, together: false, space: 'e' };
    }, [A, B, C]);
    await page.evaluate(() => { location.hash = '#/stats/comparer'; });
    await page.waitForSelector('.cmps[data-space="e"]');
    assert.deepEqual(await ids(page), [A, C], 'b = le joueur qui a le plus de séances');
    assert.equal(await page.locator('.cmp-space').count(), 1, 'les deux modes sont allumés : bascule montrée');
    // « Fléchettes pour finir » porte le départ.
    await page.waitForSelector('[data-fold="cmp-x01"] .cmp-row[data-k="dartsToFinish"]');
    assert.match(await page.innerText('[data-fold="cmp-x01"] .cmp-row[data-k="dartsToFinish"] .cmp-lab'), /301/);
    // Un seul mode allumé : plus de bascule, espace imposé.
    await page.evaluate(async () => {
      const { store } = await import('/src/ui/store.js');
      store.settings.modes = { train: false, soiree: true, online: true };
      location.hash = '#/stats'; location.hash = '#/stats/comparer';
    });
    await page.waitForSelector('.cmps[data-space="p"]');
    assert.equal(await page.locator('.cmp-space').count(), 0);
    // Écran sans ami en Entraînement : AJOUTER UN AMI.
    const html = await page.evaluate(async () => (await import('/src/ui/screens/compare.js')).emptyPlayers('e'));
    assert.match(html, /href="#\/amis"/);
    assert.match(html, /AJOUTER UN AMI/);
    assert.doesNotMatch(html, /CRÉER UN JOUEUR/);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await srv.close();
  }
});

test('Stats : la tuile Stats de l\'espace Entraînement ouvre le menu, retour au menu puis à l\'accueil', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })).newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    await createPlayer(page, 'Alpha');
    await settle(page);
    await page.evaluate(async () => { const s = await import('/src/ui/store.js'); s.saveSetting('modes', { soiree: true, train: true }); s.saveSetting('statsMode', 'train'); });
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForSelector('.home2 a.tile3[href="#/stats"]');
    await page.click('.home2 a.tile3[href="#/stats"]');
    await page.waitForSelector('.sx-entries');
    assert.equal(await hash(page), '#/stats');
    await page.click('.sx-entry.train');
    await page.waitForSelector('[data-space="entrainement"]');
    assert.equal(await page.getAttribute('header.top a.back', 'href'), '#/stats');
    // Un seul mode allumé : le menu n'est plus sauté (Comparer y est toujours).
    await page.evaluate(async () => { (await import('/src/ui/store.js')).saveSetting('modes', { soiree: false, train: true }); });
    await page.evaluate(() => { location.hash = '#/stats'; });
    await page.waitForSelector('.sx-entries');
    await page.evaluate(() => { location.hash = '#/stats/entrainement'; });
    await page.waitForSelector('[data-space="entrainement"]');
    assert.equal(await page.getAttribute('header.top a.back', 'href'), '#/stats');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
