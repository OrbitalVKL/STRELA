// Vérification des chiffres (lot 3, L) : des parties scriptées jouées dans la vraie appli (base du téléphone), puis
// l'historique et chaque statistique lus à l'écran et comparés à des valeurs calculées à la main (ci-dessous), avec
// bust, partie abandonnée et joueur supprimé. Définitions : docs/statistiques.md. Playwright (sauté s'il est absent).
//
// Partie 1 — 301, sortie double, Alpha contre Bravo (Alpha commence) :
//   A  T20 T20 T20 = 180 → 121     B  20 20 20 = 60 → 241
//   A  T20 20 20   = 100 → 21      B  T20 T20 0 = 120 → 121
//   A  20 : 1 restant, bust (1 fl.) B  T20 1 1 = 62 → 59
//   A  1 D10 : finition de 21 (2 fl.) — Alpha gagne en 9 fléchettes.
// Partie 2 — 501, sortie double, Bravo, Alpha, Charlie ; abandonnée :
//   B  T20 T20 T20 = 180            A  T19 T19 T19 = 171            C  0 0 0      B  20 (volée pas finie)
// Partie 3 — 301, sortie simple, Charlie contre Alpha :
//   C  T20 T20 T20 → 121   A  T20 T20 T20 → 121   C  20 20 20 → 61   A  T20 T20 1 : finition de 121 (6 fl.)
//   puis Charlie est supprimé.
//
// Alpha, toutes périodes :
//   moyenne 3 fl.  : (301 + 171 + 301) points / 18 fléchettes × 3 = 128,83 → 128,8
//   9 premières    : manche 1 : 180 + 100 + 0 = 280 en 7 fl. ; partie 2 : 171 en 3 ; partie 3 : 180 + 121 en 6
//                    → 752 / 16 × 3 = 141,0
//   finition       : volées commencées sur une finition jouable : 121 (raté), 21 (bust), 21 (gagné), 121 (gagné,
//                    sortie simple) → 2 / 4 = 50 %
//   doubles        : lot B, « Fléchettes dans un double » = doubles (bull compris) ÷ toutes les fléchettes : D10 seul,
//                    1 / 18 = 5,6 % → 6 % (avant le lot B : « Doubles » = fléchettes de finition, 2 / 2 = 100 %)
//   meilleure finition 121 ; manche la plus courte 6 fl. ; 100+ : 100 et 121 → 2 ; 140+ : 171 → 1 ; 180 : 2
//   victoires 2 / 2 (lot B : la partie 2 abandonnée n'est ni gagnée ni comptée dans le total) ; face-à-face : Bravo 1 victoire, 0 défaite (partie 2 abandonnée : ne compte pas) ; Charlie
//   supprimé n'est plus un adversaire.
//   lot 7.7 : meilleure volée 180 ; pire volée 100 (lot 7.8 : ni le bust ni les finitions ne comptent) ; pire volée
//   de chaque partie, de la plus récente : partie 3 : 180, partie 2 : 171, partie 1 : 100.
//   0.8.0 (écran des stats refondu, plus de taux de finition) : triples : partie 1 : T20 T20 T20, T20 → 4 ; partie 2 :
//   T19 ×3 → 3 ; partie 3 : T20 ×3, T20 T20 → 5 ; 12 / 18 fléchettes = 67 % ; bust : 1 ; verres : 0 en 3 parties.
// Bravo : (242 + 180) / 12 × 3 = 105,5 (9 premières : idem) ; finition 0 / 1 = 0 % ; doubles : aucun sur 12 fléchettes = 0 % ;
//   100+ : 1 ; 180 : 1 ; victoires 0 / 2 ; meilleure volée 180, pire volée 60 (partie 1 : 60, 120, 62) ; triples :
//   T20 T20 puis T20 (partie 1), T20 ×3 (partie 2) → 6 / 12 = 50 % ; bust : 0.
// Historique (0.8.0) : les 3 parties du jour dans un même groupe, de la plus récente à la plus ancienne.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, readDb, settle, throwDarts, validate, createPlayer, newGame, ack, openResumeFolds } from '../tools/lib/app.mjs';

const pw = await loadPlaywright();

async function play(page, visits) {
  for (const [i, v] of visits.entries()) {
    await throwDarts(page, v);
    if (i < visits.length - 1) await validate(page);
  }
}

/** Lot C4b : Stats › Parties, tous les blocs repliés ouverts (jusqu'aux blocs imbriqués). */
async function openFolds(page) {
  await page.evaluate(() => { for (let i = 0; i < 4; i++) for (const b of document.querySelectorAll('.spx .fold.fs[aria-expanded="false"]')) b.click(); });
}
/** Les six tuiles de chiffres clés (valeur lue telle qu'écrite). */
const tiles = page => page.$$eval('.spx .ktile[data-k]', els => Object.fromEntries(els.map(e => [e.dataset.k, e.querySelector('b').textContent.replace(/\s+/g, ' ').trim()])));
const kpis = async page => {
  const all = await page.$$eval('.kpis [data-k]', els => Object.fromEntries(els.map(e => [e.dataset.k, e.querySelector('b').textContent.replace(/\s+/g, ' ').trim()])));
  delete all.tons; // « Volées à 100+ » : somme de ton, ton40 et max, déjà contrôlée par ces trois chiffres
  return all;
};

