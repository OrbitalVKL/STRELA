// Stats › Parties › joueur (lot C1b) dans la vraie appli (Playwright, sauté s'il est absent) : données de deux joueurs, une soirée,
// des séances plus anciennes, un Cricket, un ami. Dernière séance, ligne → partie, tuiles et habitude, fiche, courbe, blocs
// repliés, filtre départ 301 (change les chiffres, mémorisé), état vide, ami en lecture seule, un chiffre n'apparaît qu'une fois.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, reload, settle, readDb, createPlayer, newGame, throwDarts, validate, ack } from '../tools/lib/app.mjs';
import { label } from '../src/engine/glossary.js';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';
const hash = page => page.evaluate(() => location.hash);
const put = (page, store, rec) => page.evaluate(([s, r]) => new Promise((res, rej) => {
  const o = indexedDB.open('strela');
  o.onsuccess = () => { const tx = o.result.transaction(s, 'readwrite'); tx.objectStore(s).put(r); tx.oncomplete = () => { o.result.close(); res(); }; tx.onerror = () => rej(tx.error); };
}), [store, rec]);
const putKey = (page, store, key, rec) => page.evaluate(([s, k, r]) => new Promise((res, rej) => {
  const o = indexedDB.open('strela');
  o.onsuccess = () => { const tx = o.result.transaction(s, 'readwrite'); tx.objectStore(s).put(r, k); tx.oncomplete = () => { o.result.close(); res(); }; tx.onerror = () => rej(tx.error); };
}), [store, key, rec]);
const DAY = 86400000;
const TRAP = 'x"><img src=x onerror="window.__xss=1">'; // identifiant piégé : ne doit jamais devenir du HTML
/** Ouvre tous les blocs repliés (et les (i)) de l'écran, jusqu'aux blocs imbriqués. */
const openAll = page => page.evaluate(() => { for (let i = 0; i < 4; i++) for (const b of document.querySelectorAll('.spx [data-act="sx-fold"]')) if (b.getAttribute('aria-expanded') !== 'true' && b.getAttribute('aria-pressed') !== 'true') b.click(); });
/** Paires (libellé, valeur) de tout ce qui est écrit en tuile, en chiffre de bloc ou en record. */
const pairsOf = page => page.$$eval('.spx .kpi, .spx .ktile, .spx-recs li', els => els.map(e => { const l = e.querySelector('small.kl > span, .rl') || e.querySelector('small'); const v = e.querySelector('b'); return `${l ? l.innerText.trim().toLowerCase() : ''} | ${v ? v.innerText.trim() : ''}`; }));

