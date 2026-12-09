// Armurerie v2 (AR2) dans la vraie appli (Playwright, sauté s'il est absent) : fiche d'un jeu de départ avec ses cotes,
// changement de forme et de grip du fût (journal), mesure tapée, tige et empennage en monobloc, rechargement, anciens
// champs plats gardés (double écriture), aucune séance perdue. Spécification : docs/armurerie-v2.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, reload, readDb, settle } from '../tools/lib/app.mjs';

const pw = await loadPlaywright();
const skip = !pw && 'Playwright absent';

test('armurerie v2 : fiche, fût, mesure tapée, monobloc, rechargement, anciens champs, séances intactes', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    const go = async h => { await page.evaluate(x => { location.hash = x; }, h); };
    const before = await readDb(page);
    const sessions = before.trainings.length;

    // Liste : le jeu de départ est au râtelier, en carte ; trois onglets (JEUX, PIÈCES, COMPARER).
    await go('#/armurerie');
    await page.waitForSelector('.arsenal');
    assert.equal(await page.locator('.rack .rk').count(), 2);
    assert.equal(await page.locator('.dscard').count(), 2);
    assert.equal(await page.locator('.dstabs a').count(), 3);

    // Fiche : cotes, quatre pièces, journal, mesures.
    await go('#/armurerie/ds-torpedo-22');
    await page.waitForSelector('.dsfiche');
    assert.match(await page.locator('.dsfiche svg text.b').first().textContent(), /MM/);
    assert.equal(await page.locator('.dsfiche a.pc').count(), 4);
    assert.equal(await page.locator('.dsfiche a.prow').count(), 4);
    assert.match(await page.innerText('.dsfiche'), /POIDS MONTÉ/);
    assert.match(await page.innerText('.dsfiche'), /long\. type/, 'tige sans taille : « long. type » et non « — »');
    // Le dessin lui-même est cliquable, une zone par pièce, d'au moins 44 px de haut.
    assert.equal(await page.locator('.dsfiche svg a.dshit').count(), 4);
    for (const r of await page.locator('.dsfiche svg a.dshit rect').all()) assert.ok((await r.boundingBox()).height >= 44, 'zone d\'au moins 44 px');
    await page.click('.dsfiche svg a.dshit[href$="/fut"]');
    await page.waitForSelector('.dspiece');
    assert.match(page.url(), /\/fut$/);
    await page.click('[data-act="ds-cancel"]');
    await page.waitForSelector('.dsfiche');

    // Fût : forme bombée, grip fraisé au milieu, poids tapé (23,5 g), VALIDER → une ligne de journal par changement.
    await page.click('a.prow[href$="/fut"]');
    await page.waitForSelector('.dspiece');
    await page.click('[data-act="ds-set"][data-arg="barrel.shape|bombe"]');
    await page.click('[data-act="ds-zone"][data-arg="milieu"]');
    await page.click('[data-act="ds-grip"][data-arg="fraise"]');
    await page.click('[data-act="ds-edit"][data-arg="barrel.weight"]');
    await page.fill('#dsedit', '23,5');
    await page.click('[data-act="ds-valid"]');
    await page.waitForSelector('.dsfiche');
    await settle(page);
    const jr = await page.innerText('.dsfiche .journal');
    assert.match(jr, /Fût forme/);
    assert.match(jr, /Grip du fût/);
    assert.match(jr, /Fût poids/);

    // Tige : MONOBLOC → écran « Tige et empennage », la fiche n'a plus que trois pièces, l'empennage redirige vers la tige.
    await page.click('a.prow[href$="/tige"]');
    await page.waitForSelector('.dspiece');
    await page.click('[data-act="ds-set"][data-arg="shaft.system|monobloc"]');
    assert.match(await page.innerText('.top h1'), /TIGE ET EMPENNAGE/i);
    await page.click('[data-act="ds-valid"]');
    await page.waitForSelector('.dsfiche');
    await settle(page);
    assert.equal(await page.locator('.dsfiche a.prow').count(), 3);
    assert.match(await page.innerText('.dsfiche'), /TIGE ET EMPENNAGE/);
    await go('#/armurerie/ds-torpedo-22/empennage');
    await page.waitForSelector('.dspiece');
    assert.match(page.url(), /\/tige$/);

    // Rechargement : tout est gardé.
    await reload(page);
    await go('#/armurerie/ds-torpedo-22');
    await page.waitForSelector('.dsfiche');
    assert.equal(await page.locator('.dsfiche a.prow').count(), 3);
    assert.match(await page.innerText('.dsfiche .journal'), /Grip du fût/);

    // Base : pièces v2 et anciens champs plats recalculés (un ancien lecteur lit toujours le jeu).
    const db = await readDb(page);
    const s = db.dartSets.find(x => x.id === 'ds-torpedo-22');
    assert.equal(s.v, 2);
    assert.equal(s.parts.barrel.shape, 'bombe');
    assert.equal(s.parts.barrel.grip.milieu, 'fraise');
    assert.equal(s.parts.barrel.weight, 23.5);
    assert.equal(s.parts.shaft.system, 'monobloc');
    assert.equal(s.name, '22 g torpedo');
    assert.equal(s.shape, 'bombe');
    assert.equal(s.grip, 'rainures');
    assert.equal(s.barrelWeight, 23.5);
    assert.equal(s.point, 'acier');
    assert.ok(s.log.length >= 3, 'une ligne par changement');
    assert.equal(db.trainings.length, sessions, 'aucune séance perdue');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await srv.close();
  }
});