test('historique et statistiques comparés aux calculs à la main', { skip: !pw && 'Playwright absent', timeout: 180e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    for (const n of ['Alpha', 'Bravo', 'Charlie']) await createPlayer(page, n);

    await newGame(page, ['Alpha', 'Bravo'], { startScore: 301 });
    await play(page, ['T20 T20 T20', '20 20 20', 'T20 20 20', 'T20 T20 0', '20', 'T20 1 1', '1 D10']);
    await page.waitForSelector('[data-act="finish-home"]');
    await ack(page); await page.click('[data-act="finish-home"]');

    await newGame(page, ['Bravo', 'Alpha', 'Charlie'], { startScore: 501 });
    await play(page, ['T20 T20 T20', 'T19 T19 T19', '0 0 0', '20']);
    await page.click('[data-act="pause"]');
    await page.click('[data-act="abandon"]');
    await page.click('[data-act="abandon-yes"]');

    await page.evaluate(() => { location.hash = '#/nouvelle'; });
    await page.waitForSelector('[data-act="launch"]');
    await page.click('[data-act="out"][data-arg="single"]');
    await newGame(page, ['Charlie', 'Alpha'], { startScore: 301 });
    await play(page, ['T20 T20 T20', 'T20 T20 T20', '20 20 20', 'T20 T20 1']);
    await page.waitForSelector('[data-act="finish-home"]');
    await ack(page); await page.click('[data-act="finish-home"]');
    await settle(page);
    let db = await readDb(page);
    const id = Object.fromEntries(db.players.map(p => [p.name, p.id]));
    assert.equal(db.games.length, 3);

    // Charlie supprimé : sa partie avec Alpha reste (anonymisée), sa partie à trois aussi.
    await page.evaluate(i => { location.hash = `#/joueur/${i}/modifier`; }, id.Charlie);
    await page.click('[data-act="delete"]');
    await page.click('[data-act="delete-yes"]');
    await page.waitForSelector('.list');
    await settle(page);
    db = await readDb(page);
    assert.equal(db.games.length, 3, 'les 3 parties restent');

    // Historique : liste et détail de la partie 1, case par case.
    await page.evaluate(() => { location.hash = '#/historique'; });
    await page.click('[data-act="h2-all"][data-arg="1"]'); // lot 8 du 23/11 : parties repliées par défaut
    await page.waitForSelector('.hrow');
    const rows = await page.$$eval('.hrow', as => as.map(a => a.innerText.replace(/\s+/g, ' ')));
    assert.equal(rows.length, 3);
    assert.match(rows[0], /301 S\b.*ALPHA/i, 'sortie simple, gagnée par Alpha');
    assert.match(rows[1], /501.*ABANDON/);
    assert.match(rows[2], /301(?! S).*ALPHA/i);
    assert.equal(await page.locator('.hrow >> nth=0').locator('.av.gone').count(), 1, 'Charlie : avatar de joueur supprimé');
    await page.click('.hrow >> nth=2');
    await openResumeFolds(page);
    await page.waitForSelector('.lt');
    const cells = await page.$$eval('.lt td.c:not(.none)', tds => tds.map(td => td.getAttribute('aria-label')));
    assert.deepEqual(cells, [
      'T20, T20, T20 : 180, reste 121', '20, 20, 20 : 60, reste 241',
      'T20, 20, 20 : 100, reste 21', 'T20, T20, 0 : 120, reste 121',
      '20 : bust, reste 21', 'T20, 1, 1 : 62, reste 59',
      '1, D10 : 21, manche gagnée',
    ]);
    const summary = await page.$$eval('.score-table tbody tr', trs => trs.map(tr => [...tr.querySelectorAll('td')].map(td => td.innerText.trim())));
    assert.deepEqual(summary.map(r => r.slice(1)), [['1', '9', 'voir au-dessus'], ['0', '9', '80,7', '120']], 'manches, fléchettes, moyenne, meilleure volée (Alpha : chiffres dans les tuiles du résumé, 100,3 et 180)');
    assert.match(await page.innerText('.leg-h'), /ALPHA en 9 fl\./i);

    // Stats d'Alpha, toutes périodes (lot C4b : Stats › Parties ; le chemin « profil › Parties » n'existe plus).
    await page.evaluate(i => { location.hash = `#/stats/parties/${i}`; }, id.Alpha);
    await page.waitForSelector('.spx[data-player]');
    await openFolds(page);
    assert.deepEqual(await tiles(page), { average: '128,8', won: '100 %', bestVisit: '180', checkout: '50 %', doubles: '6 %', triples: '67 %' }, 'chiffres clés (victoires : 2 sur 2, abandons à part)');
    assert.deepEqual(await kpis(page), {
      first9: '141,0', bestFinish: '121', shortest: '6 fl.', worstVisit: '100', ton: '2', ton40: '1', max: '2', busts: '1',
      // Lot 7.8 : fléchettes dans le 1 (partie 1 : « 1 D10 », partie 3 : « T20 T20 1 ») ; Bravo en a 2 aussi (« T20 1 1 »),
      // Alpha, avec plus de parties, est le roi des uns.
      ones: '2', king: 'Alpha',
      // 0.11.1 : précision et défis / badges. Triples 20 : 3 + 1 + 3 + 2 ; aucune fléchette à côté sur 18 ; pas de défi ;
      // badges : première victoire, 140+, 180, finition 100+ (121, partie 3), sans raté, Feu d'Artifice bronze (un 180).
      t20: '9', bulls: '0', misses: '0 / 18 fl.',
    });
    // 0.24.0 : pas de défi tiré → pas de bloc Défis ; badges dans l'onglet Badges du profil (vitrine).
    assert.match(await page.innerText('.sx-fold[data-fold="sp-defis"] .fold-body'), /Aucun défi/);
    await page.evaluate(i => { location.hash = `#/joueur/${i}/badges`; }, id.Alpha);
    await page.waitForSelector('.medals');
    const on = await page.$$eval('.pfam:not([data-fam="entr"]) li.on', els => els.map(e => e.dataset.badge).sort());
    assert.deepEqual(on, ['clean', 'feu', 'fin100', 'max', 'ton40', 'win1'], 'badges : première victoire, 140+, 180, finition 100+, sans raté, Feu d’Artifice');
    assert.equal(await page.textContent('.medals [data-k="bronze"] b'), '1', 'Feu d’Artifice en bronze');
    await page.evaluate(i => { location.hash = `#/stats/parties/${i}`; }, id.Alpha);
    await page.waitForSelector('.spx[data-player]');
    await openFolds(page);
    assert.match(await page.innerText('.kpi.king.me'), /ex æquo avec 1\sautre/);
    const worst = await page.$$eval('.worst li', lis => lis.map(li => li.querySelector('.w b').textContent.trim()));
    assert.deepEqual(worst, ['180', '171', '100'], 'pire volée de chaque partie, de la plus récente');
    const h2h = await page.$$eval('.h2h-row', as => as.map(a => a.innerText.replace(/\s+/g, ' ').trim()));
    assert.deepEqual(h2h, ['BR BRAVO 1 – 0'], 'Bravo seul (Charlie supprimé n’est plus un adversaire)');

    // Face-à-face Alpha contre Bravo.
    await page.click('.h2h-row');
    await page.waitForSelector('.cmp-duelbox');
    const bilan = (await page.innerText('.cmp-duelbox')).replace(/\s+/g, ' ');
    assert.match(bilan, /1 VICTOIRES 0/);
    assert.match(bilan, /Manches 1 – 0/);
    await page.click('[data-act="sx-fold"][data-arg="cmp-parties"]');
    const lines = await page.$$eval('.frow', as => as.map(a => a.innerText.replace(/\s+/g, ' ').trim()));
    assert.equal(lines.length, 2, 'la partie commune terminée, puis l’abandonnée à part');
    assert.match(lines[0], /GAGNÉ MANCHES 1 – 0 MOY\. ALPHA 100,3 BRAVO 80,7/);
    assert.match(lines[1], /ABANDONNÉE MANCHES 0 – 0 MOY\. ALPHA 171,0 BRAVO 180,0/);

    // Stats de Bravo.
    await page.evaluate(i => { location.hash = `#/stats/parties/${i}`; }, id.Bravo);
    await page.waitForFunction(i => document.querySelector('.spx[data-player]')?.dataset.player === i, id.Bravo);
    await openFolds(page);
    assert.deepEqual(await tiles(page), { average: '105,5', won: '0 %', bestVisit: '180', checkout: '0 %', doubles: '0 %', triples: '50 %' });
    assert.deepEqual(await kpis(page), {
      first9: '105,5', bestFinish: '—', shortest: '—', worstVisit: '60', ton: '1', ton40: '0', max: '1', busts: '0',
      ones: '2', king: 'Bravo', // lot 7.8 : à égalité avec Alpha, roi des uns lui aussi
      // 0.11.1 : triples 20 : 2 + 1 + 3 ; un 0 sur 12 fléchettes (le « 20 » de la partie abandonnée n'est pas une volée
      // close) ; badges : 140+, 180 et Feu d'Artifice bronze, tous à la partie abandonnée.
      t20: '6', bulls: '0', misses: '1 / 12 fl.',
    });
    // Liste des joueurs : moyenne, parties, victoires.
    await page.evaluate(() => { location.hash = '#/joueurs'; });
    assert.match((await page.innerText('.list a:has(.nm:text-is("Alpha"))')).replace(/\s+/g, ' '), /moyenne 128,8 3 parties · 2 victoires/);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await browser.close();
    await srv.close();
  }
});