test('Stats › Parties : séances, tuiles, courbe, blocs repliés, filtres, ami en lecture seule', { skip, timeout: 240e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })).newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    await createPlayer(page, 'Patrick');
    await createPlayer(page, 'Gilles');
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

    // Données : g1 (soirée avec un double), deux séances plus anciennes (dont un 501 abandonné), un Cricket, un ami.
    const db = await readDb(page);
    const g1 = db.games.find(g => g.config.game !== 'cricket');
    const [pid, gid] = g1.config.players;
    const clone = (id, over, cfg = {}) => ({ ...g1, id, ...over, config: { ...g1.config, ...cfg } });
    await put(page, 'games', { ...g1, soiree: 'soi-essai' });
    await put(page, 'games', clone('g-soiree-2', { startedAt: g1.startedAt + 1800e3, endedAt: g1.endedAt + 1800e3, soiree: 'soi-essai' }));
    await put(page, 'games', clone('g-hier', { startedAt: g1.startedAt - DAY, endedAt: g1.endedAt - DAY, online: true }));
    await put(page, 'games', clone('g-501', { startedAt: g1.startedAt - 2 * DAY, endedAt: g1.endedAt - 2 * DAY, abandoned: true }, { startScore: 501 }));
    await put(page, 'games', {
      id: 'g-cricket', startedAt: g1.startedAt - 3 * DAY, endedAt: g1.startedAt - 3 * DAY + 600e3, validated: 3, abandoned: true,
      config: { game: 'cricket', players: [pid, gid], mode: 'sans', legsToWin: 1 },
      darts: [{ segment: 20, multiplier: 3 }, { segment: 19, multiplier: 2 }, { segment: 18, multiplier: 1 }],
    });
    const ami = { ...db.players.find(p => p.id === gid), id: 'u:ami-essai', name: 'Mathilde', friend: 'aaaaaaaa-0000-4000-8000-000000000001', seen: Date.now() };
    await put(page, 'players', ami);
    await put(page, 'games', clone(TRAP, { startedAt: g1.startedAt - 4 * DAY, endedAt: g1.endedAt - 4 * DAY }, { players: [pid, ami.id] }));
    await reload(page);

    // Entrée → carte PARTIES → l'écran ; barre de titre, sélecteur, ligne d'état.
    await page.evaluate(() => { location.hash = '#/stats'; });
    await page.click('.sx-entry.soiree');
    await page.waitForSelector('.spx [data-block="derniere"]');
    assert.equal(await hash(page), '#/stats/parties');
    assert.match(await page.innerText('header.top h1'), /STATS · PARTIES/i);
    assert.match(await page.getAttribute('.sx-psel', 'aria-label'), /Patrick/);
    assert.match(await page.innerText('.sx-sum'), /Période : tout · tous les départs/);

    // Dernière séance : la soirée (2 parties), vainqueur, une ligne par partie, chaque ligne ouvre sa partie.
    const last = await page.innerText('[data-block="derniere"]');
    assert.match(last, /DERNIÈRE SÉANCE/i);
    assert.match(last, /2\sparties de 301/);
    assert.match(last, /soirée/);
    assert.match(last, /Vainqueur : Patrick · 2 sur 2/);
    assert.match(last, /\d\d:\d\d → \d\d:\d\d/);
    assert.equal(await page.locator('[data-block="derniere"] .spx-r').count(), 2);
    assert.match(await page.innerText('[data-block="derniere"] .spx-hd'), /#\s*VAINQ\.\s*MOY\.\s*MEILL\.\s*FL\./);
    for (const r of await page.$$('[data-block="derniere"] .spx-r')) assert.ok((await r.boundingBox()).height >= 44);
    await page.click('[data-block="derniere"] .spx-r >> nth=1');
    await page.waitForSelector('.screen.rs');
    assert.match(await hash(page), /^#\/partie\//);
    await page.evaluate(() => history.back());
    await page.waitForSelector('.spx [data-block="derniere"]');

    // Séances précédentes : repliées ; un jour se déplie ; le Cricket ouvre sa fiche de Cricket.
    assert.equal(await page.isVisible('.sx-fold[data-fold="sp-prev"] > .fold-body'), false);
    await page.click('[data-act="sx-fold"][data-arg="sp-prev"]');
    assert.match(await page.innerText('.sx-fold[data-fold="sp-prev"] > .fold'), /SÉANCES PRÉCÉDENTES · 4/i);
    const days = await page.locator('.sx-fold[data-fold="sp-prev"] .sx-fold > .fold').count();
    assert.equal(days, 4);
    await page.click('.sx-fold[data-fold="sp-prev"] .sx-fold >> nth=2 >> .fold');
    await page.click('.sx-fold[data-fold="sp-prev"] a.spx-r[href^="#/cricket/partie/"]');
    await page.waitForFunction(() => /^#\/cricket\/partie\//.test(location.hash));
    await page.evaluate(() => history.back());
    await page.waitForSelector('.spx [data-block="derniere"]');

    // Chiffres clés : 6 tuiles du glossaire, écart à l'habitude (parties d'avant identiques : « comme d'habitude »), fiche.
    const labels = ['average', 'won', 'bestVisit', 'checkoutRate', 'doubleHitRate', 'tripleRate'].map(label);
    const tiles = await page.$$eval('.spx-grid .ktile', a => a.map(t => ({ k: t.dataset.k, text: t.innerText, small: t.querySelector('small span').innerText })));
    assert.equal(tiles.length, 6);
    tiles.forEach((t, i) => { assert.ok(t.small.toLowerCase().startsWith(labels[i].toLowerCase()), `${t.small} / ${labels[i]}`); assert.match(t.text, /habitude/); });
    assert.match(tiles[0].text, /dernière séance\n[▲▼] [+−]\d+,\d pts?\nhabitude \d+,\d/); // la dernière séance contre l'habitude, avec son sens
    assert.match(tiles[1].small, /VICTOIRES · \d+\/\d+/i);
    assert.match(tiles[1].text, /2\sabandons à part/);
    for (const t of await page.$$('.spx-grid .ktile')) assert.ok((await t.boundingBox()).height >= 44);
    const hab = '.sx-fold[data-fold="sp-i-habitude"] .fold-body';
    assert.equal(await page.isVisible(hab), false);
    await page.click('[data-act="sx-fold"][data-arg="sp-i-habitude"]');
    assert.match(await page.innerText(hab), /Moyenne de toutes les parties précédentes/);
    await page.click('.ktile[data-k="average"]');
    await page.waitForSelector('.kfiche');
    assert.match(await hash(page), /^#\/indicateur\/p\/.+\/average\/filtres$/);
    assert.match(await page.innerText('.kfiche'), /Moyenne \/ 3 fl\./i);
    await page.evaluate(() => history.back());
    await page.waitForSelector('.spx-grid');

    // Courbe : une séance = un point, dates jj/mm, valeurs écrites, points tappables (≥ 44 px) vers la séance.
    const dates = await page.$$eval('.spx-chart .spx-d', a => a.map(t => t.textContent));
    assert.ok(dates.length >= 3 && dates.every(d => /^\d\d\/\d\d$/.test(d)), dates.join());
    assert.ok((await page.locator('.spx-chart .spx-v').count()) === dates.length);
    assert.equal(await page.locator('.spx-chart .spx-pl').count(), 1, 'dernier point rouge');
    for (const h of await page.$$('.spx-chart .spx-hit')) { const b = await h.boundingBox(); assert.ok(b.width >= 43.5 && b.height >= 44, JSON.stringify(b)); }
    await page.click('.spx-chart .spx-hit >> nth=-1');
    await page.waitForFunction(() => /^#\/soiree\//.test(location.hash));
    await page.evaluate(() => history.back());
    await page.waitForSelector('.spx-grid');

    // Détails : replié (résumé d'une ligne), s'ouvre sans redessiner, état gardé.
    const score = '.sx-fold[data-fold="sp-score"]';
    assert.match(await page.innerText(`${score} .fsm`), /9 premières .* 100\+ ×\d+ · pire volée/);
    assert.equal(await page.isVisible(`${score} > .fold-body`), false);
    await page.evaluate(s => { document.querySelector(s).dataset.mark = 'x'; }, score);
    await page.click(`${score} > [data-act="sx-fold"]`);
    assert.equal(await page.isVisible(`${score} > .fold-body`), true);
    assert.match(await page.innerText(`${score} > .fold-body`), /Moyenne des 9 premières/i);
    assert.equal(await page.getAttribute(score, 'data-mark'), 'x');
    await page.click(`${score} > [data-act="sx-fold"]`);
    for (const k of ['sp-finition', 'sp-defis', 'sp-verres', 'sp-cricket', 'sp-cible', 'sp-face', 'sp-classement', 'sp-records', 'sp-badges', 'sp-precision']) {
      assert.equal(await page.locator(`.sx-fold[data-fold="${k}"]`).count(), 1, k);
    }
    await page.click('[data-act="sx-fold"][data-arg="sp-records"]');
    assert.match(await page.innerText('.sx-fold[data-fold="sp-records"] .fold-body'), /\d\d?\/\d\d/);
    await page.click('[data-act="sx-fold"][data-arg="sp-records"]');

    // Un même chiffre n'apparaît qu'une fois : libellés des tuiles absents des résumés des blocs repliés, une seule tuile chacun.
    const sums = await page.$$eval('.spx-details .fsm, .sx-fold[data-fold="sp-prev"] .fsm', a => a.map(e => e.textContent));
    for (const l of labels) {
      assert.equal(sums.filter(s => s.includes(l)).length, 0, `« ${l} » répété dans un résumé : ${sums.join(' | ')}`);
      assert.equal(tiles.filter(t => t.small.toLowerCase().startsWith(l.toLowerCase())).length, 1, l);
    }

    // Filtre départ 301 : les chiffres changent (le 501 abandonné disparaît), mémorisé après rechargement.
    await page.click('.sx-fbtn');
    await page.click('.sx-sheet [data-act="sf-start"][data-arg="301"]');
    await page.click('[data-act="sf-apply"]');
    assert.match(await page.innerText('.sx-sum'), /départ 301/);
    assert.doesNotMatch(await page.innerText('.ktile[data-k="won"]'), /abandon/);
    assert.equal(await page.locator('.sx-fold[data-fold="sp-cricket"]').count(), 0, 'le Cricket n\'est pas du 301');
    await reload(page);
    await page.waitForSelector('.spx-grid');
    assert.match(await page.innerText('.sx-sum'), /départ 301/);
    assert.doesNotMatch(await page.innerText('.ktile[data-k="won"]'), /abandon/);
    // La fiche d'un chiffre porte sur les mêmes filtres.
    await page.click('.ktile[data-k="won"]');
    await page.waitForSelector('.kfiche');
    assert.match(await page.innerText('.kfiche'), /Départ : 301/i);
    await page.evaluate(() => history.back());
    await page.waitForSelector('.spx-grid');

    // État vide : aucun 701 → message et bouton RÉINITIALISER.
    await page.click('.sx-fbtn');
    await page.click('.sx-sheet [data-act="sf-start"][data-arg="701"]');
    await page.click('[data-act="sf-apply"]');
    await page.waitForSelector('[data-empty="filtres"]');
    assert.match(await page.innerText('[data-empty="filtres"]'), /Aucune partie de Patrick avec ces filtres/i);
    assert.equal(await page.locator('.spx-grid').count(), 0);
    await page.click('[data-empty="filtres"] [data-act="sf-reset"]');
    await page.waitForSelector('.spx-grid');
    assert.match(await page.innerText('.sx-sum'), /tous les départs/);

    // Données de plus : un second Cricket (courbe), une partie à handicap, un ami qui n'a jamais joué ; réglage des filtres abîmé plus bas.
    await put(page, 'games', {
      id: 'g-cricket2', startedAt: g1.startedAt - 5 * DAY, endedAt: g1.startedAt - 5 * DAY + 600e3, validated: 3, abandoned: true,
      config: { game: 'cricket', players: [pid, gid], mode: 'sans', legsToWin: 1 },
      darts: [{ segment: 20, multiplier: 3 }, { segment: 20, multiplier: 1 }, { segment: 19, multiplier: 1 }],
    });
    // Handicap : le premier joueur part de 501, le second de 301 (config.startScore = 501).
    await put(page, 'games', clone('g-handi', { startedAt: g1.startedAt - 6 * DAY, endedAt: g1.endedAt - 6 * DAY }, { startScore: 501, starts: [501, 301] }));
    await put(page, 'players', { ...ami, id: 'u:ami-vide', name: 'Zoé', friend: 'aaaaaaaa-0000-4000-8000-000000000002' });
    await reload(page);
    await page.waitForSelector('.spx-grid');

    // Filtre source : la seule partie en ligne (g-hier) ; la ligne d'état le dit, RÉINITIALISER rend tout.
    await page.click('.sx-fbtn');
    await page.click('.sx-sheet [data-act="sf-source"][data-arg="enligne"]');
    await page.click('[data-act="sf-apply"]');
    assert.match(await page.innerText('.sx-sum'), /en ligne/);
    assert.match(await page.innerText('[data-block="derniere"]'), /1\spartie de 301/);
    assert.equal(await page.locator('[data-block="derniere"] .spx-r').count(), 1);
    assert.equal(await page.locator('.sx-fold[data-fold="sp-prev"]').count(), 0, 'aucune autre séance en ligne');
    await page.click('.sx-rst');
    assert.match(await page.innerText('[data-block="derniere"]'), /2\sparties de 301/);

    // Filtre Cricket : six tuiles de Cricket (jamais six « — »), la courbe porte sur le MPR, pas de bloc Cricket en double.
    await page.click('.sx-fbtn');
    await page.click('.sx-sheet [data-act="sf-start"][data-arg="cricket"]');
    await page.click('[data-act="sf-apply"]');
    assert.match(await page.innerText('.sx-sum'), /Cricket/);
    const ck = await page.$$eval('.spx-grid .ktile', a => a.map(t => ({ k: t.dataset.k, value: t.querySelector('b').innerText, small: t.querySelector('small span').innerText })));
    assert.deepEqual(ck.map(t => t.k), ['mpr', 'ckWon', 'ckMarks', 'ckDarts', 'ckPlayed', 'ckBest']);
    assert.deepEqual(ck.map(t => t.small.toLowerCase().split(' ·')[0]), ['mpr', 'victoires', 'marques', 'fléchettes', 'parties', 'meilleure volée de marques']);
    assert.ok(ck.filter(t => t.value === '—').length < 6, JSON.stringify(ck));
    assert.match(ck[0].value, /^\d,\d\d$/);
    assert.match(await page.innerText('.ktile[data-k="mpr"]'), /habitude/);
    assert.match(await page.innerText('[data-block="courbe"] h2'), /MPR par séance/i);
    assert.ok((await page.locator('.spx-chart .spx-v').count()) >= 2);
    assert.equal(await page.locator('.sx-fold[data-fold="sp-cricket"]').count(), 0, 'le bloc Cricket ferait doublon avec les tuiles');
    assert.equal(await page.locator('.sx-fold[data-fold="sp-score"]').count(), 0, 'aucun bloc X01');
    await page.click('.ktile[data-k="mpr"]');
    await page.waitForSelector('.kfiche');
    assert.match(await page.innerText('.kfiche'), /Départ : Cricket/i);
    await page.evaluate(() => history.back());
    await page.waitForSelector('.spx-grid');
    await page.click('.sx-rst');

    // Filtre « tous » : la tuile Victoires compte X01 + Cricket, et sa fiche le dit ; un départ numérique : le X01 seulement.
    const wonTxt = await page.innerText('.ktile[data-k="won"]');
    assert.match(wonTxt, /VICTOIRES · \d+\/(\d+)/i);
    await page.click('.ktile[data-k="won"]');
    await page.waitForSelector('.kfiche');
    assert.match(await page.innerText('.kfiche'), /X01 \+ Cricket/);
    await page.evaluate(() => history.back());
    await page.waitForSelector('.spx-grid');
    await page.click('.sx-fbtn');
    await page.click('.sx-sheet [data-act="sf-start"][data-arg="501"]');
    await page.click('[data-act="sf-apply"]');
    await page.click('.ktile[data-k="won"]');
    await page.waitForSelector('.kfiche');
    assert.doesNotMatch(await page.innerText('.kfiche'), /X01 \+ Cricket/);
    assert.match(await page.innerText('.kfiche'), /parties? X01/);
    await page.evaluate(() => history.back());
    await page.waitForSelector('.spx-grid');
    await page.click('.sx-rst');

    // Handicap : Gilles part de 301 dans g-handi (config.startScore 501) ; le filtre 301 la garde pour lui, pas pour Patrick.
    await page.click('.sx-fbtn');
    await page.click('.sx-sheet [data-act="sf-start"][data-arg="301"]');
    await page.click('[data-act="sf-apply"]');
    assert.match(await page.innerText('.sx-fold[data-fold="sp-prev"] > .fold'), /SÉANCES PRÉCÉDENTES · 2/i, 'Patrick : hier et l\'ami, pas g-handi (il part de 501)');
    await page.click('.sx-psel');
    await page.click('.sx-prow:has-text("Gilles")');
    await page.waitForSelector('.spx-grid');
    assert.match(await page.innerText('.sx-fold[data-fold="sp-prev"] > .fold'), /SÉANCES PRÉCÉDENTES · 2/i, 'Gilles : hier et g-handi (il part de 301)');
    await page.click('.sx-rst');
    await page.click('.sx-psel');
    await page.click('.sx-prow:has-text("Patrick")');
    await page.waitForSelector('.spx-grid');

    // Réglage statsFilters abîmé dans la base : l'écran s'ouvre avec les valeurs par défaut, sans erreur, et la feuille reste utilisable.
    const display = (await readDb(page)).settings.display;
    await putKey(page, 'settings', 'display', { ...display, statsFilters: { period: 'jamais', start: 'abc', source: 42, exercise: 7, set: null } });
    await reload(page);
    await page.waitForSelector('.spx-grid');
    assert.match(await page.innerText('.sx-sum'), /Période : tout · tous les départs/);
    assert.equal(await page.isDisabled('.sx-rst'), true);
    await putKey(page, 'settings', 'display', { ...display, statsFilters: 'n\'importe quoi' });
    await reload(page);
    await page.waitForSelector('.spx-grid');
    assert.match(await page.innerText('.sx-sum'), /tous les départs/);

    // Le bouton retour d'Android ferme d'abord la liste des joueurs, puis la feuille des filtres, sans quitter l'écran.
    await page.click('.sx-psel');
    assert.equal(await page.locator('.sx-sheet').count(), 1);
    assert.equal(await page.evaluate(() => window.strelaBack()), true);
    assert.equal(await page.locator('.sx-sheet').count(), 0, 'liste des joueurs fermée');
    assert.equal(await hash(page), '#/stats/parties');
    await page.click('.sx-fbtn');
    assert.equal(await page.evaluate(() => window.strelaBack()), true);
    assert.equal(await page.locator('.sx-sheet').count(), 0, 'feuille des filtres fermée');
    assert.equal(await hash(page), '#/stats/parties');

    // L'exercice et le jeu de fléchettes ne sont pas des filtres des parties : ni pastille ni RÉINITIALISER pour eux.
    await putKey(page, 'settings', 'display', { ...display, statsFilters: { period: 'tout', start: 'tous', source: 'toutes', exercise: 'triple20', set: 'ds-droit-22' } });
    await reload(page);
    await page.waitForSelector('.spx-grid');
    assert.equal(await page.isDisabled('.sx-rst'), true);
    assert.equal(await page.locator('.sx-fbtn .sx-dot').count(), 0);

    // Un chiffre une seule fois : tous les blocs ouverts, aucune paire (libellé, valeur) en double, aucun résumé encore visible.
    assert.equal(await page.$$eval('.spx .fs[aria-expanded="false"] .fsm', a => a.filter(e => e.offsetParent !== null).length > 3), true, 'résumés des blocs fermés visibles');
    await openAll(page);
    const pairs = await pairsOf(page);
    assert.ok(pairs.length > 25, `${pairs.length} paires`);
    assert.equal(new Set(pairs).size, pairs.length, `paire répétée : ${pairs.filter((x, i) => pairs.indexOf(x) !== i).join(' ; ')}`);
    assert.equal(await page.$$eval('.spx .fs[aria-expanded="true"] .fsm', a => a.filter(e => e.offsetParent !== null).length), 0, 'résumé visible dans un bloc ouvert');
    // Records : ni meilleure volée, ni plus grosse finition, ni manche la plus courte (déjà en tuile et dans Score / Finition) ; deux liens vers ces blocs.
    const recs = await page.innerText('.sx-fold[data-fold="sp-records"] .spx-recs');
    assert.match(recs, /Meilleure moyenne/);
    assert.doesNotMatch(recs, /Meilleure volée|Plus grosse finition|Manche la plus courte/);
    assert.match(await page.innerText('.sx-fold[data-fold="sp-records"] .fold-body'), /toutes les parties comptent/);
    // Face-à-face : seulement le bilan contre chaque adversaire.
    const face = await page.innerText('.sx-fold[data-fold="sp-face"] .fold-body');
    assert.doesNotMatch(face, /Moyenne|Meilleure volée|Taux de victoire/);
    // La liste des meilleures volées commence à la 2e (la 1re est la tuile).
    assert.equal(await page.locator('.sx-fold[data-fold="sp-best"] .vlist li .rk >> nth=0').innerText(), '2');
    // Dates : jj/mm partout (records, séances, volées), jamais « déc. » ni « HIER ».
    const body = await page.innerText('.spx');
    assert.doesNotMatch(body, /\b(janv|févr|avr|juil|sept|oct|nov|déc)\.|HIER|AUJ\./i);
    assert.match(await page.innerText('.sx-fold[data-fold="sp-prev"] .sx-fold >> nth=0'), /(Lun|Mar|Mer|Jeu|Ven|Sam|Dim)\. \d\d\/\d\d[\s\S]*\d\d:\d\d/i);
    // « voir SCORE » ouvre le bloc Score.
    await page.evaluate(() => document.querySelector('[data-act="sx-fold"][data-arg="sp-score"]').click());
    assert.equal(await page.locator('[data-act="sp-goto"][data-arg="sp-score"]').count(), 1);
    await page.click('[data-act="sp-goto"][data-arg="sp-score"]');
    assert.equal(await page.getAttribute('[data-act="sx-fold"][data-arg="sp-score"]', 'aria-expanded'), 'true');
    // Identifiant piégé : le HTML d'une partie reçue ne s'exécute jamais.
    assert.equal(await page.evaluate(() => window.__xss), undefined);
    assert.equal(await page.locator('.spx img[src="x"]').count(), 0);
    assert.equal(await page.locator('img[src="x"]').count(), 0);

    // Ami : un clic dans le sélecteur ; lecture seule (aucune action d'écriture), ses parties.
    await page.click('.sx-psel');
    await page.click('.sx-prow:has-text("Mathilde")');
    await page.waitForSelector('.spx-ro');
    assert.match(await page.innerText('.spx-ro'), /lecture seule/);
    assert.match(await page.getAttribute('.sx-psel', 'aria-label'), /Mathilde/);
    assert.match(await page.innerText('[data-block="derniere"]'), /1\spartie de 301/);
    const writes = await page.$$eval('[data-act]', a => a.map(e => e.dataset.act).filter(x => /delete|remove|edit|attach|group|select/.test(x)));
    assert.deepEqual(writes, []);
    // Ami sans aucune partie : message sans bouton de nouvelle partie (lecture seule) ; avec un filtre trop strict : RÉINITIALISER.
    await page.click('.sx-psel');
    await page.click('.sx-prow:has-text("Zoé")');
    await page.waitForSelector('.empty');
    assert.match(await page.innerText('.empty'), /Zoé.*n'a pas encore joué/is);
    assert.equal(await page.locator('.empty a[href="#/nouvelle"]').count(), 0);
    await page.click('.sx-psel');
    await page.click('.sx-prow:has-text("Mathilde")');
    await page.click('.sx-fbtn');
    await page.click('.sx-sheet [data-act="sf-start"][data-arg="701"]');
    await page.click('[data-act="sf-apply"]');
    await page.waitForSelector('[data-empty="filtres"]');
    assert.match(await page.innerText('[data-empty="filtres"]'), /Aucune partie de Mathilde avec ces filtres/i);
    await page.click('[data-empty="filtres"] [data-act="sf-reset"]');
    await page.waitForSelector('.spx-grid');
    // Un lien de joueur ancien (#/stats/<id>) mène ici avec ce joueur.
    await page.evaluate(i => { location.hash = `#/stats/${i}`; }, pid);
    await page.waitForFunction(() => location.hash === '#/stats/parties');
    await page.waitForSelector('.spx-grid');
    assert.match(await page.getAttribute('.sx-psel', 'aria-label'), /Patrick/);
    assert.deepEqual(errors, []);

    // 360 px : rien qui défile de côté, titre entier, aucun libellé coupé dans les tuiles et les blocs.
    await page.setViewportSize({ width: 360, height: 740 });
    await page.waitForSelector('.spx-grid');
    for (const k of ['sp-score', 'sp-cible', 'sp-face']) await page.click(`[data-act="sx-fold"][data-arg="${k}"]`);
    const over = await page.evaluate(() => ({
      page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      title: (() => { const e = document.querySelector('header.top h1 span'); return e.scrollWidth - e.clientWidth; })(),
      cut: [...document.querySelectorAll('.spx .ktile small, .spx .fsm, .spx .ft, .spx-r .w, .spx .kpi small')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.slice(0, 30)),
    }));
    assert.ok(over.page <= 0, `défilement de côté : ${over.page}`);
    assert.ok(over.title <= 0, 'titre tronqué');
    assert.deepEqual(over.cut, []);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); srv.close(); }
});