test('armurerie v2 : comparer deux jeux, pièces de rechange, montage, sauvegarde', { skip, timeout: 180e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  const dir = mkdtempSync(join(tmpdir(), 'strela-arm-'));
  try {
    const ctx = await browser.newContext({ viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', acceptDownloads: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    const go = async h => { await page.evaluate(x => { location.hash = x; }, h); };

    // COMPARER : les deux jeux de départ, superposition, tableaux, échange.
    await go('#/armurerie/comparer');
    await page.waitForSelector('table.cmp');
    assert.equal(await page.locator('.dstabs a[aria-current="page"]').innerText(), 'COMPARER');
    assert.equal(await page.locator('.cmpbox > svg.dartv > g').count(), 2, 'deux dessins superposés dans un seul SVG');
    assert.equal(await page.locator('table.cmp').count(), 2);
    const txt = await page.innerText('.dsform');
    for (const w of ['Longueur', 'Poids monté', 'Ø fût', 'Matière', 'Grip', 'Centrage', 'Tige', 'Empennage', 'ÉCART', 'Séances', 'Fléchettes']) assert.ok(txt.includes(w), w);
    assert.match(txt, /—/, 'un chiffre sans donnée : « — »');
    const names = await page.locator('.pa').allInnerTexts();
    assert.equal(names.length, 2);
    await page.click('.swap');
    await page.waitForFunction(first => document.querySelector('.pa').innerText !== first, names[0]);
    assert.deepEqual(await page.locator('.pa').allInnerTexts(), [names[1], names[0]], 'échange');
    await page.click('.pa >> nth=0');
    assert.ok(await page.locator('.list .dsrow').count() >= 2, 'liste des jeux');
    await page.click('.list a.dsrow >> nth=0'); // le jeu déjà en B : les deux jeux s'échangent
    await page.waitForFunction(first => document.querySelector('.pa').innerText !== first, names[1]);
    assert.equal(await page.locator('.list a.dsrow, .list button.dsrow').count(), 0, 'liste refermée après le choix');
    await page.click('.pa >> nth=1');
    await page.click('.list button.dsrow'); // le jeu déjà choisi : referme la liste
    assert.equal(await page.locator('.list .dsrow').count(), 0);
    // depuis la fiche d'un jeu : le jeu est en A
    await go('#/armurerie/ds-droit-22');
    await page.waitForSelector('.dsfiche');
    await page.click('.dsfiche a[href^="#/armurerie/comparer/ds-droit-22"]');
    await page.waitForSelector('table.cmp');
    assert.match(await page.locator('.pa >> nth=0').innerText(), /22 g fût droit/i);

    // PIÈCES : vide, puis un empennage slim rouge.
    await go('#/armurerie/pieces');
    await page.waitForSelector('.dsform');
    assert.match(await page.innerText('.dsform'), /AUCUNE PIÈCE/);
    await page.click('a.btn[href="#/armurerie/pieces/nouveau"]');
    await page.click('a.dsstart[href$="/flight"]');
    await page.waitForSelector('.dspiece');
    await page.click('[data-act="ds-set"][data-arg="flight.shape|slim"]');
    await page.click('[data-act="ds-color"][data-arg="flight|rouge"]');
    await page.click('[data-act="ds-valid"]');
    await page.waitForSelector('.dsfiche');
    assert.match(await page.innerText('.dsfiche'), /Slim No\.7 · rouge/i);
    await page.click('[data-act="sp-qty"][data-arg$="|1"]');
    await page.click('[data-act="sp-qty"][data-arg$="|1"]');
    assert.equal(await page.locator('.qty.big b').innerText(), '3');
    await go('#/armurerie/pieces');
    await page.waitForSelector('.pitem');
    assert.match(await page.innerText('.dsform'), /EMPENNAGES/);
    assert.equal(await page.locator('.pitem .qty b').innerText(), '3');
    await page.click('[data-act="sp-qty"][data-arg$="|-1"]');
    assert.equal(await page.locator('.pitem .qty b').innerText(), '2');
    assert.equal(await page.locator('.dstabs a >> nth=1').innerText(), 'PIÈCES 1');

    // Rechargement : la pièce et sa quantité sont gardées.
    await settle(page);
    await reload(page);
    await go('#/armurerie/pieces');
    await page.waitForSelector('.pitem');
    assert.equal(await page.locator('.pitem .qty b').innerText(), '2');

    // MONTER SUR UN JEU : le jeu prend l'empennage, journal à jour, « MONTÉ : » sur la pièce.
    await page.click('.pitem a.pmain');
    await page.waitForSelector('.dsfiche');
    await page.click('[data-act="sp-mount-open"]');
    await page.click('[data-act="sp-mount"][data-arg$="|ds-torpedo-22"]');
    await page.waitForSelector('.dsfiche .journal');
    assert.match(page.url(), /#\/armurerie\/ds-torpedo-22$/);
    assert.match(await page.innerText('.dsfiche .journal'), /Empennage : pièce de rechange montée/);
    assert.match(await page.innerText('.dsfiche'), /Slim/);
    await settle(page);
    let db = await readDb(page);
    const ts = db.dartSets.find(x => x.id === 'ds-torpedo-22');
    assert.equal(ts.parts.flight.shape, 'slim');
    assert.equal(ts.parts.flight.color, 'rouge');
    assert.equal(ts.flight, 'slim', 'ancien champ plat à jour');
    await go('#/armurerie/pieces');
    await page.waitForSelector('.pitem');
    assert.match(await page.innerText('.pitem'), /MONTÉ : 22 g torpedo/i);

    // Sauvegarde : le fichier porte armory ; supprimée, puis REMPLACER TOUT la rend ; FUSIONNER ajoute ce qui manque.
    await go('#/reglages');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-act="backup-export"]')]);
    const file = join(dir, dl.suggestedFilename());
    await dl.saveAs(file);
    const json = JSON.parse(readFileSync(file, 'utf8'));
    assert.equal(json.settings.armory.parts.length, 1);
    assert.equal(json.settings.armory.parts[0].qty, 2);
    await go('#/armurerie/pieces');
    await page.click('.pitem a.pmain');
    await page.click('[data-act="sp-del"]');
    assert.match(await page.innerText('.confirm'), /SUPPRIMER CETTE PIÈCE/, 'confirmation en deux appuis');
    await page.click('[data-act="sp-del-yes"]');
    await page.waitForSelector('.dsform .empty');
    await settle(page);
    assert.equal((await readDb(page)).settings.armory, undefined, 'plus de pièce : clé retirée');
    await go('#/reglages');
    await page.setInputFiles('[data-backup]', file);
    await page.waitForSelector('.bk-prev');
    await page.click('[data-act="backup-mode"][data-arg="merge"]');
    await page.click('[data-act="backup-yes"]');
    await settle(page);
    db = await readDb(page);
    assert.equal(db.settings.armory.parts.length, 1, 'FUSIONNER ramène la pièce');
    // REMPLACER TOUT : une autre pièce ajoutée ici disparaît, celle du fichier est là
    await go('#/armurerie/pieces/nouveau/shaft');
    await page.waitForSelector('.dspiece');
    await page.click('[data-act="ds-valid"]');
    await page.waitForSelector('.dsfiche');
    await settle(page);
    assert.equal((await readDb(page)).settings.armory.parts.length, 2);
    await go('#/reglages');
    await page.setInputFiles('[data-backup]', file);
    await page.waitForSelector('.bk-prev');
    await page.click('[data-act="backup-mode"][data-arg="replace"]');
    await page.click('[data-act="backup-yes"]');
    await settle(page);
    db = await readDb(page);
    assert.deepEqual(db.settings.armory.parts.map(x => [x.kind, x.qty]), [['flight', 2]]);
    await reload(page);
    assert.equal((await readDb(page)).settings.armory.parts.length, 1);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await browser.close();
    await srv.close();
  }
});
